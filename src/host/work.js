/**
 * 工单与岗位记忆：谁在干什么、干过什么。
 *
 * 从 bridge.js 拆出来的第二刀（bridge 只剩订阅装配）。
 *   - 工单：一个子会话可以先后干多张，所以按"最新一张未收尾"定位；
 *   - 岗位座位：记这个岗位最近做过什么，下次派活时带进 prompt；
 *   - 落盘：工单 + 座位一起存，重启后能接着看。
 */

import { createTicket } from '../core/world.js';

/**
 * 这个子会话当前该更新哪张工单。
 *
 * 一个子会话可能先后干好几张（角色持久身份就是复用同一个会话），
 * 所以不能用"会话 → 工单"的一对一映射；取它最新一张还没收尾的工单。
 */
export function ticketFor(world, childId) {
  const id = String(childId ?? '');
  if (!id) return undefined;
  let newest;
  for (const ticket of Object.values(world.tickets ?? {})) {
    if (ticket.childId !== id) continue;
    if (!newest || (ticket.startedAt ?? 0) >= (newest.startedAt ?? 0)) newest = ticket;
  }
  if (!newest) return undefined;
  const open = Object.values(world.tickets).find(
    (t) => t.childId === id && t.status !== 'done' && t.status !== 'aborted' && (t.startedAt ?? 0) >= (newest.startedAt ?? 0),
  );
  return (open ?? newest).id;
}

export function openRealTicket(world, childId, patch = {}) {
  const live = world.live;
  if (!live) return undefined;
  const ticket = createTicket(world, {
    title: patch.title || '子智能体任务',
    spec: patch.spec ?? '',
    priority: patch.priority ?? 'normal',
    by: 'agent',
  });
  Object.assign(ticket, {
    real: true,
    childId,
    cwd: patch.cwd || live.agents?.[childId]?.cwd || null,
    role: patch.role ?? null,
    status: 'working',
    startedAt: patch.startedAt ?? Date.now(),
    lastAction: '',
  });
  live.onChange?.();
  return ticket;
}

/**
 * 角色座位：一个岗位可以绑定一个常驻子会话，下次派同样的岗位就复用它。
 * 这是"虚拟角色"的落点：同一个「测试」反复上工，带着自己的上下文和记忆。
 */
export function seatOf(world, role) {
  if (!role) return undefined;
  return world.live?.seats?.[role];
}

/**
 * 记一条岗位记忆。子代理不能被 prompt 续接（一次性），
 * 所以"同一个角色的记忆"由我们自己维护：下次派同岗位的活时，把最近几条带进 prompt。
 */
export function rememberSeat(world, role, entry) {
  const live = world.live;
  if (!live || !role) return;
  live.seats = live.seats ?? {};
  const seat = live.seats[role] ?? { childId: null, name: null };
  seat.memory = [entry, ...(seat.memory ?? [])].slice(0, 3);
  live.seats[role] = seat;
  live.onChange?.();
}

/** 这个岗位最近做过什么（最新在前，最多 3 条）。 */
export function seatMemory(world, role) {
  return world.live?.seats?.[role]?.memory ?? [];
}

export function bindSeat(world, role, childId, name) {
  const live = world.live;
  if (!live || !role || !childId) return undefined;
  live.seats = live.seats ?? {};
  live.seats[role] = { ...live.seats[role], childId: String(childId), name: name ?? null, at: Date.now() };
  live.onChange?.();
  return live.seats[role];
}

/** 落盘用的最小状态：工单本身。名册不存，重启后用 ctx.agents.list() 重建。 */
export function serializeWork(world) {
  return {
    version: 1,
    ticketSeq: world.ticketSeq,
    tickets: world.tickets,
    seats: world.live?.seats ?? {},
  };
}

/** 恢复工单。上次没跑完的（working）标成 idle：跑它的 agent 已经不在了。 */
export function hydrateWork(world, payload) {
  if (!payload || payload.version !== 1) return false;
  world.ticketSeq = Number(payload.ticketSeq ?? 0) || 0;
  world.tickets = payload.tickets ?? {};
  for (const ticket of Object.values(world.tickets)) {
    if (ticket.status === 'working') {
      ticket.status = 'idle';
      ticket.note = '插件重启过，这张单子的状态未知';
    }
  }
  if (!world.live) world.live = { available: true, agents: {}, seq: 0 };
  world.live.seats = payload.seats ?? {};
  return true;
}
