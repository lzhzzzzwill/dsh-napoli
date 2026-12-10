// @author willzh
import { recordIdentity } from './directory.js';
// RMB per million tokens, off-peak. The published peak rates are double.
// https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ (2026-11-30)
const flash = [1, 0.02, 4];
const rates = new Map([
  ['deepseek-flash', flash], ['deepseek-v4-flash', flash], ['deepseek-v4-flash-vision-exp', flash],
  ['deepseek-v4-pro', [4.5, 0.15, 13.5]],
]);
const official = new Set(['deepseek-account', 'deepseek-official']);
const counters = () => ({ low: 0, high: 0, priced: 0, skipped: 0 });
const ledger = () => ({ ...counters(), missing: new Map(), identity: {}, route: null, offset: 0 });
const validCount = n => Number.isSafeInteger(n) && n >= 0;

// Published 2026 holiday blocks (国务院办公厅, 国办发明电〔2025〕7号).
const holidays2026 = [[101,103],[215,223],[404,406],[501,505],[619,621],[925,927],[1001,1007]];
function rateBand(time) {
  if (!Number.isFinite(time)) return [1, 2];
  const date = new Date(time);
  const hour = date.getUTCHours(), day = date.getUTCDay();
  if (Number.isNaN(hour)) return [1, 2];
  // The two UTC windows fall on the same calendar day in Beijing.
  if (day === 0 || day === 6 || !((hour >= 1 && hour < 4) || (hour >= 6 && hour < 10))) return [1, 1];
  if (date.getUTCFullYear() !== 2026) return [1, 2];
  const md = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  return holidays2026.some(([start, end]) => md >= start && md <= end) ? [1, 1] : [2, 2];
}

function record(row, event, inherited, tariffs) {
  if (!inherited) recordIdentity(row.identity, event);
  if (event?.type === 'request/header') row.route = event.data.header?.config;
  if (event?.type === 'request/context') row.route = event.data;
  if (inherited || (event?.type !== 'assistant/message' && event?.type !== 'assistant/attempt')) return;
  const usage = event.data.usage ?? event.data.stream?.findLast(r => r.type === 'chunk' && r.chunk?.type === 'usage')?.chunk.usage;
  const key = [row.route?.provider, row.route?.model].filter(Boolean).join(' / ') || '未知模型';
  const tariff = tariffs.get(key);
  const rate = tariff || (official.has(row.route?.provider) && rates.get(row.route.model));
  const writes = usage?.cacheWriteTokens ?? 0;
  if (!rate || !usage || !validCount(usage.inputTokens) || !validCount(usage.outputTokens)
      || !validCount(usage.cacheReadTokens ?? 0) || !validCount(writes) || (writes && rate[3] === undefined)) {
    row.skipped++;
    row.missing.set(key, (row.missing.get(key) || 0) + 1);
    return;
  }
  // DSH inputTokens excludes cache reads; reasoning is already part of output.
  const base = (usage.inputTokens * rate[0] + (usage.cacheReadTokens ?? 0) * rate[1] + usage.outputTokens * rate[2]
    + writes * (rate[3] ?? 0)) / 1e6;
  const [low, high] = tariff ? [1, 1] : rateBand(event.time);
  row.low += low * base;
  row.high += high * base;
  row.priced++;
}

const matches = (cwd, scope) => !scope || (cwd && (cwd === scope || cwd.startsWith(scope.replace(/\/+$/, '') + '/')));

// Cache aggregates only. Live sessions supersede archived copies of the same ID.
export function createFinance(ctx, customRates = []) {
  const tariffs = new Map();
  for (const item of Array.isArray(customRates) ? customRates : []) {
    if (!item?.provider || !item.model) continue;
    const rate = [item.input, item.cacheRead, item.output];
    if (item.cacheWrite !== undefined) rate.push(item.cacheWrite);
    if (rate.every(n => Number.isFinite(n) && n >= 0)) tariffs.set(item.provider + ' / ' + item.model, rate);
  }
  const liveRows = new WeakMap();
  const archive = new Map();
  let headers = [], residentRecords = [];
  const abort = new AbortController();
  let scanning = false, nextScan = 0, listFailed = false, unread = [];

  async function syncArchive(store, resident) {
    scanning = true;
    try {
      const snapshots = await store.list({ signal: abort.signal });
      headers = snapshots.map(s => s.header);
      const found = new Set(snapshots.map(s => s.header.id));
      for (const id of archive.keys()) if (!found.has(id)) archive.delete(id);
      unread = [];
      listFailed = false;
      for (const { header, revision, formatStatus } of snapshots) {
        if (abort.signal.aborted) break;
        if (resident.has(header.id) || (archive.has(header.id) && archive.get(header.id).revision === revision)) continue;
        archive.delete(header.id);
        if (formatStatus === 'migration-required') { unread.push(header.cwd); continue; }
        try {
          const handle = await store.open(header.id, 'read', { signal: abort.signal });
          try {
            const row = ledger();
            for (;;) {
              const { events } = await handle.read(row.offset, 512, { signal: abort.signal });
              for (const event of events) record(row, event, row.offset++ < handle.inheritedEventCount, tariffs);
              if (events.length < 512) break;
            }
            archive.set(header.id, { ...row, route: null, cwd: header.cwd, revision });
          } finally { await handle.close(); }
        } catch { unread.push(header.cwd); }
      }
    } catch { listFailed = true; }
    finally { scanning = false; nextScan = Date.now() + 60000; }
  }

  function report(scope, match = matches) {
    const totals = counters();
    const missing = new Map();
    const bySession = [];
    let sessions = 0, failed = 0;
    const pick = (id, cwd, row) => ({
      id, cwd: cwd ?? null,
      low: Math.round(row.low * 1e6) / 1e6,
      high: Math.round(row.high * 1e6) / 1e6,
      priced: row.priced, skipped: row.skipped,
    });
    const add = (row, id, cwd) => {
      if (id) bySession.push(pick(id, cwd, row));
      totals.low += row.low;
      totals.high += row.high;
      totals.priced += row.priced;
      totals.skipped += row.skipped;
      for (const [key, count] of row.missing) missing.set(key, (missing.get(key) || 0) + count);
      sessions++;
    };
    const service = ctx.get?.('sessions');
    const persistence = ctx.get?.('sessionPersistence');
    const resident = new Set();
    residentRecords = [];
    for (const session of service?.list?.() ?? []) {
      const id = session.header.id;
      if (resident.has(id)) continue;
      resident.add(id);
      const visible = match(session.header.cwd, scope);
      const rec = { header: session.header };
      residentRecords.push(rec);
      if (typeof session.eventAt !== 'function' || !validCount(session.seq)) { if (visible) failed++; continue; }
      let row = liveRows.get(session);
      if (!row || row.offset > session.seq) { row = ledger(); liveRows.set(session, row); }
      while (row.offset < session.seq) {
        const event = session.eventAt(row.offset);
        record(row, event, row.offset < session.inheritedEventCount, tariffs);
        row.offset++;
      }
      rec.identity = row.identity;
      if (visible) add(row, session.header.id, session.header.cwd);
    }
    if (persistence && !abort.signal.aborted && !scanning && Date.now() >= nextScan) void syncArchive(persistence, resident);
    for (const [id, row] of archive) if (!resident.has(id) && match(row.cwd, scope)) add(row, id, row.cwd);
    return {
      available: Boolean(service?.list || persistence), archive: persistence ? (scanning ? 'loading' : listFailed ? 'failed' : 'ready') : 'absent',
      sessions, priced: totals.priced, skipped: totals.skipped, unread: failed + unread.filter(cwd => match(cwd, scope)).length,
      unpricedRoutes: [...missing].map(([model, count]) => ({ model, count })),
      customRates: tariffs.size > 0,
      low: totals.priced ? totals.low : null, high: totals.priced ? totals.high : null,
      // 每个会话（= 每个 agent）的花费，供页面按角色分摊；只保留花钱最多的 40 个
      bySession: bySession.sort((a, b) => b.low - a.low).slice(0, 40),
    };
  }
  function sessionRecords() {
    const all = new Map(headers.map(header => [header.id, { header, identity: archive.get(header.id)?.identity }]));
    for (const rec of residentRecords) all.set(rec.header.id, rec);
    return all.values();
  }
  return { report, sessionRecords, close: () => abort.abort() };
}

export function financeText(f) {
  const amount = f.low === null ? '暂无可计价用量' : '¥' + f.low.toFixed(6) + (f.high !== f.low ? ' – ¥' + f.high.toFixed(6) : '');
  return 'DSH 模型费估算（人民币，按当前公开闲时／峰时价格） ' + amount +
    '；计价 ' + f.priced + ' 次，未计价 ' + f.skipped + ' 次，未读取 ' + f.unread + ' 个会话。' +
    ({ loading: '历史会话汇总中。', failed: '历史会话列表读取失败。', absent: '仅统计已加载会话。', ready: '' }[f.archive]) +
    (f.unpricedRoutes.length ? ' 未计价明细：' + f.unpricedRoutes.map(r => r.model + ' × ' + r.count).join('、') + '。' : '') +
    ' 平台实扣账单 https://platform.deepseek.com/usage';
}
