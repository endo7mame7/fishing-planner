import { buildSets, setBand, setLines, verdict, type Band, type GearSet, type Resolved } from '../lib/gear';
import { JMARK, JNAME, judge, type JLv } from '../lib/judge';
import { listText, loadText } from '../lib/shopping';
import { GROUP_NAME, SPOT_TYPE_NAME, type Range, type SpotType } from '../lib/types';
import { mToFt, rangeText, rodText, weightText } from '../lib/units';
import type { Ctx } from './ctx';
import { $, esc, fishSvg, lvChip, starPath } from './dom';
import { drawMap, pinLv, unplacedSpots } from './map';

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const UNVN: Record<string, string> = { line_m: '糸の長さ', leader: 'ハリス・リーダー' };

/* ===== ホーム ===== */
export function renderHome(ctx: Ctx): void {
  const d = ctx.now(), s = ctx.s;
  $('h-date').textContent = `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`;
  $('h-dow').textContent = DOW[d.getDay()];
  const vals = Object.values(ctx.sst).filter((v): v is number => v !== null);
  const sst = vals.length ? `${Math.min(...vals).toFixed(0)}〜${Math.max(...vals).toFixed(0)}` : '—';
  const canSpots = ctx.cat.spots.filter((sp) => ctx.catchAt(sp).some((c) => c.lv !== 'off')).length;
  const canFish = ctx.cat.fish.filter((f) => ctx.fishBest(f.id) !== 'off').length;
  $('h-wx').innerHTML =
    `<div><small>海面水温</small><b>${sst}<u>℃</u></b></div>` +
    `<div><small>狙える魚</small><b>${canFish}<u>種</u></b></div>` +
    `<div><small>狙える釣り場</small><b>${canSpots}<u>か所</u></b></div>`;
  $('h-stamp').hidden = canFish === 0;

  let h = '<small>選んでいる魚</small>';
  if (s.fish.length) {
    s.fish.forEach((k) => (h += `<span class="chip pick"><span>${esc(ctx.fishName(k))}</span></span>`));
    h += '<a class="btn sm red" href="#/gear" style="margin-left:auto"><span>ギアを見る</span><span class="ar">▶</span></a>';
  } else h += '<span class="chip lv-off"><span>まだ選んでいません</span></span>';
  $('h-sel').innerHTML = h;
  const n = s.list.length, dn = s.list.filter((x) => x.done).length;
  $('h-list').textContent = n ? `${n}件中 ${dn}件 そろった` : 'まだ空です';
}

/* ===== 地図 ===== */
export function renderMap(ctx: Ctx, rerender: () => void): void {
  const s = ctx.s;
  let f = `<button class="chip pick" data-mapfish="" aria-pressed="${!s.mapFish}"><span>全部の魚</span></button>`;
  ctx.cat.fish.forEach((x) => (f += `<button class="chip pick" data-mapfish="${x.id}" aria-pressed="${s.mapFish === x.id}"><span>${esc(x.name)}</span></button>`));
  $('m-ffil').innerHTML = f;
  drawMap(ctx, $('m-map'), (id) => {
    s.spot = id;
    ctx.save();
    rerender();
  });
  renderSheet(ctx);
  const un = unplacedSpots(ctx);
  $('m-unplaced').innerHTML = un.length
    ? `<p class="note"><b>位置が不明で地図に置いていない釣り場：</b>${un.map((sp) => `<a href="#/spot/${sp.id}">${esc(sp.name)}</a>`).join('、')}</p>`
    : '';
}

function renderSheet(ctx: Ctx): void {
  const sp = ctx.spot(ctx.s.spot);
  const el = $('m-sheet');
  if (!sp) {
    el.innerHTML = `<p class="note"><b>ピンを押すと</b>、その釣り場でいま釣れる魚が出ます。</p>`;
    return;
  }
  const area = ctx.cat.areas.find((a) => a.id === sp.area);
  const infos = ctx.catchAt(sp);
  let h = `<div class="sheet"><span class="tag">SPOT ${ctx.cat.spots.indexOf(sp) + 1}</span><h4>${esc(sp.name)}</h4>` +
    `<p class="sub2">${esc(area?.name ?? '')}／${SPOT_TYPE_NAME[sp.type]}／釣りの可否 ${ACCESS[sp.access]}${pinLv(ctx, sp) === 'off' ? '／いまは時期外れ' : ''}</p><div class="fl">`;
  infos.forEach((c) => (h += lvChip(c.lv, c.fish.name)));
  h += `</div><a class="btn red" href="#/spot/${sp.id}"><span>この釣り場の魚を選ぶ</span><span class="ar">▶</span></a></div>`;
  el.innerHTML = h;
}

/* ===== 釣り場の詳細 ===== */
const ACCESS: Record<string, string> = { unverified: '未確認', ok: '釣りができる', closed: '立入禁止・釣り禁止' };
const COORD: Record<string, string> = { verified: '確認済み', approx: '概略', '': '不明（地図に置いていない）' };
/** 枠に入る短い駐車場の表記。詳しい説明は下の一覧に出す */
const parkShort = (v: string) => (!v ? '未確認' : v.includes('無料') && !v.includes('円') ? '無料' : v.includes('円') ? '有料の時期あり' : 'あり');
const yn = (v: string) => (v === 'yes' ? 'あり' : v === 'no' ? 'なし' : v || '未確認');
export function renderSpot(ctx: Ctx, id: string): void {
  const sp = ctx.spot(id);
  if (!sp) {
    $('sp-head').innerHTML = '<div class="empty"><b>釣り場が見つかりません</b><p>地図から選び直してください。</p></div>';
    $('sp-list').innerHTML = '';
    $('sp-cta').innerHTML = '';
    $('sp-trip').innerHTML = '';
    return;
  }
  ctx.s.spot = id;
  ctx.save();
  const area = ctx.cat.areas.find((a) => a.id === sp.area);
  const sst = ctx.sstOf(sp);
  $('sp-head').innerHTML =
    `<div class="spothead in"><small>SPOT ${ctx.cat.spots.indexOf(sp) + 1}</small><h2>${esc(sp.name)}</h2>` +
    `<p>${esc(area?.name ?? '')}（${esc(area?.sub ?? '')}）／${SPOT_TYPE_NAME[sp.type]}</p>` +
    `<div class="fac" aria-label="設備"><div><small>足場</small><b>${sp.footing === 'high' ? '高い' : sp.footing === 'low' ? '低い' : '未確認'}</b></div>` +
    `<div><small>柵</small><b>${yn(sp.fence)}</b></div><div><small>トイレ</small><b>${yn(sp.toilet)}</b></div>` +
    `<div><small>駐車場</small><b>${parkShort(sp.parking)}</b></div><div><small>子連れ</small><b>${sp.kids ? (sp.kids.includes('向き') ? '向いている' : '下に説明') : '未確認'}</b></div>` +
    `<div><small>水温</small><b>${sst === null ? '—' : `${sst.toFixed(1)}℃`}</b></div></div>` +
    `<dl class="kv"><dt>釣りの可否</dt><dd>${ACCESS[sp.access]}</dd><dt>位置</dt><dd>${COORD[sp.coord]}</dd>${sp.parking ? `<dt>駐車場</dt><dd>${esc(sp.parking)}</dd>` : ''}${sp.kids ? `<dt>子連れ</dt><dd>${esc(sp.kids)}</dd>` : ''}<dt>開場時刻</dt><dd>${esc(sp.hours || '未確認')}</dd><dt>規則</dt><dd>${esc(sp.rules || '未確認')}（<a href="https://www.pref.aichi.jp/soshiki/suisan/0000059239.html" target="_blank" rel="noopener">愛知県 水産課</a>）</dd>` +
    `<dt>確認日</dt><dd>${esc(sp.checkedAt || '未確認')}${sp.source ? `（${esc(sp.source)}）` : ''}</dd>` +
    (sp.catchUrl ? `<dt>釣果</dt><dd><a href="${esc(sp.catchUrl)}" target="_blank" rel="noopener">施設・釣具店の釣果を見る</a></dd>` : '') +
    `</dl>${sp.note ? `<p class="note"><b>メモ：</b>${esc(sp.note)}</p>` : ''}` +
    (sp.access === 'closed' ? '<p class="note"><b>立入禁止・釣り禁止として登録されています。</b></p>'
      : sp.access === 'unverified' ? '<p class="note">立入禁止・釣り禁止になっていないか、行く前に現地の表示と管理者の情報で確かめてください。</p>' : '') + '</div>';

  let h = '';
  ctx.catchAt(sp).forEach((c, i) => {
    const on = ctx.s.fish.includes(c.fish.id);
    const ms = ctx.cat.methods.filter((m) => m.fish === c.fish.id).map((m) => m.name).join('・');
    h += `<button class="frow" data-fish="${c.fish.id}" aria-pressed="${on}" style="--i:${i}"><span class="ic">${fishSvg(c.fish.shape)}</span>` +
      `<span><b>${esc(c.fish.name)}</b><small>${esc(ms)}</small></span><span class="chk" aria-hidden="true"><i></i></span>` +
      `<span class="lvl">${lvChip(c.lv)} <small>${esc(c.reasons.join('／'))}</small></span></button>`;
  });
  $('sp-list').innerHTML = h;
  cta(ctx, 'sp-cta', `#/gear?spot=${sp.id}`);
  $('sp-trip').innerHTML = `<a class="btn pap wide" href="#/trip?spot=${sp.id}"><span>この釣り場で段取りを組む（潮・天気・時間割）</span><span class="ar">▶</span></a>`;
}

export function cta(ctx: Ctx, id: string, href = '#/gear'): void {
  const n = ctx.s.fish.length;
  $(id).innerHTML = `<span class="cnt">${n}<small>匹えらんだ</small></span>` +
    `<a class="btn red" href="${href}" aria-disabled="${!n}"><span>竿と仕掛けへ</span><span class="ar">▶</span></a>`;
}

/* ===== 魚の一覧 ===== */
export function renderFish(ctx: Ctx): void {
  const fl = ctx.s.ffilter;
  $('f-filter').innerHTML =
    `<button class="fbtn" data-ff="all" aria-pressed="${fl === 'all'}"><span>ぜんぶ</span></button>` +
    `<button class="fbtn" data-ff="now" aria-pressed="${fl === 'now'}"><span>今狙える魚だけ</span></button>`;
  let h = '', i = 0;
  ctx.cat.fish.forEach((f) => {
    const lv = ctx.fishBest(f.id);
    if (fl === 'now' && lv === 'off') return;
    const on = ctx.s.fish.includes(f.id);
    const ms = ctx.cat.methods.filter((m) => m.fish === f.id);
    h += `<div><button class="fcard" data-fish="${f.id}" aria-pressed="${on}" style="--i:${i++}">` +
      `<svg class="star" viewBox="0 0 100 100" aria-hidden="true"><path d="${starPath(50, 50, 50, 30, 12)}"/></svg><span class="ok" aria-hidden="true">GET!</span>` +
      `<span class="en">${esc(f.en)}</span><b>${esc(f.name)}</b>${fishSvg(f.shape)}${lvChip(lv)}` +
      `<small>${ms.map((m) => esc(m.name) + (m.beginner ? '<span class="beg">はじめて向け</span>' : '')).join('・')}</small></button>` +
      `<a class="fmap" href="#/map?fish=${f.id}">狙える釣り場を地図で見る ▶</a></div>`;
  });
  $('f-grid').innerHTML = h || '<div class="empty" style="grid-column:1/-1"><b>いま狙える魚がいません</b><p>「ぜんぶ」に切り替えると全部の魚が出ます。</p></div>';
  cta(ctx, 'f-cta');
}

/* ===== ギア提案 ===== */
type AxisDef = { ticks: number[]; lab: (v: number) => string; pos: (v: number) => number };
const SIZES = [1000, 2000, 2500, 3000, 4000, 5000];
const AX: Record<'rod' | 'reel' | 'weight', AxisDef> = {
  rod: { ticks: [2, 3, 4, 5], lab: (v) => `${v}m`, pos: (v) => clamp(((v - 1.5) / 4) * 100) },
  reel: {
    ticks: SIZES, lab: (v) => String(v),
    pos: (v) => {
      if (v <= SIZES[0]) return 0;
      for (let i = 1; i < SIZES.length; i++) {
        if (v <= SIZES[i]) return ((i - 1 + (v - SIZES[i - 1]) / (SIZES[i] - SIZES[i - 1])) / (SIZES.length - 1)) * 100;
      }
      return 100;
    },
  },
  weight: {
    ticks: [0.5, 2, 5, 20, 50, 100], lab: (v) => `${v}g`,
    pos: (v) => { const a = Math.log(0.3), b = Math.log(150); return clamp(((Math.log(v) - a) / (b - a)) * 100); },
  },
};
function clamp(v: number) { return Math.max(0, Math.min(100, v)); }

function bars(ax: AxisDef, acc: Range, rec: Range | null, idx: number, tent = false): string {
  const a0 = ax.pos(acc[0]), a1 = ax.pos(acc[1]);
  let h = `<i class="acc" style="left:${a0}%;width:${Math.max(1.2, a1 - a0)}%;--i:${idx}"></i>`;
  if (rec && rec[0] <= rec[1] + 1e-9) {
    const r0 = ax.pos(rec[0]), r1 = ax.pos(rec[1]);
    h += `<i class="rec${tent ? ' tent' : ''}" style="left:${r0}%;width:${Math.max(1.6, r1 - r0)}%;--i:${idx}"></i>`;
  }
  return h;
}

function whyList(rs: Resolved[], it: 'rod' | 'reel' | 'weight' | 'line'): string {
  const reasons: string[] = [], hints: string[] = [];
  for (const r of rs) {
    const b: Band = r.bands[it];
    b.reasons.slice(1).forEach((x) => { const t = `${r.fish.name}：${x}`; if (!reasons.includes(t)) reasons.push(t); });
    b.hints.forEach((x) => !hints.includes(x) && hints.push(x));
  }
  if (!reasons.length && !hints.length) return '';
  return `<ul class="why">${reasons.map((x) => `<li>${esc(x)}</li>`).join('')}` +
    (hints.length ? `<li class="h">${esc(hints.join('・'))}を決めると、ここが狭まります</li>` : '') + '</ul>';
}

function buyText(s: GearSet, it: 'rod' | 'reel' | 'weight'): { t: string; rec: boolean } {
  if (it === 'weight') return { t: s.items.map((r) => `${r.fish.name} ${weightText(r.bands.weight.rec, r.method.weightUnit)}`).join('／'), rec: true };
  const b = setBand(s, it);
  return { t: it === 'rod' ? rodText(b.v) : rangeText(b.v, '番'), rec: b.rec };
}

export function renderGear(ctx: Ctx): void {
  const el = $('g-body'), s = ctx.s;
  if (!s.fish.length) {
    el.innerHTML = '<div class="empty"><b>まだ魚を選んでいません</b><p>釣り場からでも、魚からでも選べます。</p><div class="row2" style="justify-content:center">' +
      '<a class="btn pap" href="#/map"><span>地図から</span></a><a class="btn red" href="#/fish"><span>魚から</span></a></div></div>';
    return;
  }
  const items = ctx.resolved(), sets = buildSets(items);
  let h = '';

  // 選んだ魚と釣り方、条件
  h += '<div class="pnl in" style="--i:1"><h3>選んだ魚と釣り方</h3>';
  for (const r of items) {
    const ms = ctx.cat.methods.filter((m) => m.fish === r.fish.id);
    h += `<div class="mrow"><div><b>${esc(r.fish.name)}</b><small>${esc(r.method.rodType)}</small></div><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">`;
    if (ms.length > 1) {
      h += `<div class="seg" role="group" aria-label="${esc(r.fish.name)}の釣り方">`;
      ms.forEach((m) => (h += `<button data-method="${r.fish.id}:${m.id}" aria-pressed="${m.id === r.method.id}"><span>${esc(m.name)}${m.beginner ? '★' : ''}</span></button>`));
      h += '</div>';
    } else h += `<span class="chip lv-can"><span>${esc(r.method.name)}</span></span>`;
    h += `<button class="chip pick" data-unfish="${r.fish.id}" aria-label="${esc(r.fish.name)}を外す"><span>外す</span><span class="x">×</span></button></div></div>`;
  }
  if (items.some((r) => ctx.cat.methods.filter((m) => m.fish === r.fish.id).length > 1)) h += '<p class="note">★ は、はじめてなら この釣り方</p>';
  h += '<div class="cond">';
  const fs = ctx.spot(s.fromSpot);
  if (fs) h += `<div class="fromspot"><span>釣り場 <b>${esc(fs.name)}</b> の情報で埋めました</span><button class="chip pick" data-act="clearspot"><span>外す</span><span class="x">×</span></button></div>`;
  h += '<div class="two"><div><div class="lab">釣り場の型</div><select data-cond="spotType" aria-label="釣り場の型"><option value="">決めない（広めの帯）</option>' +
    (Object.keys(SPOT_TYPE_NAME) as SpotType[]).map((k) => `<option value="${k}"${s.spotType === k ? ' selected' : ''}>${SPOT_TYPE_NAME[k]}</option>`).join('') +
    '</select></div><div><div class="lab">足場の高さ</div><select data-cond="footing" aria-label="足場の高さ">' +
    `<option value="">決めない</option><option value="low"${s.footing === 'low' ? ' selected' : ''}>低い</option><option value="high"${s.footing === 'high' ? ' selected' : ''}>高い</option></select></div></div>` +
    `<div><button class="tgl" data-tgl="kids" aria-pressed="${s.kids}"><span class="sw"></span>子どもと一緒</button></div></div></div>`;

  // 判定
  const v = verdict(sets);
  const big = v === 'one' ? (items.length > 1 ? '1式で全部いける！' : 'この1式でいける！') : v === 'oneTight' ? '1式で兼用できる' : `${sets.length}式に分けよう`;
  const sub = v === 'one' ? 'おすすめの範囲が重なっています。赤い帯の中から買えば全部に使えます。'
    : v === 'oneTight' ? 'おすすめどうしは重なりませんが、使える範囲では重なります。どれかの釣りが少し窮屈になります。'
    : '竿の種類か、使える範囲が重なりません。下のSETごとにそろえます。';
  h += `<div class="verdict"><small>VERDICT</small><b>${big}</b><p>${sub}</p><div class="sets">`;
  sets.forEach((st) => (h += `<span class="chip lv-hit"><span>${st.label}：${esc(st.items.map((r) => r.fish.name).join('・'))}</span></span>`));
  h += '</div></div>';

  // 比べるグラフ
  const ITEMS: ['rod' | 'reel' | 'weight', string, string][] = [['rod', 'ロッドの長さ', 'm'], ['reel', 'リールの番手', '番'], ['weight', 'オモリ・ルアーの重さ', 'g（対数目盛）']];
  h += '<div class="pnl r in" style="--i:2"><h3>魚ごとの範囲をくらべる</h3><div class="leg2"><span><i class="a"></i>使える</span><span><i class="r"></i>おすすめ</span><span><i class="t"></i>おすすめ（仮の値）</span><span><i class="c"></i>共通で買う範囲</span></div>';
  for (const [it, label, unit] of ITEMS) {
    const ax = AX[it];
    let idx = 0;
    h += `<div class="it"><div class="it-h"><b>${label}</b><span class="u">${unit}</span></div>`;
    for (const st of sets) {
      for (const r of st.items) {
        const b = r.bands[it];
        h += `<div class="brow"><span class="rl">${esc(r.fish.name)}<small>${esc(r.method.name)}${b.reasons.length > 1 ? '・調整' : ''}</small></span>` +
          `<div class="trk">${bars(ax, b.acc, b.rec, idx++, b.tentative)}</div></div>`;
      }
      if (items.length > 1 || sets.length > 1) {
        h += `<div class="brow com"><span class="rl">${st.label}<small>${it === 'weight' ? '竿の負荷' : '共通'}</small></span><div class="trk">${bars(ax, st.acc[it], st.rec[it], idx++)}</div></div>`;
      }
    }
    h += '<div class="axis"><span></span><div>' + ax.ticks.map((t) => `<span style="left:${ax.pos(t)}%">${ax.lab(t)}</span>`).join('') + '</div></div>';
    sets.forEach((st) => { const b = buyText(st, it); h += `<span class="buy"><em>${st.label}</em><span>${esc(b.t)}${b.rec ? '' : '（使える範囲）'}</span></span> `; });
    h += whyList(items, it);
    if (it === 'weight') h += '<p class="note">重さは魚ごとに買います。共通の赤い帯は、1本の竿で投げたい重さの幅です。</p>';
    h += '</div>';
  }
  h += '<p class="note"><b>濃い帯は出典の数字</b>、しま模様の「使える」幅と点線の帯は出典がなく仮に置いたものです。出典は下のSETごとに載せています。</p></div>';

  // SETごとの買うもの
  sets.forEach((st, si) => {
    const js = s.judged ? st.items.map((r) => judge(r, s.owned)) : null;
    const rodOk = !!js && js.every((j) => j.rodOk), reelOk = !!js && js.every((j) => j.reelOk);
    const lines = setLines(st);
    h += `<div class="setcard" style="--i:${si}"><span class="lab">${st.label}</span><h4>${esc(GROUP_NAME[st.group])}の1式</h4>` +
      `<p class="who">${esc(st.items.map((r) => `${r.fish.name}（${r.method.name}）`).join('・'))}</p><div class="spec">`;
    h += `<div>ロッド</div><div>${esc(st.items[0].method.rodType)}<br>${esc(buyText(st, 'rod').t)}<br><small>錘負荷の上限が ${esc(loadText(st))} 以上</small>${rodOk ? '<span class="own">手持ちでOK</span>' : ''}</div>`;
    h += `<div>リール</div><div>スピニング ${esc(buyText(st, 'reel').t)}<br><small>${esc(lines.map((l) => `${l.type}${l.go[1]}号が${l.m}m巻ける`).join('、'))}</small>${reelOk ? '<span class="own">手持ちでOK</span>' : ''}</div>`;
    h += `<div>道糸</div><div>${esc(lines.map((l) => `${l.type} ${rangeText(l.go, '号')} を${l.m}m以上`).join(' ／ '))}</div>`;
    h += `<div>リーダー</div><div>${st.items.map((r) => esc(`${r.fish.name}：${r.method.leader}`)).join('<br>')}</div>`;
    h += `<div>仕掛け</div><div>${st.items.map((r) => esc(`${r.fish.name}：${r.method.rig}`)).join('<br>')}</div>`;
    h += `<div>オモリ・重さ</div><div>${st.items.map((r) => esc(`${r.fish.name}：${r.method.weightLabel} ${weightText(r.bands.weight.rec, r.method.weightUnit)}`)).join('<br>')}</div>`;
    h += '</div>';
    const srcs: string[] = [], unv: string[] = [];
    st.items.forEach((r) => {
      [...r.method.sources, ...Object.values(r.bands).flatMap((b) => b.sources)].forEach((x) => !srcs.includes(x) && srcs.push(x));
      r.method.unverified.forEach((u) => unv.push(`${r.fish.name}の${UNVN[u] ?? u}`));
      (['rod', 'reel', 'weight', 'line'] as const).forEach((it) => {
        if (r.bands[it].tentative) unv.push(`${r.fish.name}の${{ rod: '竿の長さ', reel: 'リールの番手', weight: 'オモリ・ルアーの重さ', line: '道糸' }[it]}`);
      });
    });
    h += '<div class="srcs"><b>出典</b>' + srcs.map((x) => {
      const src = ctx.cat.sources.find((y) => y.id === x);
      return src ? `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.name)}</a>` : '';
    }).join('') + '</div>';
    if (unv.length) h += `<p class="unv">仮の値：${esc([...new Set(unv)].join('、'))}</p>`;
    if (st.lineTypes.length > 1) h += '<div class="warn"><span>道糸の種類が違うので、替えスプールで糸を分けます</span></div>';
    h += '</div>';
  });
  h += '<div class="row2" style="margin:6px 0 10px"><button class="btn red" data-act="tolist"><span>買い物リストにする</span><span class="ar">▶</span></button><a class="btn pap" href="#/owned"><span>手持ちで足りる？</span></a></div>';
  el.innerHTML = h;
}

/* ===== 手持ち ===== */
const numOrNull = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null; };
export function fillOwned(ctx: Ctx): void {
  const o = ctx.s.owned;
  const set = (id: string, v: string | number | null) => (($(id) as HTMLInputElement).value = v === null ? '' : String(v));
  set('o-rtype', o.rodType); set('o-len', o.rodLen); set('o-wmax', o.rodMax); set('o-wu', o.rodMaxUnit);
  set('o-reel', o.reel); set('o-ctype', o.capType); set('o-cgo', o.capGo); set('o-cm', o.capM);
  set('o-ltype', o.lineType); set('o-lgo', o.lineGo);
  showFt(ctx);
}
export function showFt(ctx: Ctx): void {
  const v = ctx.s.owned.rodLen;
  $('o-ft').textContent = v ? `＝ 約${mToFt(v)}ft` : '';
}
export function readOwned(ctx: Ctx): void {
  const g = (id: string) => ($(id) as HTMLInputElement).value;
  const o = ctx.s.owned;
  o.rodType = g('o-rtype') as typeof o.rodType;
  o.rodLen = numOrNull(g('o-len'));
  o.rodMax = numOrNull(g('o-wmax'));
  o.rodMaxUnit = g('o-wu') as '号' | 'g';
  o.reel = numOrNull(g('o-reel'));
  o.capType = g('o-ctype');
  o.capGo = numOrNull(g('o-cgo'));
  o.capM = numOrNull(g('o-cm'));
  o.lineType = g('o-ltype');
  o.lineGo = numOrNull(g('o-lgo'));
}

const lvCls = (lv: JLv) => (lv < 0 ? 'lu' : `l${lv}`);
export function renderOwnedRes(ctx: Ctx): void {
  const el = $('o-res'), s = ctx.s;
  if (!s.judged) { el.innerHTML = ''; return; }
  if (!s.fish.length) {
    el.innerHTML = '<div class="empty"><b>判定する魚がありません</b><p>先に釣りたい魚を選んでください。</p><a class="btn red" href="#/fish"><span>魚を選ぶ</span></a></div>';
    return;
  }
  let h = '<div class="ttl"><em><span>!</span></em><div><small>RESULT</small><b>判定の結果</b></div></div>';
  ctx.resolved().forEach((r, i) => {
    const j = judge(r, s.owned);
    h += `<div class="jcard" style="--i:${i}"><span class="jstamp ${lvCls(j.lv)}" style="--i:${i}">${JNAME[j.lv]}</span><h4>${esc(r.fish.name)}</h4>` +
      `<div class="m">${esc(r.method.name)}　${esc(r.method.rodType)}</div><ul class="jl">`;
    j.rows.forEach((x) => (h += `<li><span class="mk ${lvCls(x.lv)}">${JMARK[x.lv]}</span><span class="k">${x.label}</span><span>${esc(x.msg)}</span></li>`));
    h += '</ul>';
    const parts: string[] = [];
    if (j.rodOk) parts.push('竿はそのまま使えます');
    if (j.reelOk) parts.push('リールはそのまま使えます');
    const line = j.rows.find((x) => x.key === 'line')!;
    if (line.lv === 1) parts.push('道糸は巻き替えれば足ります');
    if (j.rows.some((x) => x.lv === 2)) parts.push('合わない物はギアの画面の範囲から買い足します');
    if (j.unknown.length) parts.push(`${j.unknown.join('・')}を入れると判定が確定します`);
    h += `<p class="jsum">結論：${esc(parts.join('。') || '判定できる項目がありません')}。</p></div>`;
  });
  h += '<p class="note">糸巻き量は「号×長さ」がほぼ一定として出した目安です。種類が違う糸では少しずれます。判定の結果は買い物リストに反映されます。</p>';
  el.innerHTML = h;
}

/* ===== 買い物リスト ===== */
export function renderList(ctx: Ctx): void {
  const el = $('l-body'), s = ctx.s, L = s.list;
  if (!L.length) {
    el.innerHTML = '<div class="empty"><b>リストはまだ空です</b><p>ギアの画面で「買い物リストにする」を押すと、ここにそろいます。</p><a class="btn red" href="#/gear"><span>ギアの画面へ</span><span class="ar">▶</span></a></div>';
    return;
  }
  const shown = L.filter((x) => !(s.onlyBuy && x.owned));
  const dn = shown.filter((x) => x.done).length;
  let h = `<div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${shown.length}" aria-valuenow="${dn}" aria-label="${dn}件そろった"><i style="width:${shown.length ? (dn / shown.length) * 100 : 0}%"></i></div>`;
  h += `<div style="margin-bottom:12px"><button class="tgl" data-tgl="onlyBuy" aria-pressed="${s.onlyBuy}"><span class="sw"></span>買う物だけ表示（手持ちで足りる物を隠す）</button></div>`;
  const groups = [...new Set(shown.map((x) => x.group))];
  let n = 0;
  for (const g of groups) {
    h += `<div class="lgrp"><h4><span>${esc(g)}</span></h4>`;
    shown.filter((x) => x.group === g).forEach((x) => {
      h += `<button class="li${x.owned ? ' owned' : ''}" data-li="${x.id}" aria-pressed="${x.done}" style="--i:${n++}"><span class="bx" aria-hidden="true"><span>✓</span></span>` +
        `<span><b>${esc(x.kind)}</b><p>${esc(x.text)}${x.owned ? '<span class="own">手持ちで足りる</span>' : ''}</p></span></button>`;
    });
    h += '</div>';
  }
  h += '<div class="row2"><button class="btn red" data-act="copy"><span>文字でコピー</span></button><button class="btn pap" data-act="clear"><span>空にする</span></button></div>';
  h += '<textarea class="copybox" id="l-copy" readonly aria-label="コピー用の文字"></textarea>';
  h += '<p class="note">このリストは端末に保存され、電波のない店内でも開けます。「手持ちで足りる」は、手持ちの判定で合わないものがなかった物に付きます。</p>';
  el.innerHTML = h;
}
export const copyText = (ctx: Ctx) => listText(ctx.s.list, ctx.s.onlyBuy);

