import { bestLv, spotCatch, type CatchInfo, type CatchLv } from '../lib/catchability';
import { resolve, type Resolved } from '../lib/gear';
import type { TideTable } from '../lib/tide';
import type { Catalog, Spot } from '../lib/types';
import { loadWx, type WxResult } from '../lib/weather';
import { conditions, save, type State } from '../state';

/** 画面どうしで使い回す状態と計算 */
export class Ctx {
  sst: Record<string, number | null> = {};
  /** 潮位表（地点記号ごと）。undefined=まだ、null=読めなかった */
  tide: Record<string, TideTable | null | 'loading'> = {};
  /** 天気予報（釣り場ごと） */
  wx: Record<string, WxResult | null | 'loading'> = {};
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
  /** 天気や地図で使う位置。位置不明の釣り場はエリアの海上の点 */
  posOf(sp: Spot): { lat: number; lon: number } {
    const a = this.cat.areas.find((x) => x.id === sp.area)!;
    return sp.lat !== null && sp.lon !== null ? { lat: sp.lat, lon: sp.lon } : { lat: a.sstLat, lon: a.sstLon };
  }
  /** 潮位表を読む。読み終わったら done を呼ぶ */
  needTide(code: string, done: () => void): void {
    if (this.tide[code] !== undefined) return;
    this.tide[code] = 'loading';
    fetch(`data/tide/${code}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((t) => { this.tide[code] = t as TideTable | null; done(); });
  }
  /** 天気予報を取る。取り終わったら done を呼ぶ */
  needWx(sp: Spot, done: () => void): void {
    if (this.wx[sp.id] !== undefined) return;
    this.wx[sp.id] = 'loading';
    const a = this.cat.areas.find((x) => x.id === sp.area)!;
    loadWx(sp.id, this.posOf(sp), { lat: a.sstLat, lon: a.sstLon })
      .then((w) => { this.wx[sp.id] = w; done(); });
  }
  clearSpot(): void {
    this.s.fromSpot = '';
    this.save();
  }
}
