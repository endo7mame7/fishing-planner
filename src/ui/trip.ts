import { makeList } from '../lib/shopping';
import {
  CARRY_WHY, carryFlags, carryList, clock, GO_NAME, goNoGo, makeIcs, makePlan, START_NAME, windowHours,
  type CarryItem, type GoLv, type GoResult, type Plan, type StartMode, type TripInput,
} from '../lib/plan';
import { sunTimes } from '../lib/sun';
import { hhmm, tideAt, type TideDay } from '../lib/tide';
import { SPOT_TYPE_NAME, type Spot } from '../lib/types';
import { dirName, FORECAST_DAYS, wxName, type HourWx } from '../lib/weather';
import type { Ctx } from './ctx';
import { $, esc } from './dom';

const WD = ['日', '月', '火', '水', '木', '金', '土'];
const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: string, n: number) => {
  const [y, m, dd] = d.split('-').map(Number);
  return ymd(new Date(y, m - 1, dd + n));
};
const md = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number);
  return `${m}/${dd}（${WD[new Date(y, m - 1, dd).getDay()]}）`;
};
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/** 潮位表があるのは 2027年末まで */
export const TIDE_LAST = '2027-12-31';

const STAMP: Record<GoLv, string> = { go: 'l0', care: 'l1', stop: 'l2', none: 'lu' };
const MARK: Record<GoLv, string> = { go: '○', care: '△', stop: '×', none: '—' };

/** 段取りの釣り場：選んだもの → 地図で選んだもの → 釣りができる最初の釣り場 */
export function tripSpot(ctx: Ctx): Spot {
  const t = ctx.s.trip;
  return ctx.spot(t.spot) ?? ctx.spot(ctx.s.spot) ?? ctx.cat.spots.find((x) => x.access === 'ok') ?? ctx.cat.spots[0];
}

export interface TripView {
  sp: Spot;
  date: string;
  plan: Plan;
  sun: { rise: number; set: number };
  tide: TideDay | undefined;
  tideState: 'ok' | 'loading' | 'none';
  win: HourWx[];
  wxState: 'ok' | 'loading' | 'none' | 'far';
  go: GoResult;
  carry: CarryItem[];
}

/** 画面と .ics の両方で使う計算 */
export function tripView(ctx: Ctx, rerender: () => void): TripView {
  const s = ctx.s, t = s.trip, today = ymd(ctx.now());
  if (!t.date || t.date < today || t.date > TIDE_LAST) t.date = today;
  const sp = tripSpot(ctx), date = t.date;
  const area = ctx.cat.areas.find((a) => a.id === sp.area)!;
  const pos = ctx.posOf(sp);
  const sun = sunTimes(date, pos.lat, pos.lon);

  ctx.needTide(area.tideStation, rerender);
  const tt = ctx.tide[area.tideStation];
  const tide = tt && tt !== 'loading' ? tt[date] : undefined;
  const tideState = tt === 'loading' || tt === undefined ? 'loading' : tide ? 'ok' : 'none';

  const inp: TripInput = { ...t, date };
  const plan = makePlan(inp, sun, tide);

  const far = daysBetween(today, date) >= FORECAST_DAYS;
  let win: HourWx[] = [], wxState: TripView['wxState'] = 'far';
  if (!far) {
    ctx.needWx(sp, rerender);
    const w = ctx.wx[sp.id];
    if (w === 'loading' || w === undefined) wxState = 'loading';
    else if (!w) wxState = 'none';
    else { win = windowHours(w.hours, date, plan.start, plan.end); wxState = win.length ? 'ok' : 'none'; }
  }
  const go = goNoGo(win, ctx.cat.goRules, { kids: s.kids, closed: sp.access === 'closed' });

  const gear = makeList(ctx.resolved(), null, { high: sp.footing === 'high', kids: s.kids })
    .map((x) => ({ group: 'ギア（選んだ魚の分）', item: x.kind === 'その他' ? x.text : `${x.kind}：${x.text}` }));
  const flags = carryFlags(win, { kids: s.kids, night: plan.night, high: sp.footing === 'high' });
  const carry = carryList(gear, ctx.cat.carry, flags);
  return { sp, date, plan, sun, tide, tideState, win, wxState, go, carry };
}

/* ===== 描画 ===== */

export function renderTrip(ctx: Ctx, rerender: () => void): void {
  const v = tripView(ctx, rerender), s = ctx.s, t = s.trip;
  const today = ymd(ctx.now());
  const area = ctx.cat.areas.find((a) => a.id === v.sp.area)!;
  const station = ctx.cat.tideStations.find((x) => x.code === area.tideStation);

  // 入力
  let opts = '';
  for (const a of ctx.cat.areas) {
    opts += `<optgroup label="${esc(a.name)}">`;
    ctx.cat.spots.filter((x) => x.area === a.id).forEach((x) => {
      const tag = x.access === 'closed' ? '（立入禁止）' : x.access === 'unverified' ? '（可否未確認）' : '';
      opts += `<option value="${x.id}"${x.id === v.sp.id ? ' selected' : ''}>${esc(x.name)}${tag}</option>`;
    });
    opts += '</optgroup>';
  }
  let days = '';
  for (let i = 0; i < FORECAST_DAYS; i++) {
    const d = addDays(today, i);
    days += `<button data-trip="date:${d}" aria-pressed="${d === v.date}"><span>${i === 0 ? '今日' : i === 1 ? '明日' : md(d)}</span></button>`;
  }
  let modes = '';
  (Object.keys(START_NAME) as StartMode[]).forEach((m) => {
    modes += `<button data-trip="start:${m}" aria-pressed="${t.start === m}"><span>${START_NAME[m]}</span></button>`;
  });
  const hoursOpt = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8].map((h) => `<option value="${h}"${h === t.hours ? ' selected' : ''}>${h}時間</option>`).join('');

  let h = `<div class="pnl in"><h3>いつ・どこで</h3><div class="form">` +
    `<div class="fld"><label for="t-spot">釣り場</label><select id="t-spot" data-tripin="spot">${opts}</select></div>` +
    `<div class="fld"><span class="lbl">日にち</span><div class="seg">${days}</div>` +
    `<div class="in2" style="margin-top:8px"><input id="t-date" type="date" data-tripin="date" min="${today}" max="${TIDE_LAST}" value="${v.date}" aria-label="日にちを選ぶ"></div>` +
    `<div class="hint">天気の予報は${FORECAST_DAYS}日先まで。潮は${TIDE_LAST.slice(0, 4)}年末まで出せます。</div></div>` +
    `<div class="fld"><span class="lbl">狙う時間</span><div class="seg">${modes}</div>` +
    (t.start === 'custom' ? `<div class="in2" style="margin-top:8px"><input type="time" data-tripin="custom" value="${esc(t.custom)}" aria-label="釣り始める時刻"></div>` : '') +
    `</div><div class="two">` +
    `<div class="fld"><label for="t-hours">釣る時間</label><select id="t-hours" data-tripin="hours">${hoursOpt}</select></div>` +
    `<div class="fld"><label for="t-travel">家から釣り場まで（片道）</label><div class="in2"><input id="t-travel" type="number" inputmode="numeric" min="0" max="600" step="5" data-tripin="travel" value="${t.travel}"><span class="u">分</span></div></div>` +
    `</div><div><button class="tgl" data-tgl="kids" aria-pressed="${s.kids}"><span class="sw"></span>子どもと一緒（風や波の目安を厳しくする）</button></div>` +
    `</div></div>`;

  // 判定
  const g = v.go;
  const head = g.lv === 'none'
    ? (v.wxState === 'far' ? `予報は${FORECAST_DAYS}日先までです。近くなったら、もう一度見てください。`
      : v.wxState === 'loading' ? '天気の予報を取っています…'
        : v.win.length ? `${g.rows.filter((x) => x.lv === 'none').map((x) => x.label).join('・')}の予報を取れませんでした。少し待ってから開き直してください。`
          : '天気の予報を取れませんでした。電波のあるところで開き直してください。')
    : g.lv === 'go' ? '釣る時間帯の予報は、どれも目安の内側です。' : g.reasons.join('。') + '。';
  h += `<div class="verdict trip in" style="--i:1"><span class="jstamp ${STAMP[g.lv]}">${MARK[g.lv]}</span>` +
    `<small>GO / NO GO</small><b>${GO_NAME[g.lv]}</b><p>${esc(head)}</p>` +
    `<p class="sub3">${esc(v.sp.name)}／${md(v.date)} ${clock(v.plan.start)}〜${clock(v.plan.end)}／${esc(v.plan.why)}</p></div>`;
  if (v.date === today && v.plan.start < ctx.now().getHours() * 60 + ctx.now().getMinutes()) {
    h += '<p class="note"><b>今日のこの時間帯はもう始まっているか、過ぎています。</b>日にちか狙う時間を変えてください。</p>';
  }
  if (g.lv === 'none' && g.reasons.length) h += `<p class="note"><b>${esc(g.reasons.join('。'))}。</b></p>`;

  if (v.win.length) {
    h += '<div class="pnl r in" style="--i:2"><h3>釣る時間帯の天気</h3><ul class="jl gol">';
    for (const r of g.rows) {
      h += `<li><span class="mk ${STAMP[r.lv]}">${MARK[r.lv]}</span><span class="k">${esc(r.label)}</span>` +
        `<span>${r.value === null ? '—' : `${Math.round(r.value * 10) / 10}${esc(r.unit)}`}　<small>${esc(r.msg)}</small></span></li>`;
    }
    h += '</ul><div class="wxt" role="table" aria-label="1時間ごとの予報"><div role="row" class="hd"><span>時刻</span><span>天気</span><span>気温</span><span>風（m/s）</span><span>波</span><span>雨</span></div>';
    for (const w of v.win) {
      h += `<div role="row"><span>${w.time.slice(11, 16).replace(/^0/, '')}</span><span>${wxName(w.code)}</span>` +
        `<span>${w.temp === null ? '—' : `${Math.round(w.temp)}℃`}</span>` +
        `<span>${w.windDir === null ? '' : dirName(w.windDir)} ${w.wind === null ? '—' : w.wind.toFixed(1)}${w.gust === null ? '' : `<small>（${Math.round(w.gust)}）</small>`}</span>` +
        `<span>${w.wave === null ? '—' : `${w.wave.toFixed(1)}m`}</span><span>${w.rainProb === null ? '—' : `${w.rainProb}%`}</span></div>`;
    }
    h += '</div><p class="note">風の（ ）は最大瞬間風速。目安の数字は仮の値で、最後は現地で判断してください。</p></div>';
  }

  // 潮
  h += `<div class="pnl in" style="--i:3"><h3>潮と日の出</h3>`;
  if (v.tide) {
    const ev = [...v.tide.hi.map((e) => ['満潮', e] as const), ...v.tide.lo.map((e) => ['干潮', e] as const)].sort((a, b) => a[1][0] - b[1][0]);
    h += tideSvg(v.tide, v.plan, v.sun);
    h += `<div class="tev">${ev.map(([k, e]) => `<span class="${k === '満潮' ? 'hi' : 'lo'}"><small>${k}</small><b>${hhmm(e[0])}</b>${e[1]}cm</span>`).join('')}</div>`;
  } else h += `<p class="note">${v.tideState === 'loading' ? '潮位表を読んでいます…' : 'この日の潮位表がありません。'}</p>`;
  h += `<dl class="kv"><dt>日の出</dt><dd>${hhmm(v.sun.rise)}</dd><dt>日の入り</dt><dd>${hhmm(v.sun.set)}</dd>` +
    `<dt>潮位の地点</dt><dd>${esc(station?.name ?? area.tideStation)}（気象庁の潮位表・天文潮位）</dd></dl>` +
    `<p class="note">潮位は予測値で、風や気圧で数十cmずれることがあります。釣り場はこの地点から離れているので、時刻も少しずれます。</p></div>`;

  // 時間割
  h += `<div class="pnl r in" style="--i:4"><h3>時間割</h3><ol class="tl">`;
  for (const st of v.plan.steps) {
    h += `<li class="${st.key}"><b>${clock(st.t)}</b><span>${esc(st.label)}</span></li>`;
  }
  h += '</ol><div class="two">' +
    `<div class="fld"><label for="t-prep">起きてから出るまで</label><div class="in2"><input id="t-prep" type="number" inputmode="numeric" min="0" max="240" step="5" data-tripin="prep" value="${t.prep}"><span class="u">分</span></div></div>` +
    `<div class="fld"><label for="t-setup">着いてから釣り始めるまで</label><div class="in2"><input id="t-setup" type="number" inputmode="numeric" min="0" max="240" step="5" data-tripin="setup" value="${t.setup}"><span class="u">分</span></div></div>` +
    '</div><button class="btn red wide" data-act="ics"><span>カレンダーに入れる（.ics）</span><span class="ar">▶</span></button>' +
    '<p class="note">家を出てから帰るまでを1つの予定にして、起きる時刻に通知を付けます。</p></div>';

  // 持ち物
  const done = new Set(s.carryDone);
  const n = v.carry.filter((x) => done.has(x.item)).length;
  h += `<div class="ttl in" style="--i:5"><em><span>✓</span></em><div><small>CARRY</small><b>持ち物</b></div></div>`;
  h += `<div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${v.carry.length}" aria-valuenow="${n}" aria-label="${n}件そろった"><i style="width:${v.carry.length ? (n / v.carry.length) * 100 : 0}%"></i></div>`;
  if (!ctx.s.fish.length) h += '<p class="note">魚を選ぶと、竿・仕掛けもここに並びます。<a href="#/fish">魚を選ぶ</a></p>';
  for (const grp of [...new Set(v.carry.map((x) => x.group))]) {
    h += `<div class="lgrp"><h4><span>${esc(grp)}</span></h4>`;
    v.carry.filter((x) => x.group === grp).forEach((x) => {
      h += `<button class="li" data-carry="${esc(x.item)}" aria-pressed="${done.has(x.item)}"><span class="bx" aria-hidden="true"><span>✓</span></span>` +
        `<span><b>${esc(x.why)}</b><p>${esc(x.item)}</p></span></button>`;
    });
    h += '</div>';
  }
  h += '<button class="btn pap sm" data-act="carryclear"><span>チェックを全部外す</span></button>';
  h += `<p class="note">「${CARRY_WHY.cold}」は最低気温10℃以下、「${CARRY_WHY.hot}」は最高気温25℃以上、「${CARRY_WHY.rain}」は降水確率50%以上か1時間1mm以上の雨のとき（仮の目安）。</p>`;
  h += '<p class="note">出典：潮位は<a href="https://www.data.jma.go.jp/kaiyou/db/tide/suisan/index.php" target="_blank" rel="noopener">気象庁 潮位表</a>、天気と波は<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>（波は沿岸の精度が限られます）。日の出・日の入りは計算値（数分の誤差）。</p>';
  $('t-body').innerHTML = h;
}

/** 0〜24時の潮位のグラフ。釣る時間を塗り、日の出・日の入りに線を引く */
function tideSvg(day: TideDay, plan: Plan, sun: { rise: number; set: number }): string {
  const W = 320, H = 120, P = 18;
  const lo = Math.min(...day.h, ...day.lo.map((e) => e[1])) - 10, hi = Math.max(...day.h, ...day.hi.map((e) => e[1])) + 10;
  const x = (m: number) => P + ((W - 2 * P) * Math.max(0, Math.min(1440, m))) / 1440;
  const y = (cm: number) => 8 + ((H - 28) * (hi - cm)) / (hi - lo);
  let d = '';
  for (let m = 0; m <= 1380; m += 20) d += `${m ? 'L' : 'M'}${x(m).toFixed(1)},${y(tideAt(day, m)).toFixed(1)}`;
  const s0 = x(plan.start), s1 = x(plan.end);
  let lab = '';
  for (let hr = 0; hr <= 24; hr += 6) lab += `<text x="${x(hr * 60)}" y="${H - 4}" text-anchor="middle">${hr}</text>`;
  return `<svg class="tide" viewBox="0 0 ${W} ${H}" role="img" aria-label="この日の潮位のグラフ">` +
    `<rect class="night" x="${P}" y="0" width="${x(sun.rise) - P}" height="${H - 18}"/><rect class="night" x="${x(sun.set)}" y="0" width="${W - P - x(sun.set)}" height="${H - 18}"/>` +
    (s1 > s0 ? `<rect class="win" x="${s0}" y="0" width="${s1 - s0}" height="${H - 18}"/>` : '') +
    `<path d="${d}"/>${lab}</svg>`;
}

/* ===== .ics ===== */

export function downloadIcs(ctx: Ctx): void {
  const v = tripView(ctx, () => undefined);
  const lines = [
    `判定：${GO_NAME[v.go.lv]}${v.go.reasons.length ? `（${v.go.reasons.join('／')}）` : ''}`,
    `狙い：${v.plan.why}`,
    ...v.plan.steps.map((st) => `${clock(st.t)} ${st.label}`),
  ];
  if (v.tide) {
    lines.push(`満潮 ${v.tide.hi.map((e) => hhmm(e[0])).join('・')}／干潮 ${v.tide.lo.map((e) => hhmm(e[0])).join('・')}`);
  }
  lines.push('風・波・雨は出かける前に最新の予報で確かめてください。');
  const ics = makeIcs({
    uid: `${v.date}-${v.sp.id}@fishing-planner`,
    date: v.date,
    title: `釣り：${v.sp.name}`,
    location: `${v.sp.name}（${SPOT_TYPE_NAME[v.sp.type]}）`,
    plan: v.plan,
    lines,
    stamp: new Date(),
  });
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `tsuri-${v.date}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
