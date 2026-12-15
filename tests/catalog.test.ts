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
    f.spots += 'tokyo,東京（見本）,nagoya,35.68,139.76,breakwater,,,,,,,,,,,1,\n';
    f.reports += '2026/12/01,shinmaiko,aji,,\n';
    const { errors } = buildCatalog(f);
    const all = errors.join('\n');
    expect(all).toContain('魚 tai が fish.csv にありません');
    expect(all).toContain('when の footing=very_high が不正です');
    expect(all).toContain('おすすめの範囲が使える範囲からはみ出しています');
    expect(all).toContain('sabiki の reel の base 規則が 2 件です');
    expect(all).toContain('位置が愛知県の海の範囲から外れています');
    expect(all).toContain('date は YYYY-MM-DD にします');
  });
});
