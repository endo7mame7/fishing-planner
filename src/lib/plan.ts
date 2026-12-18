import type { HourWx } from './weather';
import { hhmm, type TideDay } from './tide';

/* ===== 時間割 ===== */

export type StartMode = 'dawn' | 'dusk' | 'high' | 'low' | 'custom';
export const START_NAME: Record<StartMode, string> = {
  dawn: '朝まずめ', dusk: '夕まずめ', high: '満潮のまわり', low: '干潮のまわり', custom: '時刻を決める',
};

export interface TripInput {
  date: string;
  start: StartMode;
  /** custom のときの開始 'HH:MM' */
  custom: string;
  /** 釣る時間（時間） */
  hours: number;
  /** 片道の移動（分） */
  travel: number;
  /** 起きてから出るまで（分） */
  prep: number;
  /** 着いてから釣り始めるまで（駐車・準備、分） */
  setup: number;
  /** 片付け（分） */
  pack: number;
}

export interface Step {
  /** 旅行日の0時からの分。負なら前日 */
  t: number;
  label: string;
  key: 'wake' | 'depart' | 'arrive' | 'start' | 'end' | 'leave' | 'home';
}

export interface Plan {
  steps: Step[];
  start: number;
  end: number;
  /** 狙う時間の決め方の説明 */
  why: string;
  /** 日の出前・日の入り後にかかる */
  night: boolean;
}

/** 'HH:MM' を分に */
export const toMin = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** 時刻表示。前日・翌日なら頭に付ける */
export function clock(t: number): string {
  if (t < 0) return `前日 ${hhmm(t)}`;
  if (t >= 1440) return `翌日 ${hhmm(t)}`;
  return hhmm(t);
}

/** 日中（4時〜20時）で正午に一番近い満潮か干潮 */
export function pickTide(day: TideDay | undefined, kind: 'hi' | 'lo'): [number, number] | null {
  const ev = (day?.[kind] ?? []).filter(([t]) => t >= 240 && t <= 1200);
  if (!ev.length) return null;
  return ev.reduce((a, b) => (Math.abs(b[0] - 720) < Math.abs(a[0] - 720) ? b : a));
}

/**
 * 狙う時間から逆算して時間割を作る。
 * 朝まずめ：日の出の30分前から。夕まずめ：日の入りの30分後に終わるように。
 * 満潮・干潮：その時刻を真ん中に。
 */
export function makePlan(inp: TripInput, sun: { rise: number; set: number }, tide?: TideDay): Plan {
  const dur = Math.round(inp.hours * 60);
  let start: number, why: string;
  switch (inp.start) {
    case 'dawn': start = Math.round(sun.rise) - 30; why = `日の出 ${hhmm(sun.rise)} の30分前から`; break;
    case 'dusk': start = Math.round(sun.set) + 30 - dur; why = `日の入り ${hhmm(sun.set)} の30分後まで`; break;
    case 'high': case 'low': {
      const ev = pickTide(tide, inp.start === 'high' ? 'hi' : 'lo');
      if (ev) { start = ev[0] - Math.round(dur / 2); why = `${inp.start === 'high' ? '満潮' : '干潮'} ${hhmm(ev[0])}（${ev[1]}cm）を真ん中に`; }
      else { start = toMin(inp.custom || '06:00'); why = '潮位表がないため、決めた時刻から'; }
      break;
    }
    default: start = toMin(inp.custom || '06:00'); why = '決めた時刻から';
  }
  // 5分単位にそろえる
  start = Math.floor(start / 5) * 5;
  const end = start + dur;
  const arrive = start - inp.setup, depart = arrive - inp.travel, wake = depart - inp.prep;
  const leave = end + inp.pack, home = leave + inp.travel;
  return {
    start, end, why,
    night: start < sun.rise || end > sun.set,
    steps: [
      { t: wake, label: '起きる', key: 'wake' },
      { t: depart, label: '家を出る', key: 'depart' },
      { t: arrive, label: '釣り場に着く・準備', key: 'arrive' },
      { t: start, label: '釣り始め', key: 'start' },
      { t: end, label: '釣り終わり・片付け', key: 'end' },
      { t: leave, label: '釣り場を出る', key: 'leave' },
      { t: home, label: '家に着く', key: 'home' },
    ],
  };
}

/* ===== 行く・行かない ===== */

export interface GoRule {
  key: 'wind' | 'gust' | 'wave' | 'rain_prob' | 'rain' | 'temp';
  label: string;
  unit: string;
  dir: 'above' | 'below';
  caution: number | null;
  stop: number | null;
  kidsStop: number | null;
  note: string;
}

export type GoLv = 'go' | 'care' | 'stop' | 'none';
export const GO_NAME: Record<GoLv, string> = { go: '行ける', care: '注意して行く', stop: '行かない', none: '予報待ち' };

export interface GoRow {
  key: string;
  label: string;
  /** 釣る時間帯の最悪値（風なら最大、気温なら最低） */
  value: number | null;
  unit: string;
  lv: GoLv;
  msg: string;
}

export interface GoResult {
  lv: GoLv;
  rows: GoRow[];
  reasons: string[];
}

const PICK: Record<GoRule['key'], keyof HourWx> = {
  wind: 'wind', gust: 'gust', wave: 'wave', rain_prob: 'rainProb', rain: 'rain', temp: 'temp',
};

/** 釣る時間帯（その日の start〜end 分）にかかる1時間ごとの予報 */
export function windowHours(hours: HourWx[], date: string, start: number, end: number): HourWx[] {
  return hours.filter((h) => {
    const [d, t] = h.time.split('T');
    const base = d === date ? 0 : d < date ? -1440 : 1440;
    const m = base + toMin(t);
    // 開始の時刻を含む1時間から、終わりの時刻を含む1時間まで
    return m + 60 > start && m <= end && Math.abs(base) <= 1440;
  });
}

/**
 * 釣る時間帯の予報をしきい値と比べる。
 * 一番悪い項目で全体を決める。立入禁止の釣り場や雷の予報は「行かない」。
 */
export function goNoGo(win: HourWx[], rules: GoRule[], opt: { kids: boolean; closed: boolean }): GoResult {
  const rows: GoRow[] = [];
  const reasons: string[] = [];
  if (opt.closed) reasons.push('この釣り場は立入禁止・釣り禁止として登録されています');
  for (const r of rules) {
    const vals = win.map((h) => h[PICK[r.key]] as number | null).filter((v): v is number => v !== null);
    if (!vals.length) {
      rows.push({ key: r.key, label: r.label, value: null, unit: r.unit, lv: 'none', msg: '予報がありません' });
      continue;
    }
    const v = r.dir === 'above' ? Math.max(...vals) : Math.min(...vals);
    const stop = opt.kids && r.kidsStop !== null ? r.kidsStop : r.stop;
    const over = (lim: number | null) => lim !== null && (r.dir === 'above' ? v >= lim : v <= lim);
    const lv: GoLv = over(stop) ? 'stop' : over(r.caution) ? 'care' : 'go';
    const lim = lv === 'stop' ? stop : r.caution;
    const cmp = r.dir === 'above' ? '以上' : '以下';
    const msg = lv === 'go' ? '目安の内側' : `${lim}${r.unit}${cmp}（${lv === 'stop' ? '行かない' : '注意'}の目安${lv === 'stop' && opt.kids && r.kidsStop !== null ? '・子ども連れ' : ''}）`;
    rows.push({ key: r.key, label: r.label, value: v, unit: r.unit, lv, msg });
    if (lv !== 'go') reasons.push(`${r.label} ${fmt(v)}${r.unit}：${msg}`);
  }
  const thunder = win.some((h) => h.code !== null && h.code >= 95);
  if (thunder) reasons.push('雷の予報があります');
  const known = rows.filter((x) => x.lv !== 'none');
  let lv: GoLv;
  if (opt.closed || thunder || known.some((x) => x.lv === 'stop')) lv = 'stop';
  // 風か波の予報が欠けているときは「行ける」と言わない
  else if (!known.length || rows.some((x) => x.lv === 'none' && (x.key === 'wind' || x.key === 'wave'))) lv = 'none';
  else if (known.some((x) => x.lv === 'care')) lv = 'care';
  else lv = 'go';
  return { lv, rows, reasons };
}

const fmt = (v: number) => String(Math.round(v * 10) / 10);

/* ===== 持ち物 ===== */

export type CarryWhen = 'always' | 'kids' | 'rain' | 'cold' | 'hot' | 'night' | 'high';
export interface CarryRule { item: string; when: CarryWhen; note: string }
export const CARRY_WHY: Record<CarryWhen, string> = {
  always: 'いつも', kids: '子どもと一緒', rain: '雨の予報', cold: '寒い予報', hot: '暑い予報', night: '暗い時間にかかる', high: '足場が高い',
};

export interface CarryItem { group: string; item: string; why: string }

/** 寒い・暑い・雨の判定（仮）：最低気温10℃以下、最高気温25℃以上、降水確率50%以上か雨1mm以上 */
export function carryFlags(win: HourWx[], extra: { kids: boolean; night: boolean; high: boolean }): Set<CarryWhen> {
  const s = new Set<CarryWhen>(['always']);
  const temps = win.map((h) => h.temp).filter((v): v is number => v !== null);
  if (temps.length && Math.min(...temps) <= 10) s.add('cold');
  if (temps.length && Math.max(...temps) >= 25) s.add('hot');
  if (win.some((h) => (h.rainProb ?? 0) >= 50 || (h.rain ?? 0) >= 1)) s.add('rain');
  if (extra.kids) s.add('kids');
  if (extra.night) s.add('night');
  if (extra.high) s.add('high');
  return s;
}

/** ギアの持ち物（竿・リール・仕掛けなど）に、条件ごとの持ち物を足す。重なりは1つに。 */
export function carryList(gear: { group: string; item: string }[], rules: CarryRule[], flags: Set<CarryWhen>): CarryItem[] {
  const out: CarryItem[] = gear.map((g) => ({ group: g.group, item: g.item, why: 'ギア' }));
  const seen = new Set(out.map((x) => x.item));
  for (const r of rules) {
    if (!flags.has(r.when) || seen.has(r.item)) continue;
    seen.add(r.item);
    out.push({ group: r.when === 'always' ? 'いつもの持ち物' : '今回の条件で足す物', item: r.item, why: CARRY_WHY[r.when] });
  }
  return out;
}

/* ===== カレンダー（.ics） ===== */

const pad = (n: number) => String(n).padStart(2, '0');

/** 旅行日の0時（日本時間）からの分を、UTC の 'YYYYMMDDTHHMMSSZ' に */
export function icsTime(date: string, min: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, 0, 0) + (min - 9 * 60) * 60000);
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00Z`;
}

const icsEsc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** 1行75バイトで折り返す（UTF-8の文字の途中では切らない） */
export function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length ? 74 : 75;
    if (bytes + b > limit) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export interface IcsInput {
  uid: string;
  date: string;
  title: string;
  location: string;
  plan: Plan;
  lines: string[];
  stamp: Date;
}

/** 家を出る〜家に着くを1つの予定にし、起きる時刻に通知を付ける */
export function makeIcs(x: IcsInput): string {
  const st = x.plan.steps;
  const depart = st.find((s) => s.key === 'depart')!.t, home = st.find((s) => s.key === 'home')!.t;
  const wake = st.find((s) => s.key === 'wake')!.t;
  const s = x.stamp;
  const stamp = `${s.getUTCFullYear()}${pad(s.getUTCMonth() + 1)}${pad(s.getUTCDate())}T${pad(s.getUTCHours())}${pad(s.getUTCMinutes())}${pad(s.getUTCSeconds())}Z`;
  const L = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//fishing-planner//JA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${x.uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsTime(x.date, depart)}`,
    `DTEND:${icsTime(x.date, home)}`,
    `SUMMARY:${icsEsc(x.title)}`,
    `LOCATION:${icsEsc(x.location)}`,
    `DESCRIPTION:${icsEsc(x.lines.join('\n'))}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc('起きる時間です')}`, `TRIGGER:-PT${Math.max(0, depart - wake)}M`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return L.map(fold).join('\r\n') + '\r\n';
}
