import type { CarryRule, GoRule } from './plan';

/** 竿の系統。兼用判定はこの系統が同じものどうしで行う。 */
export type Group = 'iso' | 'nage' | 'light' | 'lure';
export const GROUP_NAME: Record<Group, string> = {
  iso: '磯竿・万能竿',
  nage: '投げ竿',
  light: 'ライトゲームロッド',
  lure: 'ルアーロッド',
};

/** 帯で出す項目。weight は内部では g、line は号。 */
export type Item = 'rod' | 'reel' | 'weight' | 'line';
export const ITEMS: Item[] = ['rod', 'reel', 'weight', 'line'];

export type SpotType = 'breakwater' | 'facility' | 'surf' | 'rocky';
export const SPOT_TYPE_NAME: Record<SpotType, string> = {
  breakwater: '堤防',
  facility: '海釣り施設',
  surf: 'サーフ',
  rocky: '磯',
};

export type Range = [number, number];

export interface Source {
  id: string;
  name: string;
  url: string;
}

export interface Fish {
  id: string;
  name: string;
  en: string;
  tempLo: number;
  tempHi: number;
  shape: number;
  verified: boolean;
  note: string;
  methods: string[];
}

export interface Method {
  id: string;
  fish: string;
  name: string;
  group: Group;
  altGroups: Group[];
  beginner: boolean;
  rodType: string;
  weightUnit: '号' | 'g';
  weightLabel: string;
  lineType: string;
  lineM: number;
  leader: string;
  leaderNeeded: boolean;
  rig: string;
  extras: string[];
  sources: string[];
  memo: string;
  unverified: string[];
}

export type RuleOp = 'base' | 'shift' | 'cap';

export interface GearRule {
  method: string;
  item: Item;
  /** 条件。空なら常に当てはまる。例 { footing: 'high' } */
  when: Record<string, string>;
  op: RuleOp;
  acc?: Range;
  rec?: Range;
  /** shift のときの [下の増減, 上の増減] */
  shift?: Range;
  /** cap のときの上限 */
  cap?: number;
  recStatus: 'source' | 'tentative';
  reason: string;
  sources: string[];
}

export interface Area {
  id: string;
  name: string;
  sub: string;
  sstLat: number;
  sstLon: number;
  /** 潮位表（気象庁）の地点記号 */
  tideStation: string;
}

export interface TideStation {
  code: string;
  name: string;
  lat: number;
  lon: number;
}

export interface Spot {
  id: string;
  name: string;
  area: string;
  /** 位置が分からない釣り場は null（地図にピンを置かない） */
  lat: number | null;
  lon: number | null;
  /** 位置の確度。verified=公開情報で確認、approx=概略（未確認）、''=位置不明 */
  coord: 'verified' | 'approx' | '';
  type: SpotType;
  footing: 'low' | 'high' | '';
  fence: string;
  toilet: string;
  parking: string;
  kids: string;
  hours: string;
  rules: string;
  catchUrl: string;
  checkedAt: string;
  source: string;
  /** 釣りの可否。unverified=未確認、ok=釣りができる、closed=立入禁止・釣り禁止 */
  access: 'unverified' | 'ok' | 'closed';
  note: string;
}

export interface SeasonRow {
  area: string;
  fish: string;
  /** 1月〜12月の釣れる度合い。0=×, 1=△, 2=○, 3=◎ */
  months: number[];
  note: string;
}

export interface Report {
  date: string;
  spot: string;
  fish: string;
  sourceName: string;
  url: string;
}

export interface Catalog {
  builtAt: string;
  sources: Source[];
  fish: Fish[];
  methods: Method[];
  rules: GearRule[];
  areas: Area[];
  spots: Spot[];
  season: SeasonRow[];
  reports: Report[];
  tideStations: TideStation[];
  goRules: GoRule[];
  carry: CarryRule[];
}

/** 釣り場や使う人の条件。ギア規則の when と突き合わせる。 */
export interface Conditions {
  footing?: 'low' | 'high';
  spot_type?: SpotType;
  user?: 'kids';
}
