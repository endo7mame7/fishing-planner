import { EPS, intersect, isEmpty, union } from './units';
import type { Catalog, Conditions, Fish, GearRule, Group, Item, Method, Range } from './types';

/** 1つの項目の帯。acc＝これでも使える範囲、rec＝おすすめの範囲。 */
export interface Band {
  acc: Range;
  rec: Range;
  /** 帯を決めた・動かした理由（効いた規則の順） */
  reasons: string[];
  /** おすすめ側が出典の数字か、仮の値を含むか */
  tentative: boolean;
  sources: string[];
  /** まだ決めていない条件のうち、決めるとこの帯が動くもの */
  hints: string[];
}

export interface Resolved {
  fish: Fish;
  method: Method;
  bands: Record<Item, Band>;
}

const HINT_LABEL: Record<string, string> = {
  footing: '足場の高さ',
  spot_type: '釣り場の型',
  user: '子どもと一緒か',
};

export function matches(when: Record<string, string>, c: Conditions): boolean {
  return Object.entries(when).every(([k, v]) => (c as Record<string, string | undefined>)[k] === v);
}

/** 規則を順に重ねて1項目の帯を出す。同じ条件なら毎回同じ帯になる。 */
export function applyRules(rules: GearRule[], c: Conditions): Band {
  const base = rules.find((r) => r.op === 'base');
  if (!base || !base.acc || !base.rec) throw new Error('base 規則がありません');
  const b: Band = {
    acc: [...base.acc],
    rec: [...base.rec],
    reasons: [base.reason],
    tentative: base.recStatus !== 'source',
    sources: [...base.sources],
    hints: [],
  };
  for (const r of rules) {
    if (r.op === 'base') continue;
    if (!matches(r.when, c)) {
      // 条件のキーがまだ決まっていないなら「これを決めると動く」として出す
      for (const k of Object.keys(r.when)) {
        if ((c as Record<string, unknown>)[k] === undefined && !b.hints.includes(HINT_LABEL[k] ?? k)) {
          b.hints.push(HINT_LABEL[k] ?? k);
        }
      }
      continue;
    }
    const before: Range = [...b.rec];
    if (r.op === 'shift' && r.shift) {
      b.rec = [Math.min(b.acc[1], b.rec[0] + r.shift[0]), Math.min(b.acc[1], b.rec[1] + r.shift[1])];
      b.rec[0] = Math.max(b.acc[0], b.rec[0]);
    } else if (r.op === 'cap' && r.cap !== undefined) {
      const hi = Math.max(b.acc[0], Math.min(b.rec[1], r.cap));
      b.rec = [Math.min(b.rec[0], hi), hi];
    }
    if (Math.abs(before[0] - b.rec[0]) > EPS || Math.abs(before[1] - b.rec[1]) > EPS) {
      b.reasons.push(r.reason);
      if (r.recStatus !== 'source') b.tentative = true;
      r.sources.forEach((s) => !b.sources.includes(s) && b.sources.push(s));
    }
  }
  return b;
}

export function methodsOf(cat: Catalog, fishId: string): Method[] {
  return cat.methods.filter((m) => m.fish === fishId);
}

export function resolve(cat: Catalog, fishId: string, methodId: string | undefined, c: Conditions): Resolved {
  const fish = cat.fish.find((f) => f.id === fishId);
  if (!fish) throw new Error(`魚 ${fishId} がありません`);
  const ms = methodsOf(cat, fishId);
  const method = ms.find((m) => m.id === methodId) ?? ms[0];
  const bands = {} as Record<Item, Band>;
  for (const it of ['rod', 'reel', 'weight', 'line'] as Item[]) {
    bands[it] = applyRules(cat.rules.filter((r) => r.method === method.id && r.item === it), c);
  }
  return { fish, method, bands };
}

/** 1式（1本の竿と1台のリール）にまとめた魚の組。 */
export interface GearSet {
  label: string;
  group: Group;
  items: Resolved[];
  acc: { rod: Range; reel: Range; weight: Range };
  rec: { rod: Range; reel: Range; weight: Range };
  /** おすすめどうしも重なっているか */
  recOk: boolean;
  lineTypes: string[];
}

/**
 * 選んだ魚を、竿の系統が同じで、竿の長さとリールの番手の「使える範囲」が
 * 重なるものどうしでまとめる。重なりがあれば1式で兼用、なければ別の式にする。
 * オモリ・ルアーの重さは魚ごとに買うので、竿が投げるべき重さの幅（和）で持つ。
 */
export function buildSets(items: Resolved[]): GearSet[] {
  const sets: GearSet[] = [];
  for (const r of items) {
    let placed = false;
    for (const s of sets) {
      if (s.group !== r.method.group) continue;
      const ok = (['rod', 'reel'] as const).every((it) => !isEmpty(intersect(s.acc[it], r.bands[it].acc)));
      if (!ok) continue;
      for (const it of ['rod', 'reel'] as const) {
        s.acc[it] = intersect(s.acc[it], r.bands[it].acc);
        s.rec[it] = intersect(s.rec[it], r.bands[it].rec);
      }
      s.acc.weight = union(s.acc.weight, r.bands.weight.acc);
      s.rec.weight = union(s.rec.weight, r.bands.weight.rec);
      s.items.push(r);
      placed = true;
      break;
    }
    if (!placed) {
      sets.push({
        label: '',
        group: r.method.group,
        items: [r],
        acc: { rod: [...r.bands.rod.acc], reel: [...r.bands.reel.acc], weight: [...r.bands.weight.acc] },
        rec: { rod: [...r.bands.rod.rec], reel: [...r.bands.reel.rec], weight: [...r.bands.weight.rec] },
        recOk: true,
        lineTypes: [],
      });
    }
  }
  sets.forEach((s, i) => {
    s.label = `SET ${String.fromCharCode(65 + i)}`;
    s.recOk = !isEmpty(s.rec.rod) && !isEmpty(s.rec.reel);
    s.lineTypes = [...new Set(s.items.map((r) => r.method.lineType))];
  });
  return sets;
}

export type VerdictKind = 'one' | 'oneTight' | 'split';
export function verdict(sets: GearSet[]): VerdictKind {
  if (sets.length === 1) return sets[0].recOk ? 'one' : 'oneTight';
  return 'split';
}

/** 1式で買う帯。おすすめが重なればおすすめ、重ならなければ使える範囲の重なり。 */
export function setBand(s: GearSet, it: 'rod' | 'reel'): { v: Range; rec: boolean } {
  const ok = !isEmpty(s.rec[it]);
  return { v: ok ? s.rec[it] : s.acc[it], rec: ok };
}

/** 1式の中で、同じ種類の道糸をまとめた号数と長さ */
export function setLines(s: GearSet): { type: string; go: Range; m: number }[] {
  return s.lineTypes.map((type) => {
    const rs = s.items.filter((r) => r.method.lineType === type);
    let go = rs.map((r) => r.bands.line.rec).reduce(intersect);
    if (isEmpty(go)) go = rs.map((r) => r.bands.line.acc).reduce(intersect);
    if (isEmpty(go)) go = rs.map((r) => r.bands.line.rec).reduce(union);
    const m = Math.max(...rs.map((r) => r.method.lineM));
    return { type, go, m };
  });
}
