import { describe, expect, it } from 'vitest';
import { buildSets, resolve, setBand, setLines, verdict } from '../src/lib/gear';
import { realCatalog } from './helpers';

const cat = realCatalog();

describe('resolve（規則を重ねて帯を出す）', () => {
  it('条件なしは base の帯', () => {
    const r = resolve(cat, 'aji', 'sabiki', {});
    expect(r.bands.rod.acc).toEqual([1.8, 5.3]);
    expect(r.bands.rod.rec).toEqual([3, 5]);
    expect(r.bands.rod.tentative).toBe(false);
    expect(r.bands.weight.tentative).toBe(true);
  });

  it('子どもと一緒なら竿の長さを3.6mまでに抑え、理由を残す', () => {
    const r = resolve(cat, 'aji', 'sabiki', { user: 'kids' });
    expect(r.bands.rod.rec).toEqual([3, 3.6]);
    expect(r.bands.rod.reasons).toContain('子どもが振れる長さに');
    expect(r.bands.rod.tentative).toBe(true);
  });

  it('足場が高いと長めにずらし、使える範囲の上限で止める', () => {
    const r = resolve(cat, 'aji', 'sabiki', { footing: 'high' });
    expect(r.bands.rod.rec).toEqual([3.5, 5.3]);
  });

  it('使える範囲の下限より下には抑えない（ウキ釣り＋子ども）', () => {
    const r = resolve(cat, 'mebaru', 'uki', { user: 'kids' });
    expect(r.bands.rod.rec).toEqual([3.6, 3.6]);
  });

  it('まだ決めていない条件を「決めると狭まる」として出す', () => {
    const r = resolve(cat, 'aji', 'sabiki', {});
    expect(r.bands.rod.hints).toEqual(['足場の高さ', '子どもと一緒か']);
    const r2 = resolve(cat, 'aji', 'sabiki', { footing: 'low', user: 'kids' });
    expect(r2.bands.rod.hints).toEqual([]);
  });

  it('釣り方の指定がなければ最初の釣り方', () => {
    expect(resolve(cat, 'aji', undefined, {}).method.id).toBe('sabiki');
    expect(resolve(cat, 'aji', 'nope', {}).method.id).toBe('sabiki');
  });
});

describe('buildSets（複数の魚の兼用判定）', () => {
  it('アジ（サビキ）とメバル（ウキ）は磯竿の1式で兼用できる', () => {
    const sets = buildSets([resolve(cat, 'aji', 'sabiki', {}), resolve(cat, 'mebaru', 'uki', {})]);
    expect(sets).toHaveLength(1);
    expect(sets[0].label).toBe('SET A');
    expect(sets[0].rec.rod).toEqual([4.5, 5]);
    expect(sets[0].rec.reel).toEqual([2500, 2500]);
    expect(verdict(sets)).toBe('one');
    expect(setLines(sets[0])).toEqual([{ type: 'ナイロン', go: [2, 2], m: 100 }]);
  });

  it('竿の系統が違えば別の式に分ける', () => {
    const sets = buildSets([resolve(cat, 'aji', 'sabiki', {}), resolve(cat, 'kasago', 'doutsuki', {})]);
    expect(sets.map((s) => s.label)).toEqual(['SET A', 'SET B']);
    expect(verdict(sets)).toBe('split');
  });

  it('使える範囲だけ重なるときは、使える範囲の重なりを買う帯にする', () => {
    // 子どもと一緒だとサビキは3〜3.6m、ウキは3.6m。重なるのは3.6mちょうど。
    const kids = { user: 'kids' as const };
    const s = buildSets([resolve(cat, 'aji', 'sabiki', kids), resolve(cat, 'mebaru', 'uki', kids)]);
    expect(s).toHaveLength(1);
    expect(setBand(s[0], 'rod')).toEqual({ v: [3.6, 3.6], rec: true });
    // リールは 2500〜3000 と 2500 で重なる
    expect(setBand(s[0], 'reel').v).toEqual([2500, 2500]);
  });

  it('オモリの重さは魚ごとの帯の和（竿が投げるべき幅）', () => {
    const sets = buildSets([resolve(cat, 'kasago', 'doutsuki', {}), resolve(cat, 'haze', 'choinage', {})]);
    expect(sets).toHaveLength(1);
    expect(sets[0].rec.weight).toEqual([11.25, 30]);
  });
});

describe('メバルの釣り方', () => {
  it('最初に選ばれるのは胴突きで、竿はカサゴと同じ長さ。カサゴと1式で済む', () => {
    const m = resolve(cat, 'mebaru', undefined, {}), k = resolve(cat, 'kasago', undefined, {});
    expect(m.method.id).toBe('doutsuki_mebaru');
    expect(m.bands.rod.rec).toEqual(k.bands.rod.rec);
    expect(m.bands.rod.rec[1]).toBeLessThan(3);
    expect(buildSets([m, k])).toHaveLength(1);
  });
});
