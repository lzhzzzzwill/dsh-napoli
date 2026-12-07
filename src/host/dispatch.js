/**
 * 真实派活：从办公室派一个子智能体任务出去。
 *
 * 这一步是"操作台"的地基 —— 页面/Agent 发一条任务，真的起一个子智能体，
 * 之后它就作为一张真工单出现在文件筐里（工单由 bridge 从 subagent/start 事件生成）。
 *
 * 只用公开服务，全部可选依赖：
 *   ctx.get('subagents')  startActivation / getProvider
 *   ctx.get('agents')     currentInitiator / get / list
 *
 * 认不出来的 provider 名按候选表挨个试 —— provider 名没有对外枚举接口。
 */

/**
 * provider 没有对外枚举接口，只能按名字试。
 * `spawn` 是 @deepseek-ai/dsh-subagent-spawn-in-process 的默认 providerName
 * （源码里 `Config.providerName = z.string().default("spawn")`）。
 */
import { existsSync, statSync } from 'node:fs';
import { seedDispatch, labelDispatch } from './bridge.js';
import { seatOf, seatMemory, bindSeat, openRealTicket, workspaceKey } from './work.js';
import { emit } from '../core/world.js';
import { shortTitle } from './naming.js';
import { DISPATCH_ROLES, personaFor } from '../core/roles.js';
import { TEAM, personaOf } from '../core/team.js';

const PROVIDER_CANDIDATES = ['spawn', 'in-process', 'spawn-in-process', 'process', 'local', 'default'];

/** 找一个注册好的 subagent provider。 */
export function resolveProvider(subagents, preferred) {
  if (!subagents?.getProvider) return undefined;
  const names = preferred ? [preferred, ...PROVIDER_CANDIDATES] : PROVIDER_CANDIDATES;
  for (const name of names) {
    try {
      const provider = subagents.getProvider(name);
      if (provider) return provider;
    } catch {
      /* 这个候选不存在，试下一个 */
    }
  }
  return undefined;
}

/**
 * 办公室的范围取自"正在跟你说话的那个会话"的 cwd，而那条会话的工作区可能已经被删掉或改名。
 * 这种死路径绝不能当子任务的 cwd 发出去 —— DSH 会直接拒掉整次激活
 * （`working-directory: directory does not exist: "..."`）。
 * 省略 cwd 时子任务继承父会话的目录，本来就是它该待的地方，所以宁可省掉也不要报错。
 * @returns 真的存在且是目录的路径，否则 undefined
 */
function dispatchableCwd(dir) {
  if (typeof dir !== 'string' || !dir) return undefined;
  try {
    return existsSync(dir) && statSync(dir).isDirectory() ? dir : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 谁来当这个子任务的"父"：
 *   1. 正在跟办公室说话的那个 agent（老板桌）；
 *   2. 同一工作区里的第一个 agent；
 *   3. 任何一个活着的 agent。
 * 父是谁只影响子任务的归属和回执去向，不影响它干活。
 */
function pickParent(ctx, world, workspace) {
  const agents = ctx.get?.('agents');
  if (!agents) return undefined;
  const scope = workspaceKey(workspace);
  try {
    const bossId = world.live?.bossId;
    if (bossId && (!scope || workspaceKey(world.live?.agents?.[bossId]?.cwd) === scope)) {
      const boss = agents.get?.(bossId);
      if (boss) return boss;
    }
    const live = agents.list?.() ?? [];

    if (scope) {
      const sessions = ctx.get?.('sessions');
      const sameCwd = live.find((agent) => {
        try {
          return workspaceKey(sessions?.get?.(agent.id)?.header?.cwd) === scope;
        } catch {
          return false;
        }
      });
      if (sameCwd) return sameCwd;
    }
    return live[0];
  } catch {
    return undefined;
  }
}

/**
 * 派活。
 * @returns {{ok: true, childId: string, provider: string} | {ok: false, error: string}}
 */
export async function dispatchWork(ctx, world, { prompt, name, role, provider: preferred, workspace = world.live?.workspace } = {}) {
  const text = String(prompt ?? '').trim();
  if (!text) return { ok: false, error: 'empty-prompt' };

  // 岗位是"分配"的，不是猜的：只接受分工表里有的
  const roleKey = role && Object.hasOwn(DISPATCH_ROLES, role) ? String(role) : null;
  const subagents = ctx.get?.('subagents');
  if (!subagents?.startActivation) return { ok: false, error: 'no-subagent-service' };

  const provider = resolveProvider(subagents, preferred);
  if (!provider) return { ok: false, error: 'no-subagent-provider' };

  const parent = pickParent(ctx, world, workspace);
  if (!parent) return { ok: false, error: 'no-live-agent' };

  // 范围可能指向一个已经被删掉的目录：那种 cwd 传下去只会让激活在最后一步被拒
  const cwd = dispatchableCwd(workspace);
  let parentCwd;
  try { parentCwd = ctx.get?.('sessions')?.get?.(parent.id)?.header?.cwd; } catch { /* No reliable parent scope. */ }
  const scope = workspaceKey(workspace);
  // A deleted or missing target may inherit another parent's cwd. Do not load memory for either scope unless they agree.
  const memoryScope = scope && (cwd || workspaceKey(parentCwd ?? world.live?.agents?.[parent.id]?.cwd) === scope) ? scope : null;
  const persona = TEAM[roleKey] ? personaOf(roleKey) : personaFor(roleKey);
  const memory = seatMemory(world, roleKey, memoryScope);
  const memoryText = memory.length
    ? `你这个岗位最近做过这些活，沿用它们的做法和标准：\n${memory
        .map((m, i) => `${i + 1}. ${m.title}（${m.result}）${m.summary ? ` → ${m.summary}` : ''}`)
        .join('\n')}`
    : '';
  const fullPrompt = [persona, memoryText, `任务：\n${text}`].filter(Boolean).join('\n\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10 * 60 * 1000);

  // 角色持久身份：这个岗位已经有常驻子会话，就把新活递给它（带着它自己的记忆）。
  let reuseError = '';
  const seat = seatOf(world, roleKey, memoryScope);
  // DSH 里 startActivation 起的是"一次性"子代理，prompt 续接会被拒；
  // 所以只在它此刻还在岗（还没结束）时试一次，否则直接用岗位记忆 + 新开。
  const seatAgent = world.live?.agents?.[seat?.childId];
  const seatLive = memoryScope && seatAgent && workspaceKey(seatAgent.cwd) === memoryScope;
  if (seatLive && subagents.prompt) {
    try {
        await subagents.prompt(
          { childSessionId: seat.childId, delivery: 'queue', content: [{ type: 'text', text: fullPrompt }] },
          controller.signal,
        );
        const title = shortTitle(text) || name || seat.name || '子智能体任务';
        const ticket = openRealTicket(world, seat.childId, { title, spec: text, role: roleKey, cwd: seatAgent.cwd || cwd });
        emit(world, {
          type: 'handover',
          to: seat.childId,
          ticketId: ticket?.id,
          text: `又一张活递给 ${seat.name || name || '老员工'}：「${title}」`,
        });
        // 复用路径也在这段提前 return，必须自己把兜底定时器清掉，
        // 否则 Node 进程会为这个 10 分钟定时器挂住（测试就是这么卡死的）。
        clearTimeout(timer);
        return { ok: true, childId: seat.childId, provider: provider.name, role: roleKey, ticketId: ticket?.id, reused: true };
    } catch (error) {
      // 复活不了（会话被归档 / 超容量 / 一次性子代理不可续接）：退回新开，但把原因带出去
      reuseError = String(error?.message ?? error);
    }
  }

  try {
    // DSH 的编排视图用 label 当子代理的名字：带上岗位和名字，别让它一律显示工具名
    const roleLabel = roleKey ? DISPATCH_ROLES[roleKey]?.label : '';
    const label = [roleLabel, name].filter(Boolean).join(' · ') || 'office-dispatch';
    const spec = (withName) => ({
      provider: provider.name,
      label,
      ...(withName && name ? { name } : {}),
      prompt: [{ type: 'text', text: fullPrompt }],
      parent,
      signal: controller.signal,
      delivery: 'parent',
      ...(cwd ? { cwd } : {}),
    });

    let activation;
    try {
      activation = await subagents.startActivation(spec(true));
    } catch (error) {
      // 名字被占用（复用的老会话还占着这个名字）：去掉名字再来一次
      if (!/already used/i.test(String(error?.message ?? error))) throw error;
      activation = await subagents.startActivation(spec(false));
    }
    const childId = String(activation.childId ?? '');
    // 派活的人知道这活叫什么：先登记，工位和工单都别用正文截断当名字
    // 标题写任务，不留人名：人名在名册和工位上
    seedDispatch(world, childId, { name, title: shortTitle(text) || name, role: roleKey, cwd });
    // 竞态：事件可能已经先到，再盖一次名字和岗位
    labelDispatch(world, childId, name, roleKey);
    // 记住这个岗位的常驻会话，下次同岗位直接复用
    if (roleKey) bindSeat(world, roleKey, childId, name, memoryScope);
    const ticketId = world.tickets && Object.values(world.tickets).find((t) => t.childId === childId)?.id;
    if (cwd && ticketId && !world.tickets[ticketId].cwd) world.tickets[ticketId].cwd = cwd;
    return { ok: true, childId, provider: provider.name, role: roleKey, ticketId, ...(reuseError ? { reuseError } : {}) };
  } catch (error) {
    return { ok: false, error: `dispatch-failed: ${error?.message ?? error}` };
  } finally {
    clearTimeout(timer);
  }
}
