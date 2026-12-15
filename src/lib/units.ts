import type { Range } from './types';

/** オモリ1号 = 3.75g */
export const GO_G = 3.75;
export const goToG = (go: number) => go * GO_G;
export const gToGo = (g: number) => g / GO_G;
export const mToFt = (m: number) => Math.round((m / 0.3048) * 10) / 10;

/** 小数第2位までで丸めて、余計な0を落とす */
export const f1 = (v: number) => String(Math.round(v * 100) / 100);

export const EPS = 1e-9;

/** 範囲を「a〜b単位」で。両端が同じなら1つだけ。 */
export function rng(a: number, b: number, u = ''): string {
  return (Math.abs(a - b) < EPS ? f1(a) : `${f1(a)}〜${f1(b)}`) + u;
}

export function rangeText(r: Range, u = ''): string {
  return rng(r[0], r[1], u);
}

/** 重さ（g）を、釣り方の単位（号かg）で表す */
export function weightText(r: Range, unit: '号' | 'g'): string {
  if (unit === '号') return rng(Math.round(gToGo(r[0])), Math.round(gToGo(r[1])), '号');
  return rng(r[0], r[1], 'g');
}

export function rodText(r: Range): string {
  return `${rng(r[0], r[1], 'm')}（${rng(mToFt(r[0]), mToFt(r[1]), 'ft')}）`;
}

export const inRange = (v: number, r: Range) => v >= r[0] - EPS && v <= r[1] + EPS;
export const isEmpty = (r: Range) => r[0] > r[1] + EPS;
export const intersect = (a: Range, b: Range): Range => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
export const union = (a: Range, b: Range): Range => [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
