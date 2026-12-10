/**
 * 命名与文案：怎么认出一个智能体、怎么把任务正文压成标题、怎么剥掉 provider 的壳。
 *
 * 从 bridge.js 拆出来的第一批（bridge 只剩"订阅装配"）。
 * 这里全是纯函数 + 一个只读的 describe()，不写世界状态。
 * @author willzh
 */

/** 长 id 取尾 4 位；本来就是短名字（如 lead）原样用。 */
export const shortId = (id) => {
  const clean = String(id ?? '').replace(/[^a-zA-Z0-9]/g, '');
  return clean.length > 12 ? clean.slice(-4) : clean || '----';
};

/** 从 content blocks 里抠出可读文本（用户消息可能是多块）。 */
export function textOf(message, max = 48) {
  const blocks = message?.content;
  if (typeof message?.text === 'string') return message.text.slice(0, max);
  if (!Array.isArray(blocks)) return '';
  const text = blocks
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join(' ')
    .trim();
  return text.slice(0, max);
}

/** 占位名：还没拿到真名时用的，拿到正文后要替换掉。 */
// 注意：不能写 \b —— 中文字符在 JS 里是非 word 字符，"主智能体" 后面紧跟行尾时 \b 不成立
export const isPlaceholder = (name) =>
  !name || /^(主智能体|子智能体|standard|minimal|ptc|cordis|default)(\s|$|-)/.test(String(name));

/** 这几个 preset 是"哪套配置"，不是名字：拼上短 id 才分得清谁是谁。 */
export const GENERIC_PRESETS = new Set(['standard', 'minimal', 'ptc', 'default', 'cordis']);

// Fictional office names for unnamed agents. Keep their order stable across reloads.
const guestNames = [
  '林知夏', '陆予安', '沈星野', '宋清和',
  '葵', '陽菜', '蓮', '結衣',
  '서연', '지우', '민준', '수빈',
  'Ananya', 'Ishaan', 'Meera', 'Ravi',
  'Mai', 'Minh', 'Quỳnh', 'Tuấn',
  'Ayu', 'Dewi', 'Bima', 'Putri',
  'Layla', 'Omar', 'Salma', 'Youssef',
  'Elif', 'Deniz', 'Emre', 'İpek',
  'Adéọlá', 'Chidi', 'Ngozi', 'Tunde',
  'Akinyi', 'Wanjiku', 'Kamau', 'Otieno',
  'Naledi', 'Sipho', 'Lerato', 'Thabo',
  'Giulia', 'Luca', 'Chiara', 'Matteo',
  'Amélie', 'Luc', 'Inès', 'Rémi',
  'Greta', 'Jonas', 'Lena', 'Felix',
  'Astrid', 'Sigrid', 'Oskar', 'Linnea',
  'Zofia', 'Piotr', 'Maja', 'Tomasz',
  'Niamh', 'Cian', 'Aoife', 'Ronan',
  'Sofía', 'Diego', 'Ximena', 'Mateo',
  'João', 'Luísa', 'Caio', 'Beatriz',
  'Valentina', 'Julián', 'Camila', 'Tomás',
  'Aroha', 'Maia', 'Nikau', 'Hana',
  'Grace', 'Miles', 'Alice', 'Theo',
];
export function guestName(sessionId) {
  let hash = 2166136261;
  for (const ch of String(sessionId)) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619) >>> 0;
  return guestNames[hash % guestNames.length];
}

export function characterName(id, hostName) {
  return hostName && hostName !== 'office-dispatch' && !isPlaceholder(hostName) ? hostName : guestName(id);
}

/**
 * 认一个智能体。名字优先用"真实身份"，preset 只是兜底：
 *   1. `subagents.namesOf()` —— 子智能体的路径名（根是 lead），最像"这是谁"；
 *   2. `sessionTitle.get()` —— 会话标题，用户看得懂的那句话；
 *   3. 会话头的 agentPreset；
 *   4. 短 id。
 */
export function describe(ctx, agent) {
  const id = String(agent?.id ?? '');
  let session;
  try {
    session = ctx.get?.('sessions')?.get?.(id);
  } catch {
    session = undefined;
  }
  const header = session?.header ?? {};
  const isSub = header.origin === 'subagent' || Boolean(header.parentSession);
  const preset = typeof header.agentPreset === 'string' ? header.agentPreset : undefined;

  let name = '';
  try {
    const names = ctx.get?.('subagents')?.namesOf?.(agent && agent.id ? agent : { id });
    const self = names && typeof names.self === 'string' ? names.self : '';
    if (self && self !== 'lead' && self !== id) name = self;
  } catch {
    /* 不是子智能体树的成员，正常 */
  }
  let explicitName = name;
  let sessionTitle;
  if (!name) {
    try {
      // 有的 harness/预览夹具只给 { header }，没有 id：补一个带 id 的壳再问标题
      const titleArg = session && typeof session.id === 'string' ? session : { id, header };
      const snapshot = ctx.get?.('sessionTitle')?.get?.(titleArg);
      if (snapshot && typeof snapshot.title === 'string') name = sessionTitle = snapshot.title;
    } catch {
      /* 标题还没生成 */
    }
  }
  if (!name) {
    if (preset && !GENERIC_PRESETS.has(preset)) explicitName = preset;
    name = preset ? (GENERIC_PRESETS.has(preset) ? `${preset} ${shortId(id)}` : preset) : isSub ? `子智能体 ${shortId(id)}` : '主智能体';
  }

  return {
    id,
    name: String(name).slice(0, 16),
    sessionTitle,
    explicitName,
    preset,
    parent: header.parentSession ? String(header.parentSession) : undefined,
    cwd: typeof header.cwd === 'string' ? header.cwd : undefined,
    isSub,
  };
}

/** 标题要短：把绝对路径压成 `…`，否则工单标题全是 /Users/xxx/yyy。 */
const PATH_RE = /(?:[A-Za-z]:)?(?:\/[\w.\-\u4e00-\u9fa5]+){2,}/g;

/** 任务摘要当工单标题：压掉绝对路径，去掉"在 … 下，"这类指路开头。 */
export const shortTitle = (text) =>
  String(text ?? '')
    .replace(PATH_RE, '…')
    .replace(/^在\s*[^，,。：:]{0,20}[下里][，,]?\s*/, '')
    .replace(/\s+/g, ' ')
    .replace(/^[，,、:：\s]+/, '')
    .trim()
    .slice(0, 28);

/** 有的 provider 会在消息前加一层壳，去掉它才是派活的原话。 */
export const cleanPrompt = (text) =>
  String(text ?? '')
    .replace(/^Agent\s+[^:]*\s+sent a message:\s*/i, '')
    .replace(/^\s+/, '')
    .trim();
