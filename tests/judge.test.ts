import { describe, expect, it } from 'vitest';
import { resolve } from '../src/lib/gear';
import { EMPTY_OWNED, judge, lineCapacity, type OwnedGear } from '../src/lib/judge';
import { realCatalog } from './helpers';

const cat = realCatalog();
const sabiki = resolve(cat, 'aji', 'sabiki', {});

describe('judge（手持ちで足りるか）', () => {
  // 設計書の見本：万能竿3.0m・オモリ負荷10号、2500番（ナイロン3号-150m）、いまはPE0.6号
  const mine: OwnedGear = {
    rodType: 'iso', rodLen: 3.0, rodMax: 10, rodMaxUnit: '号', reel: 2500,
    capType: 'ナイロン', capGo: 3, capM: 150, lineType: 'PE', lineGo: 0.6,
  };

  it('竿とリールはそのまま、道糸は巻き替え', () => {
    const j = judge(sabiki, mine);
    const lv = Object.fromEntries(j.rows.map((r) => [r.key, r.lv]));
    expect(lv).toEqual({ rodType: 0, rodLen: 0, rodMax: 0, reel: 0, line: 1 });
    expect(j.lv).toBe(1);
    expect(j.rodOk && j.reelOk).toBe(true);
    expect(j.lineOk).toBe(false);
    expect(j.rows.find((r) => r.key === 'line')!.msg).toContain('約150m巻けます');
  });

  it('いまの糸が合っていればそのまま', () => {
    const j = judge(sabiki, { ...mine, lineType: 'ナイロン', lineGo: 3 });
    expect(j.rows.find((r) => r.key === 'line')!.lv).toBe(0);
    expect(j.lv).toBe(0);
  });

  it('範囲外は合わない', () => {
    const j = judge(sabiki, { ...mine, rodLen: 1.5, reel: 5000 });
    expect(j.rows.find((r) => r.key === 'rodLen')!.lv).toBe(2);
    expect(j.rows.find((r) => r.key === 'reel')!.lv).toBe(2);
    expect(j.rodOk).toBe(false);
  });

  it('系統違いは alt_groups にあれば使える', () => {
    expect(judge(sabiki, { ...mine, rodType: 'lure' }).rows[0].lv).toBe(1);
    expect(judge(sabiki, { ...mine, rodType: 'nage' }).rows[0].lv).toBe(2);
  });

  it('分からない項目は不明として扱い、全体の判定には入れない', () => {
    const j = judge(sabiki, { ...EMPTY_OWNED, reel: 2500 });
    expect(j.unknown).toEqual(['竿の種類', '長さ', '錘負荷', '道糸']);
    expect(j.lv).toBe(0);
    expect(j.rodOk).toBe(false);
    expect(judge(sabiki, EMPTY_OWNED).lv).toBe(-1);
  });

  it('糸巻き量が足りなければ合わない', () => {
    const j = judge(resolve(cat, 'kisu', 'nage', {}), { ...mine, capType: 'PE', capGo: 0.8, capM: 150 });
    expect(j.rows.find((r) => r.key === 'line')!.lv).toBe(2);
  });
});

describe('lineCapacity', () => {
  it('号×長さが一定として換算する', () => {
    expect(lineCapacity(3, 150, 2)).toBe(225);
    expect(lineCapacity(3, 100, 2.5)).toBe(120);
  });
});
