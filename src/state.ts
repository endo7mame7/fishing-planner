import { EMPTY_OWNED, type OwnedGear } from './lib/judge';
import type { ListItem } from './lib/shopping';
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
}

const KEY = 'tsuri-planner-v1';

export const DEFAULT: State = {
  v: 1, fish: [], method: {}, footing: '', spotType: '', kids: false, fromSpot: '', spot: '',
  mapFish: '', ffilter: 'all', owned: { ...EMPTY_OWNED }, judged: false, list: [], onlyBuy: false,
};

export function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<State> | null;
    if (s && s.v === 1) return { ...DEFAULT, ...s, owned: { ...EMPTY_OWNED, ...s.owned } };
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
