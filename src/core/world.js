/**
 * 办公室世界状态（OfficeWorld）
 *
 * 这一层完全不认识 DSH、不认识 LLM，只认识数字和字符串。
 * 好处：可以单测。
 * @author willzh
 */

import { PERSONAS, BOSS, STATIONS } from './personas.js';

/** 回合钟：把"当日第几回合"转成 09:00 起的墙上时间（每回合 30 分钟）。 */
export const turnClock = (turnOfDay) => {
  const minutes = 9 * 60 + (turnOfDay - 1) * 30;
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}`;
};

export function createWorld({ seed = 20261129, money = 1500, reputation = 50 } = {}) {
  const employees = {};
  for (const p of Object.values(PERSONAS)) {
    employees[p.id] = {
      ...p,
      level: 1,
      exp: 0,
      slack: 0, // 摸鱼值 0~100
      attentionUsed: 0, // 当前注意占用的工单数
      attentionMax: p.role === 'secretary' ? 3 : 2,
      status: 'idle', // idle | working | blocked | slack | off
      bonds: {}, // 好感：id -> 数值
      grudges: {}, // 恩怨：id -> 次数
      history: [], // 本员工记忆（长期恩怨来源）
    };
  }

  const stations = STATIONS.map((s) => ({ ...s }));

  const world = {
    meta: { day: 1, turn: 1, month: 1, money, reputation },
    boss: { ...BOSS },
    stations,
    employees,
    tickets: {},
    ticketSeq: 0,
    events: [], // 全局事件流（UI / 绩效 / 存档都从这里读）
    flags: { coffeeLow: false, printerJam: false, blackout: 0 },
  };
  return world;
}

/** 追加一条办公室事件。所有模块只写这里，不直接改别人的字段。 */
export function emit(world, event) {
  const entry = {
    id: world.events.length + 1,
    day: world.meta.day,
    turn: world.meta.turn,
    clock: turnClock(world.meta.turn),
    ...event,
  };
  world.events.push(entry);
  return entry;
}

/** 新建一张纸质工单。 */
export function createTicket(world, { title, spec = '', priority = 'normal', estTurns = 2, by = 'boss' }) {
  const id = `T${String(++world.ticketSeq).padStart(3, '0')}`;
  const ticket = {
    id,
    title,
    spec,
    priority,
    estTurns,
    owner: null,
    status: 'inbox', // inbox | queued | working | blocked | review | done | bounced | dumped
    progress: 0,
    notes: [],
    history: [{ day: world.meta.day, turn: world.meta.turn, from: by, action: 'create', note: title }],
  };
  world.tickets[id] = ticket;
  return ticket;
}
