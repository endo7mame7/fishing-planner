import { describe, expect, it } from 'vitest';
import {
  carryFlags, carryList, fold, goNoGo, icsTime, makeIcs, makePlan, pickTide, windowHours, type GoRule, type TripInput,
} from '../src/lib/plan';
import { mergeWx, type HourWx } from '../src/lib/weather';
import { realCatalog } from './helpers';

const base: TripInput = { date: '2026-12-19', start: 'dawn', custom: '06:00', hours: 3, travel: 60, prep: 45, setup: 30, pack: 20 };
const sun = { rise: 6 * 60 + 55, set: 16 * 60 + 42 };
const tide = { h: Array(24).fill(100), hi: [[200, 180], [700, 190]] as [number, number][], lo: [[1100, 40]] as [number, number][] };

describe('時間割', () => {
  it('朝まずめは日の出の30分前から始め、逆算で起きる時刻を出す', () => {
    const p = makePlan(base, sun, tide);
    expect(p.start).toBe(6 * 60 + 25);
    const t = Object.fromEntries(p.steps.map((s) => [s.key, s.t]));
    expect(t.arrive).toBe(p.start - 30);
    expect(t.depart).toBe(p.start - 90);
    expect(t.wake).toBe(p.start - 135);
    expect(t.home).toBe(p.end + 20 + 60);
    expect(p.night).toBe(true);
  });
  it('夕まずめは日の入りの30分後に終わる', () => {
    const p = makePlan({ ...base, start: 'dusk' }, sun, tide);
    expect(p.end).toBeGreaterThanOrEqual(sun.set + 30 - 5);
    expect(p.end).toBeLessThanOrEqual(sun.set + 30);
  });
  it('満潮は日中で正午に近いものを真ん中にする', () => {
    expect(pickTide(tide, 'hi')).toEqual([700, 190]);
    const p = makePlan({ ...base, start: 'high' }, sun, tide);
    expect(p.start).toBe(700 - 90);
  });
  it('潮位表がなければ決めた時刻から', () => {
    const p = makePlan({ ...base, start: 'low', custom: '09:10' }, sun, undefined);
    expect(p.start).toBe(550);
  });
  it('朝早い移動は前日にかかる', () => {
    const p = makePlan({ ...base, travel: 360 }, sun, tide);
    expect(p.steps[0].t).toBeLessThan(0);
  });
});

const hour = (time: string, o: Partial<HourWx> = {}): HourWx => ({
  time, temp: 12, rainProb: 10, rain: 0, code: 1, wind: 3, gust: 6, windDir: 0, wave: 0.3, ...o,
});
const rules = (): GoRule[] => realCatalog().goRules;

describe('行く・行かない', () => {
  const win = [hour('2026-12-19T06:00'), hour('2026-12-19T07:00'), hour('2026-12-19T08:00')];
  it('どれも目安の内側なら行ける', () => {
    expect(goNoGo(win, rules(), { kids: false, closed: false }).lv).toBe('go');
  });
  it('風が stop を超えたら行かない', () => {
    const r = goNoGo([...win, hour('2026-12-19T09:00', { wind: 9 })], rules(), { kids: false, closed: false });
    expect(r.lv).toBe('stop');
    expect(r.reasons.join()).toMatch(/風速 9m\/s/);
  });
  it('子ども連れは目安が厳しくなる', () => {
    const w = [hour('2026-12-19T06:00', { wind: 6.5 })];
    expect(goNoGo(w, rules(), { kids: false, closed: false }).lv).toBe('care');
    expect(goNoGo(w, rules(), { kids: true, closed: false }).lv).toBe('stop');
  });
  it('波は1.5m以上で行かない', () => {
    expect(goNoGo([hour('2026-12-19T06:00', { wave: 1.6 })], rules(), { kids: false, closed: false }).lv).toBe('stop');
  });
  it('雷の予報や立入禁止の釣り場は行かない', () => {
    expect(goNoGo([hour('2026-12-19T06:00', { code: 95 })], rules(), { kids: false, closed: false }).lv).toBe('stop');
    expect(goNoGo(win, rules(), { kids: false, closed: true }).lv).toBe('stop');
  });
  it('予報がなければ予報待ち。風が取れず波だけのときも行けるとは言わない', () => {
    expect(goNoGo([], rules(), { kids: false, closed: false }).lv).toBe('none');
    const onlyWave = [hour('2026-12-19T06:00', { wind: null, gust: null, temp: null, rain: null, rainProb: null, code: null })];
    expect(goNoGo(onlyWave, rules(), { kids: false, closed: false }).lv).toBe('none');
  });
  it('釣る時間帯にかかる1時間ごとの予報だけを使う', () => {
    const hs = ['04', '05', '06', '07', '08', '09', '10'].map((h) => hour(`2026-12-19T${h}:00`));
    const w = windowHours([hour('2026-12-18T06:00'), ...hs], '2026-12-19', 6 * 60 + 25, 9 * 60 + 25);
    expect(w.map((x) => x.time.slice(11, 13))).toEqual(['06', '07', '08', '09']);
  });
});

describe('天気のつき合わせ', () => {
  it('天気と波を時刻でつなぐ。波が取れない時刻は null', () => {
    const f = { hourly: { time: ['2026-12-19T06:00', '2026-12-19T07:00'], temperature_2m: [5, 6], precipitation_probability: [0, 20], precipitation: [0, 0], weather_code: [0, 3], wind_speed_10m: [2.5, 4], wind_gusts_10m: [5, 8], wind_direction_10m: [320, 330] } };
    const m = { hourly: { time: ['2026-12-19T07:00'], wave_height: [0.4] } };
    const w = mergeWx(f, m);
    expect(w[0]).toMatchObject({ temp: 5, wind: 2.5, wave: null });
    expect(w[1]).toMatchObject({ rainProb: 20, gust: 8, wave: 0.4 });
  });
});

describe('持ち物', () => {
  it('条件に合う物だけ足し、ギアと重なる物は1つにする', () => {
    const cat = realCatalog();
    const flags = carryFlags([hour('2026-12-19T06:00', { temp: 4, rainProb: 60 })], { kids: true, night: true, high: false });
    expect([...flags].sort()).toEqual(['always', 'cold', 'kids', 'night', 'rain']);
    const L = carryList([{ group: 'ギア', item: '子ども用ライフジャケット' }], cat.carry, flags);
    const names = L.map((x) => x.item);
    expect(names.filter((n) => n === '子ども用ライフジャケット')).toHaveLength(1);
    expect(names).toContain('レインウェア');
    expect(names).toContain('ヘッドライト');
    expect(names).not.toContain('日焼け止め');
    expect(names).not.toContain('タモ網（柄が5m以上）');
  });
});

describe('カレンダー（.ics）', () => {
  it('日本時間を UTC にし、前日にもまたがる', () => {
    expect(icsTime('2026-12-19', 6 * 60)).toBe('20261218T210000Z');
    expect(icsTime('2026-12-19', -30)).toBe('20261218T143000Z');
  });
  it('75バイトで折り返し、文字の途中では切らない', () => {
    const f = fold('SUMMARY:' + 'あ'.repeat(40));
    const parts = f.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe('SUMMARY:' + 'あ'.repeat(40));
  });
  it('予定と通知が入る', () => {
    const plan = makePlan(base, sun, tide);
    const ics = makeIcs({ uid: 'x@y', date: base.date, title: '釣り：新舞子', location: '新舞子, 堤防', plan, lines: ['a;b', 'c'], stamp: new Date(Date.UTC(2026, 11, 17, 3, 4, 5)) });
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ics).toContain('DTSTART:20261218T195500Z');
    expect(ics).toContain('TRIGGER:-PT45M');
    expect(ics).toContain('LOCATION:新舞子\\, 堤防');
    expect(ics).toContain('DESCRIPTION:a\\;b\\nc');
    expect(ics).toContain('DTSTAMP:20261217T030405Z');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});
