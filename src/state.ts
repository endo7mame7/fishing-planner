import { EMPTY_OWNED, type OwnedGear } from './lib/judge';
import type { ListItem } from './lib/shopping';
import type { StartMode } from './lib/plan';
import type { Conditions, SpotType } from './lib/types';

/** 端末に保存する状態。手持ちのギアや買い物リストは端末から出ない。 */
export interface State {
  v: 1;
  fish: string[];
  method: Record<string, string>;
  footing: '' | 'low' | 'high';
  spotType: '' | SpotType;
  kids: boolean;
  /** 釣り場から入ったとき、その釣り場の id（条件を自動で埋める） */
  fromSpot: string;
  /** 地図で選んでいる釣り場 */
  spot: string;
  /** 地図の魚の絞り込み（空なら全部） */
  mapFish: string;
  ffilter: 'all' | 'now';
  owned: OwnedGear;
  judged: boolean;
  list: ListItem[];
  onlyBuy: boolean;
  trip: TripState;
  /** 持ち物でチェックを付けた物 */
  carryDone: string[];
}

/** 当日の段取りの入力。date は 'YYYY-MM-DD'（空なら今日） */
export interface TripState {
  spot: string;
  date: string;
  start: StartMode;
  custom: string;
  hours: number;
  travel: number;
  prep: number;
  setup: number;
  pack: number;
}

export const DEFAULT_TRIP: TripState = {
  spot: '', date: '', start: 'dawn', custom: '06:00', hours: 3, travel: 60, prep: 45, setup: 30, pack: 20,
};

const KEY = 'tsuri-planner-v1';

export const DEFAULT: State = {
  v: 1, fish: [], method: {}, footing: '', spotType: '', kids: false, fromSpot: '', spot: '',
  mapFish: '', ffilter: 'all', owned: { ...EMPTY_OWNED }, judged: false, list: [], onlyBuy: false,
  trip: { ...DEFAULT_TRIP }, carryDone: [],
};

export function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<State> | null;
    if (s && s.v === 1) return { ...DEFAULT, ...s, owned: { ...EMPTY_OWNED, ...s.owned }, trip: { ...DEFAULT_TRIP, ...s.trip } };
  } catch { /* 壊れていたら初めから */ }
  return structuredClone(DEFAULT);
}

export function save(s: State): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できなくても続ける */ }
}

export function conditions(s: State): Conditions {
  const c: Conditions = {};
  if (s.footing) c.footing = s.footing;
  if (s.spotType) c.spot_type = s.spotType;
  if (s.kids) c.user = 'kids';
  return c;
}
