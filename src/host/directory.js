// @author willzh
// Read the same DSH journal facts as the office ledger. Fork-inherited events belong to the ancestor.
import { characterName, GENERIC_PRESETS, shortId, isPlaceholder } from './naming.js';
import { inWorkspace } from './roster.js';

export function recordIdentity(identity, event) {
  const data = event?.data;
  if (!data) return;
  if (event.type === 'session/title' && data.title) identity.title = data.title;
  if (event.type === 'subagent/descriptor' && data.label) identity.label = data.label;
  if (event.type === 'subagent/catalog' && data.childId) {
    (identity.children ??= new Map()).set(data.childId, { name: data.name, label: data.label });
  }
}

export function workspaceRegistry(ctx) {
  try { return ctx.get?.('workspaceRegistry')?.list?.() ?? []; }
  catch { return []; }
}

export function scopeMatcher(registered, scope) {
  if (!scope) return () => true;
  const nested = registered.map(ws => ws.path).filter(path => inWorkspace(path, scope) && !inWorkspace(scope, path));
  return cwd => inWorkspace(cwd, scope) && !nested.some(path => inWorkspace(cwd, path));
}

export function officeDirectory(registered, world, records, matches) {
  const projects = new Map();
  const nodes = new Map();
  const project = (path, title) => {
    if (!projects.has(path)) projects.set(path, { path, title: title || path?.split('/').filter(Boolean).pop() || '未关联工作区', count: 0, conversations: [] });
    return projects.get(path);
  };
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { id });
    return nodes.get(id);
  };
  const addHeader = h => {
    if (!h?.id) return;
    const n = node(h.id);
    n.cwd ??= h.cwd;
    n.parent ??= h.parentSession;
    n.isSub ||= h.origin === 'subagent';
    n.preset ??= h.agentPreset;
  };
  for (const ws of registered ?? []) {
    if (!ws.path) continue;
    project(ws.path, ws.title);
    for (const id of ws.sessionIds ?? []) node(id).workspace = ws.path;
    for (const header of ws.getSessionHeaders?.() ?? []) addHeader(header);
  }
  const paths = [...projects.keys()].sort((a, b) => b.length - a.length);
  const workspaceOf = cwd => paths.find(path => inWorkspace(cwd, path)) ?? cwd ?? null;
  for (const { header, identity } of records) {
    addHeader(header);
    const n = node(header.id);
    n.title = identity?.title;
    n.label ||= identity?.label;
    for (const [id, child] of identity?.children ?? []) {
      const c = node(id);
      c.parent = n.id;
      c.hostName ||= child.name;
      c.label ||= child.label;
    }
  }
  for (const t of Object.values(world.tickets)) {
    if (!t.childId) continue;
    const n = node(t.childId);
    n.parent ??= t.parentSessionId;
    n.cwd ??= t.cwd;
    n.role ??= t.role;
  }
  for (const a of Object.values(world.live?.agents ?? {})) {
    const n = node(a.id);
    n.live = a;
    n.cwd ??= a.cwd;
    n.parent ??= a.parent;
    n.isSub ||= a.isSub;
    n.hostName ||= a.explicitName;
    n.label ||= a.agentLabel;
    n.title ||= a.sessionTitle || (!isPlaceholder(a.name) && a.name !== a.explicitName ? a.name : null);
    n.role = a.role || world.live.dispatch?.[a.id]?.role || n.role;
  }
  const groups = new Map();
  const members = new Map();
  for (const n of nodes.values()) {
    let root = n;
    const seen = new Set([n.id]);
    while (root.parent && nodes.has(root.parent) && !seen.has(root.parent)) {
      root = nodes.get(root.parent);
      seen.add(root.id);
    }
    const path = root.workspace || workspaceOf(root.cwd) || n.workspace || workspaceOf(n.cwd);
    const p = project(path);
    if (n.live) p.count++;
    // An unavailable parent identifies the conversation but does not create an extra character.
    const rootId = root.parent && !seen.has(root.parent) ? root.parent : root.id;
    let group = groups.get(p);
    if (!group) {
      group = new Map();
      groups.set(p, group);
    }
    let conversation = group.get(rootId);
    if (!conversation) {
      conversation = { id: rootId, title: rootId === root.id && root.title || '对话 ' + shortId(rootId), agents: [] };
      group.set(rootId, conversation);
      p.conversations.push(conversation);
    }
    const hostName = n.hostName || (n.preset && !GENERIC_PRESETS.has(n.preset) ? n.preset : null);
    const name = characterName(n.id, hostName);
    const agent = { id: n.id, name, hostName, label: n.label, parent: n.parent || null, role: n.role,
      isSubagent: Boolean(n.isSub || n.parent), status: n.live ? (n.live.activationActive || n.live.activeCalls?.size ? 'running' : n.live.status || 'idle') : 'offline' };
    conversation.agents.push(agent);
    members.set(n.id, { agent, conversation, project: p });
  }
  const byName = new Map();
  for (const { agent } of members.values()) {
    if (!byName.has(agent.name)) byName.set(agent.name, []);
    byName.get(agent.name).push(agent);
  }
  for (const peers of byName.values()) {
    if (peers.length < 2) continue;
    let width = 4;
    while (new Set(peers.map(a => a.id.slice(-width))).size < peers.length) width++;
    for (const agent of peers) agent.name += ' #' + agent.id.slice(-width);
  }
  for (const { conversations } of projects.values()) {
    for (const c of conversations) c.agents.sort((a, b) => Number(b.id === c.id) - Number(a.id === c.id));
  }
  const list = [...projects.values()];
  return { members, workspaces: list.filter(p => p.path).map(({ path, title, count, conversations }) => ({
    path, title, count, conversationCount: conversations.length,
    // The active scope already supplies full conversation records in projects.
    ...(!matches(path) && { chatLinks: conversations.map(c => ({
      id:c.id, title:c.title, canOpen:c.agents.some(a => a.id === c.id),
    })) }),
  })),
    projects: list.filter(p => matches(p.path)) };
}
