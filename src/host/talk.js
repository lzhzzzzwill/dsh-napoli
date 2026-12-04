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

import { TEAM } from '../core/team.js';
import { liveSnapshot, scopedTickets, ticketWorkspace, inWorkspace } from './roster.js';

const transferring = new WeakSet();
const TEXT = (text) => [{ type: 'text', text: String(text ?? '') }];

function services(ctx) {
  return {
    agents: ctx.get?.('agents'),
    subagents: ctx.get?.('subagents'),
  };
}

/**
 * 找一个"不是它本人"的发送方。
 *
 * DSH 的 sendMessage 要求 sender 和 target 是同一棵 subagent 树里的**两个**成员；
 * 而 rootOf(一次性子代理) 会返回它自己，直接拿它当 sender 会报
 * 「send_message requires another agent in the subagent tree」。
 *
 * 顺序：正在对话的那个 agent → 老板桌 → 任意在岗 agent → 该子树的 root。
 * 一律排除 target 本人。
 */
function senderFor(ctx, world, target) {
  const agents = ctx.get?.('agents');
  const subagents = ctx.get?.('subagents');
  const targetId = String(target?.id ?? '');
  const candidates = [];
  try {
    const initiator = agents?.currentInitiator?.();
    if (initiator) candidates.push(initiator);
  } catch {
    /* 没有发起者就往下试 */
  }
  const bossId = world.live?.bossId;
  if (bossId) {
    try {
      const boss = agents?.get?.(bossId);
      if (boss) candidates.push(boss);
    } catch {
      /* 忽略 */
    }
  }
  try {
    for (const agent of agents?.list?.() ?? []) candidates.push(agent);
  } catch {
    /* 忽略 */
  }
  try {
    const root = subagents?.rootOf?.(target);
    if (root) candidates.push(root);
  } catch {
    /* 忽略 */
  }
  for (const candidate of candidates) {
    const id = String(candidate?.id ?? '');
    if (id && id !== targetId) return candidate;
  }
  return undefined;
}

/** 把"名字或 id"解析成一个活着的 agent。 */
function findTarget(ctx, world, query, workspace = world.live?.workspace) {
  const raw = String(query ?? '').trim();
  const missing = { ok: false, error: 'no-such-agent' };
  if (!raw) return missing;
  const live = liveSnapshot(world, workspace, false);
  const members = [...live.agents, ...live.aisle];
  const byId = members.find(a => a.id === raw);
  const agents = ctx.get?.('agents');
  const unwrap = a => ({ agent: agents?.get?.(a.id) ?? { id: a.id } });
  if (byId) return unwrap(byId);
  const matches = members.filter(a => (!workspace || inWorkspace(a.cwd, workspace)) &&
    ([a.name, a.realName, a.roleLabel, TEAM[a.deskRole]?.name].includes(raw)
    || (a.realName || a.name)?.split('/').includes(raw)));
  if (matches.length === 1) return unwrap(matches[0]);
  if (matches.length > 1) {
    const tickets = scopedTickets(world, workspace);
    return { ok: false, error: 'ambiguous-target', candidates: matches.map(a => ({
      id: a.id, name: a.realName || a.name,
      tickets: tickets.filter(t => (t.assignedTo ?? t.childId) === a.id && t.status === 'working').map(t => t.id),
    })) };
  }
  // 宿主的创建事件有时稍晚于 get(id)，保留精确 ID 的入口。
  try {
    const direct = agents?.get?.(raw);
    if (direct?.id === raw && !world.live?.agents?.[raw]
      && (!workspace || inWorkspace(ctx.get?.('sessions')?.get?.(raw)?.header?.cwd, workspace))) return { agent: direct };
  } catch { /* Unknown names need not be valid session IDs. */ }
  return missing;
}

export function resolveTarget(ctx, world, query) {
  return findTarget(ctx, world, query).agent;
}

/**
 * 给一个在岗 agent 递话。
 * @returns {Promise<{ok:true, messageId:string} | {ok:false, error:string}>}
 */
export async function sayTo(ctx, world, { target, text, workspace } = {}) {
  const body = String(text ?? '').trim();
  if (!body) return { ok: false, error: 'empty-text' };

  const { subagents } = services(ctx);
  if (!subagents?.sendMessage) return { ok: false, error: 'no-subagent-service' };

  const match = findTarget(ctx, world, target, workspace);
  if (!match.agent) return match;
  const agent = match.agent;

  const sender = senderFor(ctx, world, agent);
  if (!sender) return { ok: false, error: 'no-sender' };
  try {
    const messageId = await subagents.sendMessage(sender, agent.id, TEXT(body), {
      signal: AbortSignal.timeout(30000),
    });
    return { ok: true, messageId: String(messageId ?? ''), targetId: String(agent.id) };
  } catch (error) {
    const message = String(error?.message ?? error);
    // 同一棵树里没别的成员可代发（或目标已经结束），这不是"发送失败"，是关系不成立
    if (/another agent|subagent tree/i.test(message)) return { ok: false, error: 'not-in-tree' };
    return { ok: false, error: `send-failed: ${message}` };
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
export function interruptAgent(ctx, world, { target, workspace } = {}) {
  const { subagents } = services(ctx);
  if (!subagents?.interrupt) return { ok: false, error: 'no-subagent-service' };

  const match = findTarget(ctx, world, target, workspace);
  if (!match.agent) return match;
  const agent = match.agent;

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
export async function handoverTicket(ctx, world, { ticketId, target, note, workspace = world.live?.workspace } = {}) {
  const ticket = world.tickets?.[ticketId];
  if (!ticket || (workspace && !inWorkspace(ticketWorkspace(world, ticket), workspace))) return { ok: false, error: 'no-such-ticket' };

  const { subagents } = services(ctx);
  if (!subagents?.sendMessage) return { ok: false, error: 'no-subagent-service' };

  const match = findTarget(ctx, world, target, workspace);
  if (!match.agent) return match;
  const agent = match.agent;
  const from = ticket.assignedTo ?? ticket.childId;
  if (agent.id === from) return { ok: false, error: 'already-owns' };
  if (['done', 'aborted'].includes(ticket.status)) return { ok: false, error: 'closed-ticket' };
  if (transferring.has(ticket)) return { ok: false, error: 'handover-pending' };
  const sender = senderFor(ctx, world, agent);
  if (!sender) return { ok: false, error: 'no-sender' };
  const body = [`这张工单移交给你：${ticket.id} · ${ticket.title}`, ticket.spec, String(note ?? '').trim()].filter(Boolean).join('\n\n');
  transferring.add(ticket);
  try {
    await subagents.sendMessage(sender, agent.id, TEXT(body), { signal: AbortSignal.timeout(30000) });
    ticket.assignedTo = String(agent.id);
    ticket.handoverFrom = from;
    ticket.handoverAt = Date.now();
    world.live?.onChange?.();
    return { ok: true, ticketId: ticket.id, from, targetId: String(agent.id) };
  } catch (error) {
    return { ok: false, error: `handover-failed: ${error?.message ?? error}` };
  } finally {
    transferring.delete(ticket);
  }
}
