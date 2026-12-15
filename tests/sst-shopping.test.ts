import { describe, expect, it } from 'vitest';
import { resolve } from '../src/lib/gear';
import { listText, makeList } from '../src/lib/shopping';
import { pickNow, sstUrl } from '../src/lib/sst';
import { realCatalog } from './helpers';

const cat = realCatalog();

describe('sst', () => {
  it('いまの時刻に一番近い値を取る', () => {
    const json = { hourly: { time: ['2026-12-15T10:00', '2026-12-15T11:00', '2026-12-15T12:00'], sea_surface_temperature: [14.1, null, 14.6] } };
    expect(pickNow(json, new Date('2026-12-15T11:40:00+09:00'))).toBe(14.6);
    expect(pickNow({}, new Date())).toBeNull();
  });
  it('Open-Meteo の海況APIを呼ぶ', () => {
    const u = sstUrl(cat.areas[0]);
    expect(u).toMatch(/^https:\/\/marine-api\.open-meteo\.com\/v1\/marine\?/);
    expect(u).toContain('hourly=sea_surface_temperature');
  });
});

describe('makeList（買い物リスト）', () => {
  const items = [resolve(cat, 'aji', 'sabiki', {}), resolve(cat, 'mebaru', 'uki', {})];
  it('1式にまとめて売り場の表記で並べる', () => {
    const L = makeList(items, null, { high: false, kids: true });
    const rod = L.find((x) => x.kind === 'ロッド')!;
    expect(rod.group).toBe('SET A（アジ・メバル）');
    expect(rod.text).toContain('4.5〜5m（14.8〜16.4ft）');
    expect(L.find((x) => x.kind === '道糸')!.text).toBe('ナイロン 2号 を100m以上');
    expect(L.some((x) => x.text === '子ども用ライフジャケット')).toBe(true);
    expect(L.some((x) => x.kind === 'リーダー' && x.text.startsWith('アジ'))).toBe(false);
  });
  it('手持ちで足りる物に印を付け、買う物だけの文字にできる', () => {
    const owned = { rodType: 'iso' as const, rodLen: 4.5, rodMax: 10, rodMaxUnit: '号' as const, reel: 2500, capType: 'ナイロン', capGo: 3, capM: 150, lineType: 'ナイロン', lineGo: 2 };
    const L = makeList(items, owned, { high: false, kids: false });
    expect(L.find((x) => x.kind === 'ロッド')!.owned).toBe(true);
    expect(L.find((x) => x.kind === 'リール')!.owned).toBe(true);
    expect(L.find((x) => x.kind === '道糸')!.owned).toBe(true);
    expect(listText(L, true)).not.toContain('ロッド');
    expect(listText(L, false)).toContain('（手持ちで足りる）');
  });
});
