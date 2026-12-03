/**
 * 办公室 ↔ 智能体的双向通道。
 *
 * 导出（名字与这里一致，照注释 import 才对得上）：
 *   resolveTarget   把「名字或 id」解析成在岗 agent
 *   sayTo           给某个在岗 agent 递一句话（root 转发，DSH 只允许同树成员互发）
 *   interruptAgent  叫停一个跑偏的 agent
 *   handoverTicket  把一张工单移交给另一个在岗 agent（改归属 + 把任务正文转过去）
 *
 * 全部走公开服务，且都是可选依赖：
 *   ctx.get('subagents') rootOf / sendMessage / interrupt
 *   ctx.get('agents')    get / list
 *
 * 失败一律返回 { ok:false, error }，交给调用方如实说出去，不假装成功。
 */

const TEXT = (text) => [{ type: 'text', text: String(text ?? '') }];

function services(ctx) {
  return {
    agents: ctx.get?.('agents'),
    subagents: ctx.get?.('subagents'),
  };
}

/** 同树 root：DSH 的 sendMessage 只允许同一棵 subagent 树内的成员互发。 */
function rootFor(subagents, agent) {
  try {
    return subagents.rootOf(agent) ?? agent;
  } catch {
    return agent;
  }
}

/** 把"名字或 id"解析成一个活着的 agent。 */
export function resolveTarget(ctx, world, query) {
  const agents = ctx.get?.('agents');
  const raw = String(query ?? '').trim();
  if (!raw) return undefined;

  // 先按 id
  const byId = agents?.get?.(raw);
  if (byId) return byId;

  // 再按名册里的名字（含子智能体路径名）
  const live = world.live?.agents ?? {};
  for (const entry of Object.values(live)) {
    if (entry.id === raw) return agents?.get?.(entry.id) ?? { id: entry.id };
    if (entry.name === raw) return agents?.get?.(entry.id) ?? { id: entry.id };
  }
  // 按 / 分段匹配（"reviewer" 命中 "lead/reviewer"），不做裸子串匹配：
  // 否则 "er"、"qa" 这类短串会按遍历顺序误绑到某个 agent。
  for (const entry of Object.values(live)) {
    const segments = String(entry.name ?? '').split('/').filter(Boolean);
    if (segments.includes(raw)) return agents?.get?.(entry.id) ?? { id: entry.id };
  }
  return undefined;
}

/**
 * 给一个在岗 agent 递话。
 * @returns {Promise<{ok:true, messageId:string} | {ok:false, error:string}>}
 */
export async function sayTo(ctx, world, { target, text } = {}) {
  const body = String(text ?? '').trim();
  if (!body) return { ok: false, error: 'empty-text' };

  const { subagents } = services(ctx);
  if (!subagents?.sendMessage) return { ok: false, error: 'no-subagent-service' };

  const agent = resolveTarget(ctx, world, target);
  if (!agent) return { ok: false, error: 'no-such-agent' };

  const sender = rootFor(subagents, agent);
  try {
    const messageId = await subagents.sendMessage(sender, agent.id, TEXT(body), {
      signal: AbortSignal.timeout(30000),
    });
    return { ok: true, messageId: String(messageId ?? ''), targetId: String(agent.id) };
  } catch (error) {
    return { ok: false, error: `send-failed: ${error?.message ?? error}` };
  }
}

/**
 * 叫停一个 agent（用户级权限，不需要它的父级）。
 *
 * 刻意不 await：契约里 `interrupt(targetSessionId, authority): void` 是同步的
 * （"Fire-and-return: the cancel signal is issued before this returns"），
 * 越权时同步 throw，下面的 try/catch 接得住。若哪天它变成 async，这里必须改成 await，
 * 否则会出现"返回 ok:true 但其实没停"的假成功。
 */
export function interruptAgent(ctx, world, { target } = {}) {
  const { subagents } = services(ctx);
  if (!subagents?.interrupt) return { ok: false, error: 'no-subagent-service' };

  const agent = resolveTarget(ctx, world, target);
  if (!agent) return { ok: false, error: 'no-such-agent' };

  try {
    subagents.interrupt(agent.id, { kind: 'user' });
    return { ok: true, targetId: String(agent.id) };
  } catch (error) {
    return { ok: false, error: `interrupt-failed: ${error?.message ?? error}` };
  }
}

/**
 * 移交给另一个 agent：改工单归属 + 把任务正文转过去。
 * DSH 里子 agent 之间不能直接递活，所以由 root 转发；归属也一并改到接收方。
 */
export async function handoverTicket(ctx, world, { ticketId, target, note } = {}) {
  const ticket = world.tickets?.[ticketId];
  if (!ticket) return { ok: false, error: 'no-such-ticket' };

  const { subagents } = services(ctx);
  if (!subagents?.sendMessage) return { ok: false, error: 'no-subagent-service' };

  const agent = resolveTarget(ctx, world, target);
  if (!agent) return { ok: false, error: 'no-such-agent' };
  if (String(agent.id) === String(ticket.childId)) return { ok: false, error: 'already-owns' };

  // 不改 childId：那张工单属于"跑它的那个会话"，历史归属不能篡改。
  // 移交只改"现在归谁负责"，否则会把接管者自己原有工单的关联覆盖掉。
  const live = world.live;
  const from = ticket.assignedTo ?? ticket.childId;
  ticket.assignedTo = String(agent.id);
  ticket.handoverFrom = from;
  ticket.handoverAt = Date.now();
  if (live?.onChange) live.onChange();

  const body = String(note ?? '').trim() ||
    `这张工单移交给你：${ticket.title}\n\n原任务说明：\n${ticket.spec || '（没有正文）'}`;
  try {
    const sender = rootFor(subagents, agent);
    await subagents.sendMessage(sender, agent.id, TEXT(body), { signal: AbortSignal.timeout(30000) });
    return { ok: true, ticketId: ticket.id, from, targetId: String(agent.id) };
  } catch (error) {
    return { ok: false, error: `handover-failed: ${error?.message ?? error}` };
  }
}
