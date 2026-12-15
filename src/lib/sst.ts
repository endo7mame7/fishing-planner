import type { Area } from './types';

/**
 * Open-Meteo Marine Weather API から海面水温を取る。
 * 非商用は無料・出典表記が必要。沿岸の精度は限られる（公式の注記）。
 * 取れた値は端末に3時間とっておき、電波がないときは前の値を使う。
 */
const KEY = 'tsuri-planner-sst-v1';
const TTL = 3 * 60 * 60 * 1000;

interface Cache {
  [areaId: string]: { t: number; v: number | null };
}

function readCache(): Cache {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Cache;
  } catch {
    return {};
  }
}

export function cachedSst(areaId: string): number | null {
  return readCache()[areaId]?.v ?? null;
}

export function sstUrl(a: Area): string {
  const p = new URLSearchParams({
    latitude: String(a.sstLat),
    longitude: String(a.sstLon),
    hourly: 'sea_surface_temperature',
    timezone: 'Asia/Tokyo',
    forecast_days: '1',
  });
  return `https://marine-api.open-meteo.com/v1/marine?${p}`;
}

/** 返ってきたJSONから、いまの時刻に一番近い値を取り出す */
export function pickNow(json: unknown, now = new Date()): number | null {
  const h = (json as { hourly?: { time?: string[]; sea_surface_temperature?: (number | null)[] } })?.hourly;
  if (!h?.time || !h.sea_surface_temperature) return null;
  let best: number | null = null, bestD = Infinity;
  h.time.forEach((t, i) => {
    const v = h.sea_surface_temperature![i];
    if (v === null || v === undefined) return;
    const d = Math.abs(new Date(`${t}:00+09:00`).getTime() - now.getTime());
    if (d < bestD) { bestD = d; best = v; }
  });
  return best;
}

/** 全エリアの水温を取る。失敗したエリアは前の値（なければ null）。 */
export async function loadSst(areas: Area[], fetcher: typeof fetch = fetch): Promise<Record<string, number | null>> {
  const cache = readCache();
  const now = Date.now();
  const out: Record<string, number | null> = {};
  await Promise.all(areas.map(async (a) => {
    const c = cache[a.id];
    if (c && now - c.t < TTL) { out[a.id] = c.v; return; }
    try {
      const res = await fetcher(sstUrl(a));
      if (!res.ok) throw new Error(String(res.status));
      const v = pickNow(await res.json());
      cache[a.id] = { t: now, v };
      out[a.id] = v;
    } catch {
      out[a.id] = c?.v ?? null;
    }
  }));
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* 保存できなくても続ける */ }
  return out;
}
