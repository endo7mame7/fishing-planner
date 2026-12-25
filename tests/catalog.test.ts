import { describe, expect, it } from 'vitest';
import { buildCatalog } from '../src/lib/catalog';
import { realFiles } from './helpers';

describe('buildCatalog', () => {
  it('リポジトリのCSVにまちがいがない', () => {
    const { errors, catalog } = buildCatalog(realFiles());
    expect(errors).toEqual([]);
    expect(catalog.fish.map((f) => f.id)).toContain('aji');
    expect(catalog.fish.find((f) => f.id === 'aji')!.methods).toEqual(['sabiki', 'ajing']);
  });

  it('魚は12種。足した6種にも釣り方・ギア規則・全エリアの季節表がある', () => {
    const { catalog } = buildCatalog(realFiles());
    expect(catalog.fish).toHaveLength(12);
    for (const id of ['saba', 'iwashi', 'aori', 'kurodai', 'tachiuo', 'karei']) {
      const f = catalog.fish.find((x) => x.id === id)!;
      expect(f.methods.length).toBeGreaterThan(0);
      expect(catalog.season.filter((r) => r.fish === id)).toHaveLength(catalog.areas.length);
      for (const m of f.methods) expect(catalog.rules.filter((r) => r.method === m && r.op === 'base')).toHaveLength(4);
    }
  });

  it('釣り場は32か所。位置が分からない釣り場は null、位置があれば確度が入る', () => {
    const { catalog } = buildCatalog(realFiles());
    expect(catalog.spots).toHaveLength(32);
    const shiratani = catalog.spots.find((s) => s.id === 'shiratani')!;
    expect([shiratani.lat, shiratani.lon, shiratani.coord, shiratani.access]).toEqual([null, null, '', 'closed']);
    expect(catalog.spots.filter((s) => s.lat !== null).every((s) => s.coord === 'verified' || s.coord === 'approx')).toBe(true);
    expect(catalog.spots.find((s) => s.id === 'shinmaiko')!.access).toBe('ok');
  });

  it('号のオモリを g に直す', () => {
    const { catalog } = buildCatalog(realFiles());
    const r = catalog.rules.find((x) => x.method === 'sabiki' && x.item === 'weight' && x.op === 'base')!;
    expect(r.rec).toEqual([22.5, 30]);
  });

  it('参照や形のまちがいを見つける', () => {
    const f = realFiles();
    f.methods = f.methods.replace('sabiki,aji,', 'sabiki,tai,');
    f.gear_rules += 'sabiki,rod,footing=very_high,shift,m,,,0.5,0.5,tentative,x,\n';
    f.gear_rules += 'sabiki,reel,,base,番,3000,4000,2500,3000,source,はみ出し,shSabiki\n';
    f.spots += 'tokyo,東京,nagoya,35.68,139.76,approx,breakwater,,,,,,,,unverified,,,,\n';
    f.spots += 'halfpos,位置が半分,nagoya,35.0,,approx,breakwater,,,,,,,,unverified,,,,\n';
    f.spots += 'nocoord,確度なし,nagoya,35.0,136.85,,breakwater,,,,,,,,unverified,,,,\n';
    f.spots += 'badaccess,可否まちがい,nagoya,,,,breakwater,,,,,,,,maybe,,,,\n';
    f.reports += '2026/12/01,shinmaiko,aji,,\n';
    const { errors } = buildCatalog(f);
    const all = errors.join('\n');
    expect(all).toContain('魚 tai が fish.csv にありません');
    expect(all).toContain('when の footing=very_high が不正です');
    expect(all).toContain('おすすめの範囲が使える範囲からはみ出しています');
    expect(all).toContain('sabiki の reel の base 規則が 2 件です');
    expect(all).toContain('位置が愛知県の海の範囲から外れています');
    expect(all).toContain('lat と lon は両方入れるか両方空にします');
    expect(all).toContain('位置を入れたら coord（verified か approx）も入れます');
    expect(all).toContain('access は unverified か ok か closed にします');
    expect(all).toContain('date は YYYY-MM-DD にします');
  });
});
