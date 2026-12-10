/**
 * 工单与岗位记忆：谁在干什么、干过什么。
 *
 * 从 bridge.js 拆出来的第二刀（bridge 只剩订阅装配）。
 *   - 工单：一个子会话可以先后干多张，所以按"最新一张未收尾"定位；
 *   - 岗位座位：记这个岗位最近做过什么，下次派活时带进 prompt；
 *   - 落盘：工单 + 座位一起存，重启后能接着看。
 * @author willzh
 */

import { isAbsolute, normalize, parse, sep } from 'node:path';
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

/** Use a concrete host path, never a shared "unknown" scope. */
export function workspaceKey(workspace) {
  if (typeof workspace !== 'string' || !isAbsolute(workspace)) return null;
  const normalized = normalize(workspace);
  const root = parse(normalized).root;
  return normalized.length > root.length && normalized.endsWith(sep) ? normalized.slice(0, -1) : normalized;
}

export function seatsForWorkspace(world, workspace) {
  const scopes = world.live?.seatsByWorkspace;
  const key = workspaceKey(workspace);
  return key && scopes && Object.hasOwn(scopes, key) ? scopes[key] : undefined;
}

function ensureSeats(world, workspace) {
  const key = workspaceKey(workspace);
  if (!world.live || !key) return undefined;
  const scopes = (world.live.seatsByWorkspace ??= Object.create(null));
  if (!Object.hasOwn(scopes, key)) scopes[key] = Object.create(null);
  return scopes[key];
}

/** Reuse a role only within its own workspace. */
export function seatOf(world, role, workspace) {
  const seats = seatsForWorkspace(world, workspace);
  return role && seats && Object.hasOwn(seats, role) ? seats[role] : undefined;
}

export function rememberSeat(world, role, entry, workspace) {
  if (!role) return;
  const seats = ensureSeats(world, workspace);
  if (!seats) return;
  const seat = seatOf(world, role, workspace) ?? { childId: null, name: null };
  seats[role] = { ...seat, memory: [entry, ...(seat.memory ?? [])].slice(0, 3) };
  world.live.onChange?.();
}

export function seatMemory(world, role, workspace) {
  return seatOf(world, role, workspace)?.memory ?? [];
}

export function bindSeat(world, role, childId, name, workspace) {
  if (!role || !childId) return undefined;
  const seats = ensureSeats(world, workspace);
  if (!seats) return undefined;
  seats[role] = { ...seatOf(world, role, workspace), childId: String(childId), name: name ?? null, at: Date.now() };
  world.live.onChange?.();
  return seats[role];
}

/** 落盘用的最小状态：工单本身。名册不存，重启后用 ctx.agents.list() 重建。 */
export function serializeWork(world) {
  return {
    version: 1,
    ticketSeq: world.ticketSeq,
    tickets: world.tickets,
    // Legacy unscoped data is retained for archival recovery, never read by dispatch or the panel.
    seats: world.live?.seats ?? {},
    seatsByWorkspace: world.live?.seatsByWorkspace ?? {},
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
  world.live.seatsByWorkspace = payload.seatsByWorkspace ?? {};
  return true;
}
