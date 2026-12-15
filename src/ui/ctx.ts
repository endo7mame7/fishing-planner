import { bestLv, spotCatch, type CatchInfo, type CatchLv } from '../lib/catchability';
import { resolve, type Resolved } from '../lib/gear';
import type { Catalog, Spot } from '../lib/types';
import { conditions, save, type State } from '../state';

/** 画面どうしで使い回す状態と計算 */
export class Ctx {
  sst: Record<string, number | null> = {};
  constructor(public cat: Catalog, public s: State) {}

  now(): Date {
    return new Date();
  }
  save(): void {
    save(this.s);
  }
  spot(id: string): Spot | undefined {
    return this.cat.spots.find((x) => x.id === id);
  }
  fishName(id: string): string {
    return this.cat.fish.find((f) => f.id === id)?.name ?? id;
  }
  sstOf(spot: Spot): number | null {
    return this.sst[spot.area] ?? null;
  }
  catchAt(spot: Spot): CatchInfo[] {
    return spotCatch(this.cat, spot, this.now(), this.sstOf(spot));
  }
  /** 愛知の海全体で、その魚の一番よい段 */
  fishBest(fishId: string): CatchLv {
    return bestLv(this.cat.spots.map((sp) => this.catchAt(sp).find((c) => c.fish.id === fishId)!));
  }
  /** 選んだ魚それぞれの帯 */
  resolved(): Resolved[] {
    const c = conditions(this.s);
    return this.s.fish
      .filter((k) => this.cat.fish.some((f) => f.id === k))
      .map((k) => resolve(this.cat, k, this.s.method[k], c));
  }
  toggleFish(k: string): void {
    const i = this.s.fish.indexOf(k);
    if (i >= 0) this.s.fish.splice(i, 1);
    else this.s.fish.push(k);
    this.save();
  }
  /** 釣り場から入ったとき、釣り場の情報で条件を埋める */
  useSpot(id: string): void {
    const sp = this.spot(id);
    if (!sp) return;
    this.s.fromSpot = id;
    this.s.spotType = sp.type;
    this.s.footing = sp.footing;
    this.save();
  }
  clearSpot(): void {
    this.s.fromSpot = '';
    this.save();
  }
}
