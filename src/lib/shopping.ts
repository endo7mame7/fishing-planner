import { buildSets, setBand, setLines, type GearSet, type Resolved } from './gear';
import { judge, type OwnedGear } from './judge';
import { rangeText, rodText, rng, weightText } from './units';

export interface ListItem {
  id: number;
  group: string;
  kind: string;
  text: string;
  /** 手持ちで足りる（買わなくてよい） */
  owned: boolean;
  done: boolean;
}

export function loadText(s: GearSet): string {
  const g = s.rec.weight[1];
  const allGo = s.items.every((r) => r.method.weightUnit === '号');
  return allGo ? `${Math.round(g / 3.75)}号（約${Math.round(g)}g）` : `${rng(g, g)}g`;
}

/**
 * ギア提案の結果から、売り場の表記で買い物リストを作る。
 * 手持ちの判定をしていれば、足りている物に owned を付ける。
 */
export function makeList(items: Resolved[], owned: OwnedGear | null, extra: { high: boolean; kids: boolean }): ListItem[] {
  const sets = buildSets(items);
  const L: Omit<ListItem, 'id' | 'done'>[] = [];
  for (const s of sets) {
    const group = `${s.label}（${s.items.map((r) => r.fish.name).join('・')}）`;
    const js = owned ? s.items.map((r) => judge(r, owned)) : null;
    const rodOk = !!js && js.every((j) => j.rodOk);
    const reelOk = !!js && js.every((j) => j.reelOk);
    const lineOk = !!js && js.every((j) => j.lineOk);
    const rod = setBand(s, 'rod'), reel = setBand(s, 'reel');
    L.push({ group, kind: 'ロッド', text: `${s.items[0].method.rodType} ${rodText(rod.v)}、錘負荷の上限が${loadText(s)}以上`, owned: rodOk });
    L.push({ group, kind: 'リール', text: `スピニング ${rangeText(reel.v, '番')}`, owned: reelOk });
    for (const l of setLines(s)) {
      L.push({ group, kind: '道糸', text: `${l.type} ${rangeText(l.go, '号')} を${l.m}m以上`, owned: lineOk && s.lineTypes.length === 1 });
    }
    for (const r of s.items) {
      if (r.method.leaderNeeded) L.push({ group, kind: 'リーダー', text: `${r.fish.name}：${r.method.leader}`, owned: false });
      L.push({ group, kind: '仕掛け', text: `${r.fish.name}：${r.method.rig}`, owned: false });
    }
    for (const r of s.items) {
      L.push({
        group, kind: r.method.weightUnit === '号' ? 'オモリ' : '重さ',
        text: `${r.fish.name}：${r.method.weightLabel} ${weightText(r.bands.weight.rec, r.method.weightUnit)}`, owned: false,
      });
    }
    const ex = new Set<string>();
    s.items.forEach((r) => r.method.extras.forEach((e) => ex.add(e)));
    ex.forEach((e) => L.push({ group, kind: 'その他', text: e, owned: false }));
  }
  if (extra.high) L.push({ group: '共通', kind: 'その他', text: 'タモ網（柄が5m以上）', owned: false });
  if (extra.kids) L.push({ group: '共通', kind: 'その他', text: '子ども用ライフジャケット', owned: false });
  return L.map((x, i) => ({ ...x, id: i, done: false }));
}

export function listText(list: ListItem[], onlyBuy: boolean): string {
  const out: string[] = [];
  let g = '';
  for (const x of list) {
    if (onlyBuy && x.owned) continue;
    if (x.group !== g) { g = x.group; out.push(`■ ${g}`); }
    out.push(`${x.done ? '☑' : '□'} ${x.kind}：${x.text}${x.owned ? '（手持ちで足りる）' : ''}`);
  }
  return out.join('\n');
}
