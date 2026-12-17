/**
 * Open-Meteo の天気予報（Forecast API）と海況（Marine Weather API）から、1時間ごとの予報を作る。
 * 非商用は無料・出典表記が必要。予報は8日先まで取る。取れた値は端末に1時間とっておく。
 */
export interface HourWx {
  /** 日本時間 'YYYY-MM-DDTHH:00' */
  time: string;
  temp: number | null;
  rainProb: number | null;
  rain: number | null;
  code: number | null;
  wind: number | null;
  gust: number | null;
  windDir: number | null;
  wave: number | null;
}

export const FORECAST_DAYS = 8;
const KEY = 'tsuri-planner-wx-v1';
const TTL = 60 * 60 * 1000;

export function forecastUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m',
    wind_speed_unit: 'ms', timezone: 'Asia/Tokyo', forecast_days: String(FORECAST_DAYS),
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

export function marineUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    hourly: 'wave_height', timezone: 'Asia/Tokyo', forecast_days: String(FORECAST_DAYS),
  });
  return `https://marine-api.open-meteo.com/v1/marine?${p}`;
}

type Hourly = Record<string, (number | null)[] | string[] | undefined> & { time?: string[] };
const col = (h: Hourly | undefined, k: string, i: number): number | null => {
  const v = (h?.[k] as (number | null)[] | undefined)?.[i];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/** 2つのAPIの返り値を、時刻でつき合わせて1時間ごとの予報にする */
export function mergeWx(forecast: unknown, marine: unknown): HourWx[] {
  const f = (forecast as { hourly?: Hourly })?.hourly;
  const m = (marine as { hourly?: Hourly })?.hourly;
  const times = f?.time ?? m?.time ?? [];
  const mi = new Map((m?.time ?? []).map((t, i) => [t, i]));
  return times.map((time, i) => {
    const j = mi.get(time);
    return {
      time,
      temp: col(f, 'temperature_2m', i),
      rainProb: col(f, 'precipitation_probability', i),
      rain: col(f, 'precipitation', i),
      code: col(f, 'weather_code', i),
      wind: col(f, 'wind_speed_10m', i),
      gust: col(f, 'wind_gusts_10m', i),
      windDir: col(f, 'wind_direction_10m', i),
      wave: j === undefined ? null : col(m, 'wave_height', j),
    };
  });
}

export interface WxResult {
  hours: HourWx[];
  /** 天気・海況のどちらかが取れなかった */
  partial: boolean;
  fetchedAt: number;
}

/** 釣り場の天気（spot の位置）と、エリアの海上の点の波を取る */
export async function loadWx(
  key: string, spot: { lat: number; lon: number }, sea: { lat: number; lon: number }, fetcher: typeof fetch = fetch,
): Promise<WxResult | null> {
  let cache: Record<string, WxResult> = {};
  try { cache = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* 壊れていたら取り直す */ }
  const c = cache[key];
  if (c && Date.now() - c.fetchedAt < TTL && !c.partial) return c;
  const get = async (u: string) => {
    try {
      const r = await fetcher(u);
      if (!r.ok) return null;
      const j = await r.json();
      return (j as { error?: boolean }).error ? null : j;
    } catch { return null; }
  };
  const [f, m] = await Promise.all([get(forecastUrl(spot.lat, spot.lon)), get(marineUrl(sea.lat, sea.lon))]);
  if (!f && !m) return c ?? null;
  const res: WxResult = { hours: mergeWx(f, m), partial: !f || !m, fetchedAt: Date.now() };
  // 予報の時刻が取れなかったとき（海況だけのとき）でも波は使える
  cache[key] = res;
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* 保存できなくても続ける */ }
  return res;
}

const DIRS = ['北', '北北東', '北東', '東北東', '東', '東南東', '南東', '南南東', '南', '南南西', '南西', '西南西', '西', '西北西', '北西', '北北西'];
export const dirName = (deg: number) => DIRS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

/** WMO の天気コードを短い日本語に */
export function wxName(code: number | null): string {
  if (code === null) return '—';
  if (code === 0) return '晴れ';
  if (code <= 2) return '晴れ時々くもり';
  if (code === 3) return 'くもり';
  if (code <= 48) return '霧';
  if (code <= 57) return '霧雨';
  if (code <= 67) return '雨';
  if (code <= 77) return '雪';
  if (code <= 82) return 'にわか雨';
  if (code <= 86) return 'にわか雪';
  return '雷雨';
}
