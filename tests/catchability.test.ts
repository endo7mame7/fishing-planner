import { describe, expect, it } from 'vitest';
import { bestLv, catchInfo, spotCatch } from '../src/lib/catchability';
import { realCatalog } from './helpers';

const cat = realCatalog();
const spot = cat.spots.find((s) => s.id === 'shinmaiko')!;
const aji = cat.fish.find((f) => f.id === 'aji')!;
const kisu = cat.fish.find((f) => f.id === 'kisu')!;
const dec15 = new Date('2026-12-15T12:00:00+09:00');

describe('catchInfo（いま釣れるか）', () => {
  it('季節表が○で水温が帯の中なら狙える時期', () => {
    const c = catchInfo(cat, spot, aji, dec15, 14);
    expect(c.lv).toBe('can');
    expect(c.reasons).toEqual(['季節表：12月○', '水温：14.0℃ 帯の中']);
  });
  it('水温が帯より低ければ時期外れ', () => {
    expect(catchInfo(cat, spot, aji, dec15, 10).lv).toBe('off');
  });
  it('水温が取れないときは季節表だけで決める', () => {
    const c = catchInfo(cat, spot, aji, dec15, null);
    expect(c.lv).toBe('can');
    expect(c.reasons[1]).toBe('水温：取得できず');
  });
  it('季節表が×なら時期外れ', () => {
    expect(catchInfo(cat, spot, kisu, dec15, 14).lv).toBe('off');
  });
  it('直近2週間の釣果があれば釣れている。古いものは使わない', () => {
    const c2 = { ...cat, reports: [{ date: '2026-12-10', spot: 'shinmaiko', fish: 'kisu', sourceName: '自分のメモ', url: '' }] };
    const c = catchInfo(c2, spot, kisu, dec15, 14);
    expect(c.lv).toBe('hit');
    expect(c.reasons.at(-1)).toBe('釣果：12/10（自分のメモ）');
    const old = { ...cat, reports: [{ date: '2026-11-20', spot: 'shinmaiko', fish: 'kisu', sourceName: '', url: '' }] };
    expect(catchInfo(old, spot, kisu, dec15, 14).lv).toBe('off');
  });
  it('釣り場ごとに、釣れる順に並べる', () => {
    const list = spotCatch(cat, spot, dec15, 14);
    expect(list[0].lv).not.toBe('off');
    expect(list.at(-1)!.lv).toBe('off');
    expect(bestLv(list)).toBe('can');
  });
});
