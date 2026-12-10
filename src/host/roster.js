/**
 * 名册与视图：谁在岗、坐哪儿、看哪个工作区。
 *
 * 从 bridge.js 拆出来的第三刀（bridge 只剩事件订阅装配）。
 * 这里只读世界状态、算出页面要的快照，不改世界。
 * @author willzh
 */

import { readSessionContext } from './context.js';
import { characterName } from './naming.js';
import { ticketFor, seatsForWorkspace } from './work.js';
import { TEAM, inferTeam } from '../core/team.js';
import { DISPATCH_ROLES } from '../core/roles.js';

/** 5 张员工工位；老板桌 S0 留给正在对话的那个智能体。 */
export const STAFF_DESKS = ['S1', 'S2', 'S3', 'S5', 'S6'];

/** 快照要读 tokenMeter / sessions（可选服务，没有就跳过）。 */
const contexts = new WeakMap();
export function bindRosterContext(world, ctx) {
  contexts.set(world, ctx);
}

export function liveOf(world) {
  if (!world.live) world.live = { available: true, agents: {}, seq: 0 };
  return world.live;
}

export function seatBoss(world, agentId) {
  const live = world.live;
  const id = String(agentId ?? '');
  if (!live || !live.agents[id]) return false;
  live.bossId = id;
  return true;
}

/** 限定办公室看哪个工作区（传空值 = 看全部）。 */
export function setWorkspaceFocus(world, workspace) {
  const live = world.live;
  if (!live) return false;
  live.workspace = typeof workspace === 'string' && workspace ? workspace : null;
  return true;
}

/** 一条事件是否属于当前范围（没有 cwd 的事件属于"世界本身"，永远显示）。 */
export function eventInScope(world, event, workspace = world.live?.workspace) {
  if (!workspace || !event?.cwd) return true;
  return inWorkspace(event.cwd, workspace);
}

/** 路径比较：同一个工作区或它的子目录，都算同一个工作区。 */
export function inWorkspace(cwd, workspace) {
  if (!cwd || !workspace) return false;
  const a = String(cwd).replace(/\/+$/, '');
  const b = String(workspace).replace(/\/+$/, '');
  return a === b || a.startsWith(b + '/');
}

// 工单保留原执行会话的工作区，换负责人不改变来源。
export function ticketWorkspace(world, ticket) {
  if (ticket.cwd) return ticket.cwd;
  const id = ticket.childId;
  if (!id) return null;
  const livePath = world.live?.agents?.[id]?.cwd;
  if (livePath) return livePath;
  try { return contexts.get(world)?.get?.('sessions')?.get?.(id)?.header?.cwd || null; }
  catch { return null; }
}

export async function restoreTicketWorkspaces(world, ctx, persist) {
  const missing = Object.values(world.tickets).filter(t => t.childId && !t.cwd);
  if (!missing.length) return;
  const local = new Map(missing.map(t => [t.childId, ticketWorkspace(world, t)]));
  if (missing.some(t => !local.get(t.childId))) {
    try {
      for (const { header } of await ctx.get?.('sessionPersistence')?.list?.({ signal: AbortSignal.timeout(30000) }) ?? []) {
        if (header.cwd && local.has(header.id)) local.set(header.id, header.cwd);
      }
    } catch { /* Unavailable historical sources stay in the all-workspaces view. */ }
  }
  let changed = false;
  for (const t of missing) {
    if (!t.cwd && local.get(t.childId) && world.tickets[t.id] === t) {
      t.cwd = local.get(t.childId);
      changed = true;
    }
  }
  if (changed) persist();
}

export function scopedTickets(world, workspace) {
  return Object.values(world.tickets).filter(t => !workspace || inWorkspace(ticketWorkspace(world, t), workspace));
}

/**
 * 快照：先按工作区过滤，再按活跃度排座。
 * 座位只有 5 张 + 1 张老板桌，坐不下的站过道 —— 过道里的也必须画出来，不能凭空消失。
 */
export function liveSnapshot(world, workspace = world.live?.workspace ?? null, withContext = true, memberInScope = entry => inWorkspace(entry.cwd, workspace)) {
  const live = world.live;
  if (!live) {
    // 早退分支也要给全字段：页面直接读 .length 时不能因为少一个键抛错
    return { available: false, scoped: false, scope: null, seats: [], agents: [], aisle: [], workspaces: [] };
  }

  const all = Object.values(live.agents);
  const scoped = Boolean(workspace);
  const inScope = scoped ? all.filter(memberInScope) : all;

  // 同一岗位优先给正在执行任务的成员。工具调用频率不参与排座。
  const working = entry => Boolean(entry.activationActive || entry.activeCalls?.size || entry.status === 'running');
  const priority = entry => (working(entry) || entry.status === 'blocked') ? 1 : 0;
  const roleFor = entry => entry.role ?? live.dispatch?.[entry.id]?.role
    ?? world.tickets[ticketFor(world, entry.id) ?? '']?.role ?? inferTeam(entry.preset) ?? inferTeam(entry.name) ?? null;
  const deskRoleFor = role => ({ tester: 'qa', planner: 'product' })[role] ?? role;
  const bossId = live.bossId && inScope.some((entry) => entry.id === live.bossId) ? live.bossId : null;
  const initiator = inScope.find(entry => entry.id === bossId);
  const initiatorRole = initiator && deskRoleFor(roleFor(initiator));
  const boss = initiator && (!TEAM[initiatorRole] || initiatorRole === 'lead') ? initiator : null;
  const staff = inScope
    .filter((entry) => entry !== boss)
    .sort((a, b) => priority(b) - priority(a));

  const assigned = new Map();
  const occupied = new Set(boss ? ['S0'] : []);
  const aisle = [];
  const flexible = [];
  for (const entry of staff) {
    const role = deskRoleFor(roleFor(entry));
    const desk = Object.hasOwn(TEAM, role) ? TEAM[role].station : null;
    if (!desk) { flexible.push(entry); continue; }
    if (occupied.has(desk)) { aisle.push(entry); continue; }
    occupied.add(desk);
    assigned.set(entry.id, desk);
  }
  const free = STAFF_DESKS.filter(id => !occupied.has(id));
  for (const entry of flexible) {
    if (free.length) assigned.set(entry.id, free.shift());
    else aisle.push(entry);
  }
  const seated = staff.filter(e => assigned.has(e.id)).map(e => ({ ...e, station: assigned.get(e.id) }));

  const view = (entry) => {
    const roleKey = roleFor(entry);
    const deskRole = deskRoleFor(roleKey);
    const persona = characterName(entry.id, entry.explicitName || live.dispatch?.[entry.id]?.name);
    return {
    id: entry.id,
    // 角色跟随 Agent 身份，工位单独由岗位决定。
    name: persona,
    realName: persona !== entry.name ? entry.name : null,
    role: roleKey,
    deskRole,
    roleLabel: DISPATCH_ROLES[roleKey]?.label ?? null,
    station: entry.station ?? null,
    status: entry.status === 'blocked' ? 'blocked' : working(entry) ? 'running' : entry.status ?? 'idle',
    activity: entry.activity ?? '',
    action: entry.action ?? '',
    tool: entry.tool ?? '',
    actionAt: entry.actionAt ?? null,
    deviceActive: Boolean(entry.activeCalls?.size),
    preset: entry.preset ?? null,
    parent: entry.parent ?? null,
    isSubagent: entry.isSub === true || Boolean(entry.parent),
    cwd: entry.cwd ?? null,
    bubble: entry.bubble ? { text: entry.bubble.text, at: entry.bubble.at } : null,
    context: withContext ? readSessionContext(contexts.get(world), entry.id) : null,
    };
  };

  // 工作区清单：页面上的切换器用它
  const byWorkspace = new Map();
  for (const entry of all) {
    const path = entry.cwd ?? '（未知工作区）';
    byWorkspace.set(path, (byWorkspace.get(path) ?? 0) + 1);
  }

  // 岗位记忆：页面上要能看见「这个岗位干过什么」
  // Without a specific viewport, do not blend different workspaces into the same role card.
  const scopes = Object.keys(live.seatsByWorkspace ?? {});
  const memoryWorkspace = workspace ?? (scopes.length === 1 ? scopes[0] : null);
  const seats = Object.entries(seatsForWorkspace(world, memoryWorkspace) ?? {})
    .filter(([, seat]) => seat && (seat.memory?.length || seat.name))
    .map(([role, seat]) => ({
      role,
      deskRole: deskRoleFor(role),
      label: DISPATCH_ROLES?.[role]?.label ?? role,
      name: seat.name ?? null,
      memory: (seat.memory ?? []).slice(0, 3).map((m) => ({ title: m.title, result: m.result, summary: m.summary ?? '', at: m.at ?? null })),
    }));

  return {
    available: live.available !== false,
    scoped,
    scope: workspace,
    seats,
    workspaces: [...byWorkspace.entries()].map(([path, count]) => ({ path, count })),
    agents: [...(boss ? [{ ...boss, station: 'S0' }] : []), ...seated].map(view),
    aisle: aisle.map(view),
  };
}
