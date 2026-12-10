// @author willzh
import { randomBytes } from 'node:crypto';
import { emit } from '../core/world.js';
import { realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { ticketWorkspace } from './roster.js';
import { rememberSeat } from './work.js';

export function ticketEvent(world, ticket, { from, to, action, note, text, at = Date.now() }) {
  const entry = { action, at, ...(from ? { from } : {}), ...(to ? { to } : {}), ...(note ? { note } : {}) };
  ticket.history = [...(Array.isArray(ticket.history) ? ticket.history : []), entry];
  if (text && Array.isArray(world.events) && world.meta) {
    emit(world, { type: 'handover', from, to, at, ticketId: ticket.id, cwd: ticketWorkspace(world, ticket), text });
  }
}

function safeArtifactUrl(value) {
  try {
    if (typeof value !== 'string' || value.length > 2000) return null;
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}

/** Only links actually reported in the delivery are exposed. No fabricated file links. */
function reportedPath(value, cwd) {
  if (typeof value !== 'string' || value.length > 1000 || !cwd || !isAbsolute(cwd)) return null;
  try {
    const root = realpathSync(cwd);
    const file = realpathSync(resolve(root, value));
    const rel = relative(root, file);
    if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel) || !statSync(file).isFile()) return null;
    return file;
  } catch { return null; }
}

function artifactsFrom(message, cwd) {
  const artifacts = new Map();
  for (const [, label, raw] of message.matchAll(/\[([^\]\r\n]{1,160})\]\((https:\/\/[^\s)]+)\)/gi)) {
    const url = safeArtifactUrl(raw);
    if (url && !artifacts.has(url)) artifacts.set(url, { label, url });
    if (artifacts.size >= 20) break;
  }
  for (const [, raw] of message.matchAll(/^(?:[-*]\s+)?(?:文件|产物|artifact|file)\s*[:：]\s*`([^`\r\n]+)`\s*$/gmi)) {
    if (artifacts.size >= 20) break;
    const path = reportedPath(raw, cwd);
    if (path && !artifacts.has(path)) artifacts.set(path, { label: raw.slice(0, 160), path });
  }
  for (const [, hash] of message.matchAll(/^(?:[-*]\s+)?(?:提交|commit)\s*[:：]\s*`?([a-f0-9]{7,40}|[a-f0-9]{64})`?\s*$/gmi)) {
    if (artifacts.size >= 20) break;
    if (!artifacts.has(hash)) artifacts.set(hash, { label: 'Commit ' + hash, commit: hash });
  }
  return [...artifacts.values()];
}

export function reviewSnapshot(ticket, cwd = ticket.cwd) {
  const d = ticket.delivery;
  const delivery = !d || typeof d !== 'object' ? null : {
    summary: typeof d.summary === 'string' ? d.summary.slice(0, 600) : '',
    sessionId: typeof d.sessionId === 'string' ? d.sessionId : null,
    submittedAt: Number.isFinite(d.submittedAt) ? d.submittedAt : null,
    artifacts: (Array.isArray(d.artifacts) ? d.artifacts : []).slice(0, 20).flatMap(a => {
      const url = safeArtifactUrl(a?.url);
      if (url) return [{ label: String(a?.label || url).slice(0, 160), url }];
      const path = reportedPath(a?.path, cwd);
      if (path) return [{ label: String(a?.label || path).slice(0, 160), path }];
      if (typeof a?.commit === 'string' && /^(?:[a-f0-9]{7,40}|[a-f0-9]{64})$/i.test(a.commit)) {
        return [{ label: 'Commit ' + a.commit, commit: a.commit }];
      }
      return [];
    }),
  };
  const history = (Array.isArray(ticket.history) ? ticket.history : []).slice(-100).flatMap(entry => {
    if (typeof entry?.action !== 'string') return [];
    return [{
      action: entry.action.slice(0, 40), at: Number.isFinite(entry.at) ? entry.at : (entry.action === 'create' ? ticket.startedAt ?? null : null),
      from: typeof entry.from === 'string' ? entry.from : null, to: typeof entry.to === 'string' ? entry.to : null,
      note: typeof entry.note === 'string' ? entry.note.slice(0, 600) : '',
    }];
  });
  return {
    delivery, history, reviewVersion: ticket.status === 'review' ? ticket.reviewVersion ?? null : null,
    reviewReason: typeof ticket.reviewReason === 'string' ? ticket.reviewReason : '',
  };
}

/** 成功执行只交付结果，不替用户验收；原会话与接手人使用同一个入口。 */
export function submitTicket(world, ticket, actorId, message = '') {
  if (!ticket || !actorId || ['done', 'aborted', 'review', 'returned'].includes(ticket.status)) return false;
  if (String(ticket.assignedTo ?? ticket.childId) !== String(actorId)) return false;
  const body = typeof message === 'string' ? message.trim() : '';
  const summary = body.slice(0, 600);
  const at = Date.now();
  ticket.delivery = { summary, artifacts: artifactsFrom(body, ticketWorkspace(world, ticket)), sessionId: String(actorId), submittedAt: at };
  ticket.status = 'review';
  ticket.progress = 100;
  ticket.reviewVersion = randomBytes(8).toString('hex');
  ticket.result = 'submitted';
  ticket.completionSummary = summary;
  delete ticket.note;
  delete ticket.endedAt;
  delete ticket.handoverReceipt;
  ticketEvent(world, ticket, {
    from: String(actorId), to: ticket.parentSessionId, action: 'submit', at, note: summary,
    text: '工单 ' + ticket.id + ' 已交付，等待验收',
  });
  if (ticket.role) rememberSeat(world, ticket.role, {
    title: ticket.title, result: ticket.result, ...(summary ? { summary: summary.slice(0, 160) } : {}), at,
  }, ticketWorkspace(world, ticket));
  world.live?.onChange?.();
  return true;
}
