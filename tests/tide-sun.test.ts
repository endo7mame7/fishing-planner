import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sunTimes } from '../src/lib/sun';
import { hhmm, parseTideTxt, tideAt } from '../src/lib/tide';

// 気象庁の形式どおりの1行（毎時24個・年月日・地点・満潮4つ・干潮4つ）
const line = (hours: number[], date: string, code: string, hi: [string, number][], lo: [string, number][]) => {
  const ev = (xs: [string, number][]) =>
    Array.from({ length: 4 }, (_, i) => (xs[i] ? xs[i][0].padStart(4) + String(xs[i][1]).padStart(3) : '9999999')).join('');
  const [y, m, d] = date.split('-').map(Number);
  return hours.map((v) => String(v).padStart(3)).join('') + [y % 100, m, d].map((v) => String(v).padStart(2)).join('') + code + ev(hi) + ev(lo);
};

describe('潮位表', () => {
  it('毎時潮位・満干潮・マイナスの潮位・予測なし(9999)を読む', () => {
    const h = Array.from({ length: 24 }, (_, i) => (i === 23 ? -12 : 100 + i));
    const txt = line(h, '2026-12-17', 'NG', [[' 439', 204], ['1539', 202]], [['1010', 71], ['2338', -3]]) + '\n';
    const t = parseTideTxt(txt, 'NG');
    const d = t['2026-12-17'];
    expect(d.h[23]).toBe(-12);
    expect(d.hi).toEqual([[279, 204], [939, 202]]);
    expect(d.lo).toEqual([[610, 71], [1418, -3]]);
    expect(tideAt(d, 90)).toBeCloseTo(101.5);
    expect(hhmm(279)).toBe('4:39');
  });

  it('地点記号が違えば止まる', () => {
    const txt = line(Array(24).fill(0), '2026-01-01', 'ZD', [], []);
    expect(() => parseTideTxt(txt, 'NG')).toThrow(/地点記号/);
  });

  it('同梱の名古屋の潮位表が1年分読める', () => {
    const t = parseTideTxt(readFileSync(join(__dirname, '..', 'data', 'tide', 'NG-2026.txt'), 'utf-8'), 'NG');
    expect(Object.keys(t)).toHaveLength(365);
    expect(t['2026-01-01'].hi[0]).toEqual([279, 204]);
    expect(t['2026-01-01'].h[23]).toBe(-2);
  });
});

describe('日の出・日の入り', () => {
  it('名古屋の12月中旬は 6:5x ごろ／16:4x ごろ', () => {
    const s = sunTimes('2026-12-17', 35.18, 136.91);
    // 国立天文台の暦では名古屋 12/17 は日の出 6:55・日の入り 16:41 ごろ
    expect(Math.abs(s.rise - (6 * 60 + 55))).toBeLessThanOrEqual(5);
    expect(Math.abs(s.set - (16 * 60 + 41))).toBeLessThanOrEqual(5);
  });
  it('夏至のころは日が長い', () => {
    const s = sunTimes('2026-06-21', 35.18, 136.91);
    expect(s.set - s.rise).toBeGreaterThan(14 * 60);
  });
});
