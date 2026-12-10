// @author willzh
// DSH projections supply current capacity, estimated composition and cumulative usage.
// Only numeric history is retained here, never session messages or tool payloads.
const historyCache = new WeakMap();
const count = n => Number.isFinite(n) && n >= 0 ? n : null;

function recentHistory(session) {
  if (!Number.isSafeInteger(session.seq) || typeof session.eventAt !== 'function') return null;
  let row = historyCache.get(session);
  if (!row || row.offset > session.seq) {
    row = { offset: session.inheritedEventCount || 0, samples: [], compactions: 0, prunes: 0 };
    historyCache.set(session, row);
  }
  while (row.offset < session.seq) {
    const event = session.eventAt(row.offset);
    if (event?.type === 'compaction/summary') row.compactions++;
    if (event?.type === 'compaction/prune') row.prunes++;
    if (event?.type === 'assistant/message') {
      const usage = event.data?.usage;
      if (count(usage?.inputTokens) !== null) {
        row.samples.push(usage.inputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0));
        if (row.samples.length > 8) row.samples.shift();
      }
    }
    row.offset++;
  }
  return { samples: [...row.samples], compactions: row.compactions, prunes: row.prunes };
}

export function readSessionContext(ctx, id) {
  let session;
  try { session = ctx?.get?.('sessions')?.get?.(id); } catch { return null; }
  if (!session) return null;
  let values, pressure, history;
  try {
    values = ctx.get?.('sessionProjections')?.snapshot?.(session,
      ['contextPressure', 'contextBreakdown', 'tokenUsage', 'sessionStats'])?.values;
  } catch { /* Older profiles can still supply pressure through tokenMeter. */ }
  try { pressure = values?.contextPressure ?? ctx.get?.('tokenMeter')?.contextPressure?.(session); } catch {}
  try { history = recentHistory(session); } catch {}
  if (!pressure && !values?.contextBreakdown && !values?.tokenUsage && !values?.sessionStats && !history) return null;
  const pressureTokens = count(pressure?.pressureTokens);
  const contextWindow = count(pressure?.contextWindow);
  return {
    pressureTokens, contextWindow, projectedTokens: count(pressure?.projectedTokens),
    ratio: pressureTokens !== null && contextWindow > 0 ? pressureTokens / contextWindow : null,
    breakdown: values?.contextBreakdown ?? null, usage: values?.tokenUsage ?? null,
    stats: values?.sessionStats ?? null, history,
  };
}

export function contextText(agent) {
  const c = agent.context;
  if (!c) return '上下文暂无数据';
  const parts = [];
  if (c.ratio !== null) parts.push(`窗口 ${c.pressureTokens}/${c.contextWindow}（${Math.round(c.ratio * 100)}%）`);
  if (c.projectedTokens !== null) parts.push('下一次预计 ' + c.projectedTokens);
  if (c.breakdown) parts.push(`组成估算：系统 ${c.breakdown.systemTokens}、工具定义 ${c.breakdown.toolsTokens}、消息 ${c.breakdown.messageTokens}`);
  if (c.usage) parts.push(`累计 Token：未缓存输入 ${c.usage.uncachedInputTokens}、缓存读 ${c.usage.cacheReadTokens}、缓存写 ${c.usage.cacheWriteTokens}、输出 ${c.usage.outputTokens}`);
  if (c.stats) parts.push(`${c.stats.turns} 轮 / ${c.stats.steps} 步`);
  if (c.history) parts.push(`压缩 ${c.history.compactions} 次、剪枝 ${c.history.prunes} 次`);
  return parts.join(' · ') || '上下文暂无数据';
}
