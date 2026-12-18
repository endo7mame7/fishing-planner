/**
 * 気象庁 潮位表（テキストデータ版）の読み込み。
 * 1行が1日分で、1〜72カラムが毎時潮位（3桁×24）、73〜78が年月日（2桁×3）、79〜80が地点記号、
 * 81〜108が満潮（時刻4桁＋潮位3桁）×4、109〜136が干潮×4。予測されない満干潮は 9999 / 999。
 * 潮位の単位は cm（潮位表基準面から）。
 */
export interface TideDay {
  /** 0時〜23時の毎時潮位（cm） */
  h: number[];
  /** 満潮 [時刻（分、0時から）, 潮位cm] */
  hi: [number, number][];
  lo: [number, number][];
}

export type TideTable = Record<string, TideDay>;

const num = (s: string) => Number(s.trim());

function events(s: string): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 4; i++) {
    const t = s.slice(i * 7, i * 7 + 4), v = s.slice(i * 7 + 4, i * 7 + 7);
    if (t.trim() === '9999' || t.trim() === '') continue;
    const hhmm = t.replace(/ /g, '0');
    out.push([Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(2)), num(v)]);
  }
  return out;
}

/** テキストを日付（YYYY-MM-DD）ごとの表にする。地点記号が違う行や形の崩れた行はエラーにする。 */
export function parseTideTxt(text: string, code: string): TideTable {
  const out: TideTable = {};
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  lines.forEach((l, i) => {
    if (l.length < 136) throw new Error(`${code} ${i + 1}行目: 136桁ありません（${l.length}桁）`);
    const st = l.slice(78, 80);
    if (st !== code) throw new Error(`${code} ${i + 1}行目: 地点記号が ${st} です`);
    const yy = num(l.slice(72, 74)), mm = num(l.slice(74, 76)), dd = num(l.slice(76, 78));
    const h = Array.from({ length: 24 }, (_, k) => num(l.slice(k * 3, k * 3 + 3)));
    if (h.some((v) => !Number.isFinite(v))) throw new Error(`${code} ${i + 1}行目: 毎時潮位が数ではありません`);
    const key = `${2000 + yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    out[key] = { h, hi: events(l.slice(80, 108)), lo: events(l.slice(108, 136)) };
  });
  return out;
}

/** 分（0時から）での潮位。毎時潮位を直線でつなぐ（翌日の0時は23時の値で代用）。 */
export function tideAt(day: TideDay, min: number): number {
  const m = Math.max(0, Math.min(23 * 60, min));
  const i = Math.floor(m / 60), f = (m - i * 60) / 60;
  const a = day.h[i], b = day.h[Math.min(23, i + 1)];
  return a + (b - a) * f;
}

export const hhmm = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
};
