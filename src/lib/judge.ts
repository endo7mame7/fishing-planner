import type { Resolved } from './gear';
import { GROUP_NAME, type Group } from './types';
import { f1, goToG, gToGo, inRange, rng, weightText } from './units';

/** 手持ちの竿とリール。分からない項目は null か空。 */
export interface OwnedGear {
  rodType: Group | '';
  rodLen: number | null;
  rodMax: number | null;
  rodMaxUnit: '号' | 'g';
  reel: number | null;
  /** リールの糸巻き量（スプールの印字。例 ナイロン3号-150m） */
  capType: string;
  capGo: number | null;
  capM: number | null;
  /** いま巻いてある糸 */
  lineType: string;
  lineGo: number | null;
}

export const EMPTY_OWNED: OwnedGear = {
  rodType: '', rodLen: null, rodMax: null, rodMaxUnit: '号', reel: null,
  capType: 'ナイロン', capGo: null, capM: null, lineType: '', lineGo: null,
};

/** 0=そのまま, 1=使える, 2=合わない, -1=不明 */
export type JLv = 0 | 1 | 2 | -1;
export const JNAME: Record<JLv, string> = { 0: 'そのまま', 1: '使える', 2: '合わない', [-1]: '不明' } as Record<JLv, string>;
export const JMARK: Record<JLv, string> = { 0: '◎', 1: '△', 2: '×', [-1]: '？' } as Record<JLv, string>;

export type JKey = 'rodType' | 'rodLen' | 'rodMax' | 'reel' | 'line';
export interface JRow {
  key: JKey;
  label: string;
  lv: JLv;
  msg: string;
}
export interface Judgement {
  /** 分かっている項目のうち一番悪いもの。全部不明なら -1 */
  lv: JLv;
  rows: JRow[];
  unknown: string[];
  /** 竿をそのまま使えるか（種類・長さ・錘負荷に「合わない」がない） */
  rodOk: boolean;
  reelOk: boolean;
  lineOk: boolean;
}

const known = (v: number | null): v is number => v !== null && Number.isFinite(v) && v > 0;

export function judge(r: Resolved, o: OwnedGear): Judgement {
  const m = r.method, b = r.bands, rows: JRow[] = [];

  // 竿の種類
  if (!o.rodType) rows.push({ key: 'rodType', label: '竿の種類', lv: -1, msg: '竿の種類を入れると判定できます' });
  else {
    const lv: JLv = o.rodType === m.group ? 0 : m.altGroups.includes(o.rodType) ? 1 : 2;
    rows.push({
      key: 'rodType', label: '竿の種類', lv,
      msg: lv === 0 ? 'この釣りに合う種類です'
        : lv === 1 ? `${GROUP_NAME[o.rodType]}でも使えます（おすすめは${GROUP_NAME[m.group]}）`
        : `${GROUP_NAME[m.group]}が向いています（手持ちは${GROUP_NAME[o.rodType]}）`,
    });
  }

  // 長さ
  if (!known(o.rodLen)) rows.push({ key: 'rodLen', label: '長さ', lv: -1, msg: '竿の長さを入れると判定できます' });
  else {
    const L = o.rodLen;
    const lv: JLv = inRange(L, b.rod.rec) ? 0 : inRange(L, b.rod.acc) ? 1 : 2;
    rows.push({
      key: 'rodLen', label: '長さ', lv,
      msg: lv === 0 ? `${f1(L)}mはちょうどいい長さ`
        : lv === 1 ? `${f1(L)}mでも使えます。おすすめは${rng(b.rod.rec[0], b.rod.rec[1], 'm')}`
        : `${f1(L)}mでは${L < b.rod.acc[0] ? '短すぎます' : '長すぎます'}（使える範囲は${rng(b.rod.acc[0], b.rod.acc[1], 'm')}）`,
    });
  }

  // 錘負荷・ルアー重量の上限
  if (!known(o.rodMax)) rows.push({ key: 'rodMax', label: '錘負荷', lv: -1, msg: '錘負荷かルアー重量の上限を入れると判定できます' });
  else {
    const wg = o.rodMaxUnit === '号' ? goToG(o.rodMax) : o.rodMax;
    const need = (g: number) => (m.weightUnit === '号' ? `${Math.round(gToGo(g))}号` : `${f1(g)}g`);
    const lv: JLv = wg >= b.weight.rec[1] - 1e-9 ? 0 : wg >= b.weight.acc[0] - 1e-9 ? 1 : 2;
    rows.push({
      key: 'rodMax', label: '錘負荷', lv,
      msg: lv === 0 ? `${m.weightLabel}（${weightText(b.weight.rec, m.weightUnit)}）を投げられます`
        : lv === 1 ? `上限が${need(wg)}なので、${need(wg)}までの軽めの${m.weightLabel}で使います`
        : `上限${need(wg)}では${m.weightLabel}が重すぎます`,
    });
  }

  // リールの番手
  if (!known(o.reel)) rows.push({ key: 'reel', label: 'リール番手', lv: -1, msg: 'リールの番手を入れると判定できます' });
  else {
    const rs = o.reel;
    const lv: JLv = inRange(rs, b.reel.rec) ? 0 : inRange(rs, b.reel.acc) ? 1 : 2;
    rows.push({
      key: 'reel', label: 'リール番手', lv,
      msg: lv === 0 ? `${rs}番はちょうどいい大きさ`
        : lv === 1 ? `${rs}番でも使えます。おすすめは${rng(b.reel.rec[0], b.reel.rec[1], '番')}`
        : `${rs}番では${rs < b.reel.acc[0] ? '小さすぎます' : '大きすぎます'}`,
    });
  }

  // 道糸：いまの糸が合えばそのまま。合わなければ糸巻き量から巻き替えで足りるかを出す。
  const needGo = b.line.rec[1];
  const curOk = o.lineType === m.lineType && known(o.lineGo) && inRange(o.lineGo, b.line.acc);
  const cap = known(o.capGo) && known(o.capM) ? lineCapacity(o.capGo, o.capM, needGo) : null;
  if (curOk && (cap === null || cap >= m.lineM)) {
    rows.push({ key: 'line', label: '道糸', lv: 0, msg: 'いまの糸のまま使えます' });
  } else if (cap === null) {
    rows.push({
      key: 'line', label: '道糸', lv: -1,
      msg: `${m.lineType} ${f1(needGo)}号を${m.lineM}m。糸巻き量を入れると巻けるか判定できます`,
    });
  } else {
    const c10 = Math.round(cap / 10) * 10;
    rows.push(cap >= m.lineM
      ? { key: 'line', label: '道糸', lv: 1, msg: `${m.lineType} ${f1(needGo)}号に巻き替え。約${c10}m巻けます（必要${m.lineM}m）` }
      : { key: 'line', label: '道糸', lv: 2, msg: `${m.lineType} ${f1(needGo)}号は約${c10}mしか巻けません（必要${m.lineM}m）` });
  }

  const knownRows = rows.filter((x) => x.lv >= 0);
  const lv = (knownRows.length ? Math.max(...knownRows.map((x) => x.lv)) : -1) as JLv;
  const bad = (k: JKey) => rows.find((x) => x.key === k)?.lv;
  const notBad = (...ks: JKey[]) => ks.every((k) => { const v = bad(k); return v === 0 || v === 1; });
  return {
    lv,
    rows,
    unknown: rows.filter((x) => x.lv === -1).map((x) => x.label),
    rodOk: notBad('rodType', 'rodLen', 'rodMax'),
    reelOk: notBad('reel'),
    lineOk: bad('line') === 0,
  };
}

/**
 * 糸巻き量の換算。号は糸の断面積にほぼ比例するので「号×長さ」がほぼ一定とみなす。
 * 例：ナイロン3号-150m のスプールなら 2号は 225m。種類が違う糸では少しずれる目安。
 */
export function lineCapacity(capGo: number, capM: number, go: number): number {
  return (capGo * capM) / go;
}
