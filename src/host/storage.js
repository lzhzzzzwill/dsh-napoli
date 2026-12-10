// @author willzh
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Serialize saves, replace the previous snapshot atomically, keep corrupt input untouched. */
export function createWorkStore(dir, getSnapshot, logger) {
  const path = dir ? join(dir, 'live.json') : null;
  let timer = null, flight = null, dirty = false, closing = false, blocked = false;
  const status = { enabled: Boolean(path), warning: null };
  const warn = (message, error) => {
    status.warning = message;
    logger?.warn?.('[dsh-napoli] ' + message + ': ' + (error?.message ?? error));
  };
  async function load(accept) {
    if (!path) return;
    try {
      if (!accept(JSON.parse(await readFile(path, 'utf8')))) throw new Error('Unsupported work snapshot');
    } catch (error) {
      if (error?.code === 'ENOENT') return;
      blocked = true;
      warn('未能读取工单存档；已暂停保存以保护原文件。检查存档后重载插件。', error);
    }
  }
  async function saveOne() {
    const temp = join(dir, '.live-' + randomUUID() + '.tmp');
    try {
      const json = JSON.stringify(getSnapshot(), null, 2);
      await mkdir(dir, { recursive: true });
      await writeFile(temp, json, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
      await rename(temp, path);
      status.warning = null;
      return true;
    } catch (error) {
      await unlink(temp).catch(() => {});
      warn('工单和岗位记忆未保存，下次有变更时会再尝试。', error);
      return false;
    }
  }
  function flush() {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!path || blocked) return Promise.resolve();
    if (flight) return flight;
    if (!dirty) return Promise.resolve();
    flight = (async () => {
      while (dirty) {
        dirty = false;
        if (!await saveOne() && !dirty) break;
      }
    })().finally(() => {
      flight = null;
      if (dirty) return flush();
    });
    return flight;
  }
  function schedule() {
    if (!path || blocked || closing) return;
    dirty = true;
    if (flight || timer) return;
    timer = setTimeout(() => { void flush(); }, 300);
  }
  function close() {
    closing = true;
    return flush();
  }
  return { load, schedule, flush, close, status };
}

/** A live owner is evidence of activity, not evidence a ticket was completed. */
export function reconcileOpenWork(world) {
  const open = Object.values(world.tickets ?? {}).filter(ticket => ticket.real && ticket.childId &&
    !['done', 'aborted', 'review', 'returned'].includes(ticket.status));
  const ownerOf = ticket => String(ticket.assignedTo ?? ticket.childId);
  const owners = new Map();
  for (const ticket of open) {
    const id = ownerOf(ticket);
    owners.set(id, (owners.get(id) ?? 0) + 1);
  }
  let changed = false;
  for (const ticket of open) {
    const id = ownerOf(ticket);
    const agent = world.live?.agents?.[id];
    let next = 'idle';
    let note = '重启后未查到负责人在岗，工单结果待确认';
    if (agent) {
      // A transferred ticket needs its own receipt, never infer its state from another turn.
      if (owners.get(id) > 1 || id !== String(ticket.childId)) {
        note = '负责人在岗，但无法从会话状态确认本工单，等待回执';
      } else if (agent.activationActive || agent.status === 'running' || agent.status === 'blocked') {
        next = 'working';
        note = agent.status === 'blocked' ? '重启后确认负责人在等待输入' : '';
      } else {
        note = '重启后查到负责人在岗，但未看到该工单的完成回执';
      }
    }
    if (ticket.status !== next || (ticket.note ?? '') !== note) changed = true;
    ticket.status = next;
    if (note) ticket.note = note;
    else delete ticket.note;
    if (next === 'working' && ticket.endedAt != null) {
      delete ticket.endedAt;
      changed = true;
    }
  }
  return changed;
}
