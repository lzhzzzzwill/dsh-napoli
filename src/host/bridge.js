/**
 * 真实智能体 → 办公室（只读桥）
 *
 * 三件事，全部只读：订阅 DSH 的 agent / subagent 事件，翻译成办公室事件流，
 * 维护一份"在岗智能体"名册（随 /state 快照下发，页面画在工位上）。
 *
 * 收与不收都写在明处：
 *   - 不拦工具（不碰 tools/pre-execute 这类 waterfall），不改会话，不写 session 事件；
 *   - 服务一律走 ctx.get() 可选取用：没有 agents / sessions 的 profile 里，这里只保留事件订阅；
 *   - 事件的 payload 都按"字段在就取、不在就降级"处理，DSH 改字段名不会让插件崩。
 * @author willzh
 */

import { emit as recordEvent, createTicket } from '../core/world.js';
import { shortId, textOf, isPlaceholder, describe, shortTitle, cleanPrompt } from './naming.js';
import { verbOf, NOTABLE } from './verbs.js';
import { liveOf, bindRosterContext } from './roster.js';
import { ticketFor, openRealTicket, seatOf, seatMemory, rememberSeat, bindSeat, serializeWork, hydrateWork } from './work.js';
import { acceptHandoverReceipt, isExecutingTicket, isTransferredTicket } from './talk.js';
import { submitTicket, ticketEvent } from './review.js';
import { TEAM, inferTeam } from '../core/team.js';
import { DISPATCH_ROLES } from '../core/roles.js';

/**
 * 工位按进厂顺序分配：第一个智能体坐老板桌 S0，之后依次占空格。
 * 不做"主/子"身份判断 —— 早先按身份分配会让两个没有会话头的智能体同时占 S0。
 */
/**
 * 5 张员工工位。老板桌 S0 单独留给"正在跟你对话的那个智能体"。
 * 座位不写在名册项上，而是在快照时按活跃度算 —— 活跃的坐进来，闲的站过道。
 */
function emit(world, event) {
  return recordEvent(world, { at: Date.now(), ...event });
}


/** 名册：懒初始化，避免改 createWorld 的既有形状。 */
/**
 * 工具名 → 动作。表演层的地基：智能体不是在"忙"，是在做一件具体的事。
 * 顺序有意义：先匹配到的赢。
 */
// 工具名 → 动作的映射（含 verbOf / NOTABLE）见 ./verbs.js

/**
 * 挂上桥。返回清理函数（插件卸载时摘掉全部订阅）。
 * @param {*} ctx    Host 侧 context
 * @param {*} world  办公室世界
 */
export function mountBridge(ctx, world, { onChange, skillLibrary } = {}) {
  bindRosterContext(world, ctx);
  const changed = () => { try { onChange?.(); } catch { /* 落盘失败不该打断订阅 */ } };
  if (typeof ctx.on !== 'function') {
    liveOf(world).available = false;
    return () => {};
  }

  const live = liveOf(world);
  live.available = true;
  // openRealTicket 是模块级函数，用 world 上的钩子把"要落盘"传下去
  live.onChange = changed;

  const upsert = (agent, patch) => {
    const info = describe(ctx, agent);
    if (!info.id) return undefined;
    const seeded = live.dispatch?.[info.id];
    if (seeded?.name && isPlaceholder(info.name)) info.explicitName = info.name = seeded.name;
    const existing = live.agents[info.id];
    if (existing) return Object.assign(existing, patch);
    live.agents[info.id] = Object.assign(
      { ...info, status: typeof agent?.status === 'string' ? agent.status : 'idle', since: Date.now(), activity: '' },
      patch,
    );
    return live.agents[info.id];
  };

  // 当前回合明确交付的是移交单，不把同会话的其他工单一并结单。
  const receiptTurns = new Set();
  const currentOriginalTicket = id => {
    const ticket = world.tickets[ticketFor(world, id) ?? ''];
    return isExecutingTicket(ticket) && !isTransferredTicket(ticket) ? ticket : undefined;
  };

  const markUnsettledTransfers = (id, note) => {
    let dirty = false;
    for (const ticket of Object.values(world.tickets ?? {})) {
      if (ticket.assignedTo === id && isExecutingTicket(ticket)) {
        ticket.status = 'idle';
        ticket.note = note;
        dirty = true;
      }
    }
    if (dirty) changed();
  };

  const assistantText = message => {
    if (typeof message === 'string') return message;
    if (typeof message?.text === 'string') return message.text;
    const blocks = Array.isArray(message) ? message : message?.content;
    return Array.isArray(blocks)
      ? blocks.filter(block => block?.type === 'text' && typeof block.text === 'string').map(block => block.text).join('\n')
      : '';
  };

  const forget = (agent) => {
    const id = String(agent?.id ?? '');
    const entry = live.agents[id];
    if (!entry) return undefined;
    delete live.agents[id];
    return entry;
  };

  /** 一个订阅 = 一条 disposer，逐条收好，卸载时一次性摘掉。 */
  const disposers = [];
  const listen = (name, handler) => {
    const off = ctx.on(name, handler);
    if (typeof off === 'function') disposers.push(off);
  };

  // 先收编已经活着的 agent：插件加载时它们早就上工了，等不到 created 事件
  try {
    const liveAgents = ctx.get?.('agents')?.list?.() ?? [];
    for (const agent of liveAgents) upsert(agent, {});
  } catch {
    /* 没有 agents 服务就跳过，事件订阅照样工作 */
  }

  // 上工 / 下班
  listen('agent/created', ({ agent } = {}) => {
    const staff = upsert(agent, {});
    if (!staff) return;
    if (isPlaceholder(staff.name)) {
      const prompt = firstPromptOf(ctx, staff.id);
      if (prompt) staff.name = shortTitle(prompt).slice(0, 16);
      const ticket = currentOriginalTicket(staff.id);
      if (ticket && (!ticket.title || ticket.title === '子智能体任务') && prompt) {
        ticket.title = shortTitle(prompt);
        ticket.spec = prompt;
        ticket.role = live.dispatch?.[staff.id]?.role ?? ticket.role ?? roleOfTicket(staff.name, prompt);
      }
    }
    emit(world, { type: 'agent', cwd: staff.cwd, text: `${staff.name} 上工了` });
  });

  listen('agent/disposed', ({ agent } = {}) => {
    const staff = forget(agent);
    const id = String(agent?.id ?? '');
    skillLibrary?.forget(id);
    const orphan = currentOriginalTicket(id);
    markUnsettledTransfers(id, '接手人已下线，尚未收到这张工单的结单回执');
    if (orphan) {
      // 只是 agent 下线了，不等于任务失败：标成 idle，并写明原因
      orphan.status = 'idle';
      orphan.note = '这个 agent 已经下线，任务是否完成未知';
      if (!orphan.endedAt) orphan.endedAt = Date.now();
      changed();
    }
    if (!staff) return;
    emit(world, { type: 'agent', cwd: staff.cwd, text: `${staff.name} 下班了` });
  });

  // 在干 / 摸鱼（只在状态真的翻转时记一笔，不刷屏）
  listen('agent/status', ({ agent, status } = {}) => {
    const staff = upsert(agent, {});
    if (!staff || !status) return;
    const previous = staff.status;
    staff.status = status;
    staff.since = Date.now();
    if (['idle', 'blocked', 'off'].includes(status)) staff.activeCalls?.clear();
    if (previous === status) return;
    if (status === 'running') {
      staff.activity = '在干';
      emit(world, { type: 'agent', cwd: staff.cwd, text: `${staff.name} 开始干活了` });
    } else {
      if (status === 'idle') {
        staff.action = '';
        staff.tool = '';
      }
      staff.activity = '空闲';
      emit(world, { type: 'agent', cwd: staff.cwd, text: `${staff.name} 闲下来了` });
    }
  });

  // 派活 = 放文件筐，交回 = 回执。这是"智能体交互"里信息量最高的一对事件。
  listen('subagent/start', (info = {}) => {
    const child = String(info.id ?? info.childSessionId ?? '');
    const parent = String(info.parentSessionId ?? '');
    const parentStaff = live.agents[parent];
    const childStaff = live.agents[child] ?? upsert({ id: child });
    if (!childStaff) return;
    // 修名字竞态：subagent/start 事件里就带着 startActivation 的 name/label，
    // 用它在第一时间盖掉 agent/created 从正文截断来的临时名，极短任务也不露怯。
    const properName = info.name;
    if (info.label) childStaff.agentLabel = String(info.label);
    childStaff.activationActive = true;
    if (parent) childStaff.parent = parent;
    if (properName) childStaff.explicitName = childStaff.name = String(properName);
    const taskText = cleanPrompt(textOf(info.task ?? info.prompt, 160)) || '';
    const seeded = world.live?.dispatch?.[String(child)];
    const title = String(seeded?.title || shortTitle(taskText) || '子智能体任务');
    const ticket = openRealTicket(world, child, {
      cwd: childStaff.cwd || seeded?.cwd,
      title: title.slice(0, 40),
      spec: taskText,
      role: seeded?.role ?? roleOfTicket(`${info.name ?? ''} ${title}`, taskText),
    });
    if (parent && ticket) ticket.parentSessionId = parent;
    emit(world, {
      type: 'handover', from: parent, to: child,
      cwd: childStaff.cwd,
      ticketId: ticket?.id,
      text: `${parentStaff?.name ?? '主智能体'} 把活放进 ${childStaff.name} 的文件筐：「${taskText.slice(0, 40) || title}」`,
    });
  });

  listen('subagent/end', (info = {}) => {
    const child = String(info.id ?? info.childSessionId ?? '');
    const staff = live.agents[child];
    const ticket = currentOriginalTicket(child);
    if (staff) {
      staff.activationActive = false;
      staff.status = 'idle';
      staff.action = staff.tool = '';
      staff.activity = '收工';
      staff.activeCalls?.clear();
    }
    // 子 agent 可能已经下线（agent/disposed 先到），此时名册里没人，但工单必须收
    const endHasReceipt = String(info.stopReason ?? 'completed') === 'completed' &&
      acceptHandoverReceipt(world, child, assistantText(info.lastAssistantMessage));
    const hasReceipt = receiptTurns.delete(child) || endHasReceipt;
    markUnsettledTransfers(child, '接手会话已结束，尚未收到这张工单的结单回执');
    if (ticket && hasReceipt) {
      ticket.status = 'idle';
      ticket.note = '本回合交回了另一张工单，这张工单的结果尚未确认';
      changed();
    }
    if (ticket && !hasReceipt) {
      const reportedStop = info.stopReason ?? info.status;
      const stopReason = typeof reportedStop === 'string' ? reportedStop : '';
      const body = assistantText(info.lastAssistantMessage);
      if (stopReason === 'completed') {
        submitTicket(world, ticket, child, body);
      } else if (stopReason) {
        ticket.status = 'aborted';
        ticket.result = stopReason;
        ticket.endedAt = Date.now();
        ticket.note = '执行未成功结束，未提交验收';
        ticketEvent(world, ticket, {
          from: child, to: ticket.parentSessionId, action: 'abort',
          at: ticket.endedAt, note: stopReason,
          text: '工单 ' + ticket.id + ' 执行中断，未提交验收',
        });
        changed();
      } else {
        ticket.status = 'idle';
        ticket.note = '宿主未报告执行结果，暂不提交验收';
        changed();
      }
    }
  });

  // 有人给某个智能体发了消息 = 递便签
  listen('agent/inbox/inserted', ({ agent, message } = {}) => {
    const staff = upsert(agent, {});
    if (!staff) return;
    emit(world, {
      type: 'note',
      cwd: staff.cwd,
      text: `${staff.name} 收到一张便签：「${textOf(message) || '（没有正文）'}」`,
    });
  });

  // 动作层：每次工具调用都改一次"他现在在干什么"
  listen('session/event', (session, event) => {
    const id = String(session?.id ?? '');
    if (!id || !event || typeof event !== 'object') return;
    if (event.type === 'turn/start') receiptTurns.delete(id);
    if (event.type === 'assistant/message' &&
      acceptHandoverReceipt(world, id, assistantText(event.data?.message ?? event.data))) {
      receiptTurns.add(id);
    }
    const staff = live.agents[id];
    if (!staff) return;
    skillLibrary?.observe(staff, event);

    const ticket = currentOriginalTicket(id);

    // 子会话的第一条用户消息 = 派给它的活：用它替换占位名和占位标题
    if (event.type === 'user/message') {
      const prompt = cleanPrompt(textOf(event.data, 80));
      if (prompt) {
        if (isPlaceholder(staff.name)) staff.name = shortTitle(prompt).slice(0, 16);
        if (ticket && (!ticket.title || ticket.title === '子智能体任务')) {
          const seed = live.dispatch?.[staff.id];
          ticket.title = String(seed?.title || shortTitle(prompt)).slice(0, 40);
          ticket.spec = cleanPrompt(textOf(event.data, 200));
          ticket.role = live.dispatch?.[id]?.role ?? ticket.role ?? roleOfTicket(staff.name, ticket.spec);
        }
      }
      return;
    }

    // Display-only state. Parallel calls keep the terminal lit until the last result.
    if (event.type === 'tool/call' || event.type === 'tool/ptc-dispatch-start') {
      staff.status = 'running';
      staff.activeCalls ??= new Set();
      staff.activeCalls.add(event.data?.subCallId ?? event.data?.callId ?? '');
    } else if (event.type === 'tool/result' || event.type === 'tool/ptc-dispatch') {
      staff.activeCalls?.delete(event.data?.message?.source?.callId ?? event.data?.subCallId ?? event.data?.callId ?? '');
    } else if (event.type === 'turn/start' || event.type === 'turn/end') {
      staff.activeCalls?.clear();
    }

    if (event.type === 'tool/call') {
      const tool = String(event.data?.name ?? '');
      const verb = verbOf(tool);
      staff.action = verb;
      staff.tool = tool;
      staff.actionAt = Date.now();
      if (ticket) {
        ticket.lastAction = tool;
        if (ticket.status === 'idle') ticket.status = 'working';
        ticket.progress = Math.min(95, (ticket.progress ?? 0) + 12);
        changed();
      }
      if (NOTABLE.has(verb)) {
        const bubbleText =
          verb === '举牌等人' ? '在等人回答' : verb === '派活' ? '派了个活' : '交了东西';
        staff.bubble = { text: bubbleText, at: Date.now() };
        emit(world, { type: 'agent', cwd: staff.cwd, text: `${staff.name} ${verb}（${tool}）` });
      }
      return;
    }

    if (event.type === 'turn/start') {
      staff.status = 'running';
      staff.activity = '开工';
      staff.action = '开工';
      staff.tool = '';
      if (ticket) {
        ticket.status = 'working';
        ticket.startedAt ??= Date.now();
      }
      return;
    }

    if (event.type === 'turn/end') {
      staff.status = 'idle';
      staff.activity = '收工';
      staff.action = '';
      staff.tool = '';
      staff.bubble = { text: '做完了', at: Date.now() };
      if (ticket && ticket.status === 'working') {
        ticket.status = 'idle';
        changed();
      }
      return;
    }
  });

  // 卡住 = 出错 / 等人裁决
  listen('agent/error', ({ agent, error } = {}) => {
    const staff = upsert(agent, { status: 'blocked' });
    if (!staff) return;
    const reason = error?.message ?? error?.code ?? String(error ?? '未知原因');
    staff.activeCalls?.clear();
    staff.activity = '卡住';
    emit(world, { type: 'blocked', cwd: staff.cwd, text: `${staff.name} 卡住了：${String(reason).slice(0, 60)}` });
  });

  listen('approval/request', () => {
    emit(world, { type: 'blocked', text: '有张单子放在老板桌上等人裁决' });
  });

  return () => {
    for (const dispose of disposers.splice(0)) {
      try {
        dispose();
      } catch {
        /* 卸载时不因为一个订阅失败而中断 */
      }
    }
  };
}

/**
 * 把某个智能体请到老板桌：谁在跟你对话，谁就坐 S0。
 * 只记 id，座位在快照时算 —— 这样不会和"按活跃度排座"打架。
 */
function firstPromptOf(ctx, id) {
  try {
    const events = ctx.get?.('sessions')?.get?.(id)?.ownEvents?.() ?? [];
    for (const event of events) {
      if (event?.type === 'user/message') {
        const text = cleanPrompt(textOf(event.data, 160));
        if (text) return text;
      }
    }
  } catch {
    /* 拿不到就算了，标题先用占位 */
  }
  return '';
}

/**
 * 岗位推断：子智能体没有"岗位"字段，只能从名字和任务正文里读。
 * 读不出来就标"未分工"——不编。顺序有意义：越具体的词越靠前。
 */
const ROLE_HINTS = [
  ['tester', /(review|测试|验收|检查|审|verify|audit)/i],
  ['planner', /(plan|方案|设计|拆|design|proposal)/i],
  ['dev', /(implement|编写|实现|开发|fix|修复|改|refactor|code)/i],
  ['secretary', /(doc|文档|readme|整理|汇总|summary|report)/i],
  ['janitor', /(clean|清理|整理环境|deps|依赖)/i],
];

function roleOfTicket(name, text) {
  const named = inferTeam(name) ?? inferTeam(text);
  if (named) return named;
  const haystack = `${name ?? ''} ${text ?? ''}`;
  for (const [role, pattern] of ROLE_HINTS) if (pattern.test(haystack)) return role;
  return null;
}

/** 派活时就知道名字和标题：先登记，等 agent 真的创建时再用上。 */
export function seedDispatch(world, childId, { name, title, role, cwd } = {}) {
  const live = liveOf(world);
  live.dispatch = live.dispatch ?? {};
  live.dispatch[String(childId ?? '')] = { name, title, role, cwd };
}

/**
 * 派活方的名字要盖过"从正文截断"的临时名。
 * 注意竞态：startActivation 解析时子 agent 通常已经上工，所以这里既改名册也改工单。
 */
export function labelDispatch(world, childId, name, role) {
  const id = String(childId ?? '');
  const label = String(name ?? '').trim();
  if (!id) return false;
  const live = liveOf(world);
  const staff = live.agents[id];
  if (staff && label) staff.explicitName = staff.name = label;
  if (staff && role) staff.role = role;
  const ticket = world.tickets[ticketFor(world, id) ?? ''];
  // 标题是任务，不是人名：这里绝不写 title
  if (ticket && role) ticket.role = role;
  live.onChange?.();
  return Boolean(staff || ticket);
}

