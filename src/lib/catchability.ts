import type { Catalog, Fish, Spot } from './types';

/** hit=釣れている, can=狙える時期, off=時期外れ */
export type CatchLv = 'hit' | 'can' | 'off';
export const CATCH_NAME: Record<CatchLv, string> = { hit: '釣れている', can: '狙える時期', off: '時期外れ' };
export const CATCH_ORDER: Record<CatchLv, number> = { hit: 0, can: 1, off: 2 };
export const SEASON_MARK = ['×', '△', '○', '◎'];

/** 「釣れている」とみなす直近の日数（仮） */
export const RECENT_DAYS = 14;

export interface CatchInfo {
  fish: Fish;
  lv: CatchLv;
  /** 根拠の短い文（季節表・水温・釣果） */
  reasons: string[];
  seasonLv: number;
}

export function daysBetween(a: string, b: Date): number {
  const d = new Date(`${a}T00:00:00+09:00`);
  return Math.floor((b.getTime() - d.getTime()) / 86400000);
}

/**
 * 釣り場×魚の「いま釣れる」を3段階で出す。
 * - 直近 RECENT_DAYS 日に釣果の情報があれば「釣れている」
 * - 季節表で今月が○か◎、かつ海面水温が適水温の帯の中（水温が取れないときは季節表だけ）なら「狙える時期」
 * - それ以外は「時期外れ」
 */
export function catchInfo(
  cat: Catalog, spot: Spot, fish: Fish, now: Date, sst: number | null,
): CatchInfo {
  const month = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', month: 'numeric' }).format(now));
  const row = cat.season.find((s) => s.area === spot.area && s.fish === fish.id);
  const seasonLv = row ? row.months[month - 1] : 0;
  const reasons: string[] = [`季節表：${month}月${SEASON_MARK[seasonLv]}`];

  let tempOk = true;
  if (sst === null) reasons.push('水温：取得できず');
  else {
    tempOk = sst >= fish.tempLo && sst <= fish.tempHi;
    reasons.push(`水温：${sst.toFixed(1)}℃ ${tempOk ? '帯の中' : sst < fish.tempLo ? '帯より低い' : '帯より高い'}`);
  }

  const recent = cat.reports
    .filter((r) => r.spot === spot.id && r.fish === fish.id)
    .map((r) => ({ r, d: daysBetween(r.date, now) }))
    .filter((x) => x.d >= 0 && x.d <= RECENT_DAYS)
    .sort((a, b) => a.d - b.d);
  if (recent.length) {
    const r = recent[0].r;
    reasons.push(`釣果：${r.date.slice(5).replace('-', '/')}${r.sourceName ? `（${r.sourceName}）` : ''}`);
    return { fish, lv: 'hit', reasons, seasonLv };
  }
  const lv: CatchLv = seasonLv >= 2 && tempOk ? 'can' : 'off';
  return { fish, lv, reasons, seasonLv };
}

export function spotCatch(cat: Catalog, spot: Spot, now: Date, sst: number | null): CatchInfo[] {
  return cat.fish
    .map((f) => catchInfo(cat, spot, f, now, sst))
    .sort((a, b) => CATCH_ORDER[a.lv] - CATCH_ORDER[b.lv] || b.seasonLv - a.seasonLv);
}

export function bestLv(infos: CatchInfo[]): CatchLv {
  return infos.reduce<CatchLv>((b, x) => (CATCH_ORDER[x.lv] < CATCH_ORDER[b] ? x.lv : b), 'off');
}
