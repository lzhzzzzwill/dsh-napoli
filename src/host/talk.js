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
 * @author willzh
 */

import { randomBytes } from 'node:crypto';
import { TEAM } from '../core/team.js';
import { submitTicket, ticketEvent } from './review.js';
import { liveSnapshot, scopedTickets, ticketWorkspace, inWorkspace } from './roster.js';

const transferring = new WeakMap();
const reviewing = new WeakSet();
const TEXT = (text) => [{ type: 'text', text: String(text ?? '') }];

export const isClosedTicket = ticket => ['done', 'aborted'].includes(ticket?.status);
export const isTransferredTicket = ticket => Boolean(ticket?.assignedTo);
export const isExecutingTicket = ticket => ['working', 'idle', 'blocked', 'queued'].includes(ticket?.status);

/** 唯一的回执来自当前接手人的会话；每次移交轮换回执，旧结果不能结单。 */
export function acceptHandoverReceipt(world, actorId, message) {
  if (!actorId || typeof message !== 'string') return false;
  const lines = message.trimEnd().split(/\r?\n/);
  const match = /^\[napoli:complete:(T\d+):([a-f0-9]{16})\]$/.exec(lines.pop() ?? '');
  if (!match) return false;
  const ticket = world.tickets?.[match[1]];
  if (!ticket || isClosedTicket(ticket)) return false;
  const summary = lines.join('\n').trim().slice(0, 12000);
  const pending = transferring.get(ticket);
  if (pending) {
    if (pending.targetId !== actorId || pending.receipt !== match[2]) return false;
    pending.ack = { summary };
    return true;
  }
  if (ticket.assignedTo !== actorId || ticket.handoverReceipt !== match[2]) return false;
  return submitTicket(world, ticket, actorId, summary);
}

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
 * 优先由目标树的 root 转发。目标就是 root 时，才在同树的其他成员中找发送方。
 */
function senderFor(ctx, world, target) {
  const agents = ctx.get?.('agents');
  const subagents = ctx.get?.('subagents');
  const targetId = String(target?.id ?? '');
  let targetRoot;
  try { targetRoot = subagents?.rootOf?.(target); }
  catch {
    // A child can be between activations while its creator remains live.
    const parentId = world.live?.agents?.[targetId]?.parent;
    try {
      const parent = parentId && agents?.get?.(parentId);
      if (parent) targetRoot = subagents.rootOf(parent);
    } catch { /* The host will still validate the delivery. */ }
  }
  if (targetRoot?.id && targetRoot.id !== targetId) return targetRoot;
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
  for (const candidate of candidates) {
    const id = String(candidate?.id ?? '');
    if (!id || id === targetId) continue;
    if (!targetRoot?.id) return candidate;
    try {
      if (subagents.rootOf(candidate)?.id === targetRoot.id) return candidate;
    } catch { /* This candidate is no longer available. */ }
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
    if (error?.code === 'NOT_RESUMABLE' || /cannot be resumed/i.test(message)) return { ok: false, error: 'session-not-resumable' };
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
  const ticket = typeof ticketId === 'string' && /^T\d+$/.test(ticketId) ? world.tickets?.[ticketId] : undefined;
  if (!ticket || (workspace && !inWorkspace(ticketWorkspace(world, ticket), workspace))) return { ok: false, error: 'no-such-ticket' };

  const { subagents } = services(ctx);
  if (!subagents?.sendMessage) return { ok: false, error: 'no-subagent-service' };

  const match = findTarget(ctx, world, target, workspace);
  if (!match.agent) return match;
  const agent = match.agent;
  const from = ticket.assignedTo ?? ticket.childId;
  if (agent.id === from && ticket.status !== 'returned') return { ok: false, error: 'already-owns' };
  if (isClosedTicket(ticket)) return { ok: false, error: 'closed-ticket' };
  if (ticket.status === 'review') return { ok: false, error: 'awaiting-review' };
  if (reviewing.has(ticket)) return { ok: false, error: 'review-pending' };
  if (transferring.has(ticket)) return { ok: false, error: 'handover-pending' };
  const sender = senderFor(ctx, world, agent);
  if (!sender) return { ok: false, error: 'no-sender' };
  const targetId = String(agent.id);
  const receipt = randomBytes(8).toString('hex');
  const pending = { targetId, receipt };
  const body = [
    '这张工单移交给你：' + ticket.id + ' · ' + ticket.title,
    ticket.spec, ticket.status === 'returned' && ticket.reviewReason ? '验收退回原因：' + ticket.reviewReason : '', String(note ?? '').trim(),
    '完成并交付后，先汇报结论。实际产物可报告 HTTPS 链接，或单独一行写 文件：`路径` / Commit：`哈希`。\n' +
    '把以下回执单独放在最后一行（未完成时不要发送）：\n' +
      '[napoli:complete:' + ticket.id + ':' + receipt + ']',
  ].filter(Boolean).join('\n\n');
  transferring.set(ticket, pending);
  try {
    await subagents.sendMessage(sender, agent.id, TEXT(body), { signal: AbortSignal.timeout(30000) });
    if (isClosedTicket(ticket) || ticket.status === 'review') return { ok: false, error: 'closed-during-handover' };
    ticket.assignedTo = targetId;
    ticket.handoverFrom = from;
    ticket.handoverAt = Date.now();
    ticket.handoverReceipt = receipt;
    ticket.status = 'working';
    delete ticket.note;
    delete ticket.endedAt;
    ticketEvent(world, ticket, {
      from, to: targetId, action: 'handover', at: ticket.handoverAt,
      text: '工单 ' + ticket.id + ' 已移交给 ' + (world.live?.agents?.[targetId]?.name || targetId),
    });
    if (pending.ack) submitTicket(world, ticket, targetId, pending.ack.summary);
    else world.live?.onChange?.();
    return { ok: true, ticketId: ticket.id, from, targetId };
  } catch (error) {
    return { ok: false, error: `handover-failed: ${error?.message ?? error}` };
  } finally {
    transferring.delete(ticket);
  }
}

/** User decisions are scoped and versioned; a stale panel cannot approve a newer delivery. */
export async function reviewTicket(ctx, world, { ticketId, decision, reason, reviewVersion, workspace = world.live?.workspace } = {}) {
  const ticket = typeof ticketId === 'string' && /^T\d+$/.test(ticketId) ? world.tickets?.[ticketId] : undefined;
  const cwd = ticket && ticketWorkspace(world, ticket);
  if (!ticket || (workspace && !inWorkspace(cwd, workspace))) return { ok: false, error: 'no-such-ticket' };
  if (ticket.status !== 'review' || typeof reviewVersion !== 'string' || ticket.reviewVersion !== reviewVersion) {
    return { ok: false, error: 'stale-review' };
  }
  if (reviewing.has(ticket) || transferring.has(ticket)) return { ok: false, error: 'review-pending' };
  if (decision === 'approve') {
    const at = Date.now();
    ticket.status = 'done';
    ticket.endedAt = at;
    ticket.result = 'approved';
    delete ticket.reviewVersion;
    delete ticket.note;
    ticketEvent(world, ticket, { from: 'user', to: ticket.delivery?.sessionId, action: 'approve', at,
      text: '用户已验收工单 ' + ticket.id });
    world.live?.onChange?.();
    return { ok: true, status: ticket.status, ticketId };
  }
  if (decision !== 'return') return { ok: false, error: 'invalid-review-decision' };
  if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 600) {
    return { ok: false, error: 'invalid-review-reason' };
  }

  const note = reason.trim();
  const ownerId = String(ticket.assignedTo ?? ticket.childId ?? '');
  const owner = world.live?.agents?.[ownerId];
  const waitForOwner = cause => {
    ticket.status = 'returned';
    ticket.progress = 0;
    ticket.result = 'returned';
    ticket.reviewReason = note;
    ticket.note = cause;
    delete ticket.reviewVersion;
    delete ticket.handoverReceipt;
    ticketEvent(world, ticket, { from: 'user', to: ownerId, action: 'return', note,
      text: '用户已退回工单 ' + ticket.id + '，等待重新移交' });
    world.live?.onChange?.();
    return { ok: true, status: ticket.status, ticketId, dispatched: false };
  };
  const { subagents, agents } = services(ctx);
  if (!owner || owner.status === 'off' || !cwd || !inWorkspace(owner.cwd, cwd) || !subagents?.sendMessage) {
    return waitForOwner('已退回，当前接手人不在可投递范围。请将工单移交给在岗成员。');
  }
  let target = owner;
  try { target = agents?.get?.(ownerId) ?? owner; } catch { /* use last verified roster entry */ }
  const sender = senderFor(ctx, world, target);
  if (!sender) return waitForOwner('已退回，但没有可代发的在岗会话。请将工单移交给在岗成员。');

  const receipt = randomBytes(8).toString('hex');
  const pending = { targetId: ownerId, receipt };
  const body = [
    '验收退回工单：' + ticket.id + ' · ' + ticket.title, ticket.spec,
    '退回原因：' + note,
    '完成返工后先汇报结论，实际产物可写 HTTPS 链接、文件：`路径` 或 Commit：`哈希`。\n' +
    '把这条回执单独放在最后一行（未完成时不要发送）：\n' +
      '[napoli:complete:' + ticket.id + ':' + receipt + ']',
  ].filter(Boolean).join('\n\n');
  reviewing.add(ticket);
  transferring.set(ticket, pending);
  try {
    await subagents.sendMessage(sender, ownerId, TEXT(body), { signal: AbortSignal.timeout(30000) });
    if (world.tickets?.[ticketId] !== ticket) return { ok: false, error: 'stale-review' };
    ticket.assignedTo = ownerId; // A revision requires its own receipt even if the original owner stays.
    ticket.handoverReceipt = receipt;
    ticket.status = 'working';
    ticket.progress = 0;
    ticket.result = 'reworking';
    ticket.reviewReason = note;
    delete ticket.reviewVersion;
    delete ticket.note;
    ticketEvent(world, ticket, { from: 'user', to: ownerId, action: 'return', note,
      text: '用户已退回工单 ' + ticket.id + '，已通知接手人返工' });
    if (pending.ack) submitTicket(world, ticket, ownerId, pending.ack.summary);
    else world.live?.onChange?.();
    return { ok: true, status: ticket.status, ticketId, dispatched: true };
  } catch {
    if (world.tickets?.[ticketId] !== ticket) return { ok: false, error: 'stale-review' };
    return waitForOwner('已退回，但未能确认返工通知送达。请核对原会话，或移交给在岗成员。');
  } finally {
    transferring.delete(ticket);
    reviewing.delete(ticket);
  }
}
