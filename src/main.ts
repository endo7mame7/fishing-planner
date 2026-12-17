import './style.css';
import { cachedSst, loadSst } from './lib/sst';
import type { Catalog } from './lib/types';
import { makeList } from './lib/shopping';
import { load } from './state';
import { Ctx } from './ui/ctx';
import { $, reduced, starPath, toast } from './ui/dom';
import {
  copyText, cta, fillOwned, readOwned, renderFish, renderGear, renderHome, renderList, renderMap, renderOwnedRes, renderSpot, showFt,
} from './ui/screens';
import { downloadIcs, renderTrip } from './ui/trip';

type Screen = 'home' | 'map' | 'spot' | 'fish' | 'gear' | 'owned' | 'list' | 'trip';
const TAB_OF: Record<Screen, string> = {
  home: 'home', map: 'map', spot: 'map', fish: 'fish', gear: 'gear', owned: 'owned', list: '', trip: 'trip',
};

let ctx: Ctx;
let cur: Screen = 'home';
let curArg = '';

function parseHash(): { name: Screen; arg: string; q: URLSearchParams } {
  const [path, qs] = (location.hash.replace(/^#\/?/, '') || 'home').split('?');
  const [name, arg = ''] = path.split('/');
  const ok: Screen[] = ['home', 'map', 'spot', 'fish', 'gear', 'owned', 'list', 'trip'];
  return { name: ok.includes(name as Screen) ? (name as Screen) : 'home', arg: decodeURIComponent(arg), q: new URLSearchParams(qs) };
}

function render(): void {
  switch (cur) {
    case 'home': return renderHome(ctx);
    case 'map': return renderMap(ctx, render);
    case 'spot': return renderSpot(ctx, curArg);
    case 'fish': return renderFish(ctx);
    case 'gear': return renderGear(ctx);
    case 'owned': fillOwned(ctx); return renderOwnedRes(ctx);
    case 'list': return renderList(ctx);
    case 'trip': return renderTrip(ctx, () => { if (cur === 'trip') render(); });
  }
}

function route(): void {
  const { name, arg, q } = parseHash();
  // 釣り場から来たら、釣り場の情報で条件を埋める
  if (name === 'gear' && q.get('spot')) ctx.useSpot(q.get('spot')!);
  if (name === 'map' && q.has('fish')) { ctx.s.mapFish = q.get('fish')!; ctx.save(); }
  if (name === 'trip' && q.get('spot')) { ctx.s.trip.spot = q.get('spot')!; ctx.save(); }
  const changed = name !== cur || arg !== curArg;
  cur = name;
  curArg = arg;
  document.querySelectorAll<HTMLElement>('.screen').forEach((el) => el.classList.toggle('on', el.id === `s-${name}`));
  document.querySelectorAll<HTMLElement>('.tab').forEach((t) => {
    if (t.dataset.tab === TAB_OF[name]) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  render();
  if (changed) window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'instant' });
}

function badge(): void {
  const b = $('badge'), n = ctx.s.list.filter((x) => !x.done && !x.owned).length;
  b.textContent = String(n);
  b.classList.remove('pop');
  void b.offsetWidth;
  b.classList.add('pop');
}

function onClick(e: MouseEvent): void {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-fish],[data-unfish],[data-method],[data-tgl],[data-ff],[data-act],[data-li],[data-mapfish],[data-trip],[data-carry],a[aria-disabled="true"]');
  if (!t) return;
  const s = ctx.s, d = t.dataset;
  if (t.matches('a[aria-disabled="true"]')) { e.preventDefault(); return; }
  if (d.fish) {
    ctx.toggleFish(d.fish);
    t.setAttribute('aria-pressed', String(s.fish.includes(d.fish)));
    if (cur === 'spot') cta(ctx, 'sp-cta', `#/gear?spot=${curArg}`);
    else if (cur === 'fish') cta(ctx, 'f-cta');
    return;
  }
  if (d.unfish) { ctx.toggleFish(d.unfish); return render(); }
  if (d.method) { const [k, m] = d.method.split(':'); s.method[k] = m; ctx.save(); return render(); }
  if (d.tgl === 'kids' || d.tgl === 'onlyBuy') { s[d.tgl] = !s[d.tgl]; ctx.save(); render(); if (d.tgl === 'onlyBuy') badge(); return; }
  if (d.ff) { s.ffilter = d.ff as 'all' | 'now'; ctx.save(); return render(); }
  if (d.mapfish !== undefined) { s.mapFish = d.mapfish; ctx.save(); return render(); }
  if (d.trip) {
    const i = d.trip.indexOf(':'), k = d.trip.slice(0, i), v = d.trip.slice(i + 1);
    if (k === 'date') s.trip.date = v;
    if (k === 'start') s.trip.start = v as typeof s.trip.start;
    ctx.save(); return render();
  }
  if (d.carry !== undefined) {
    const i = s.carryDone.indexOf(d.carry);
    if (i >= 0) s.carryDone.splice(i, 1);
    else s.carryDone.push(d.carry);
    ctx.save(); return render();
  }
  if (d.li) {
    const id = Number(d.li);
    s.list.forEach((x) => { if (x.id === id) x.done = !x.done; });
    ctx.save(); render(); badge();
    return;
  }
  switch (d.act) {
    case 'clearspot': ctx.clearSpot(); return render();
    case 'judge': {
      readOwned(ctx); s.judged = true; ctx.save(); renderOwnedRes(ctx);
      $('o-res').scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    case 'tolist':
      s.list = makeList(ctx.resolved(), s.judged ? s.owned : null, { high: s.footing === 'high', kids: s.kids });
      ctx.save(); badge();
      toast(`買い物リストを作りました（${s.list.length}件）`);
      location.hash = '#/list';
      return;
    case 'ics': downloadIcs(ctx); toast('カレンダー用のファイルを書き出しました'); return;
    case 'carryclear': s.carryDone = []; ctx.save(); render(); return;
    case 'clear': s.list = []; ctx.save(); badge(); render(); toast('リストを空にしました'); return;
    case 'copy': {
      const txt = copyText(ctx), box = $('l-copy') as HTMLTextAreaElement;
      box.value = txt;
      const fail = () => { box.classList.add('on'); box.focus(); box.select(); toast('コピーできませんでした。下の文字を選んでコピーしてください'); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).then(() => toast('コピーしました'), fail);
      else fail();
    }
  }
}

function onChange(e: Event): void {
  const t = e.target as HTMLSelectElement;
  if (t.dataset.cond === 'spotType') { ctx.s.spotType = t.value as typeof ctx.s.spotType; ctx.save(); render(); }
  if (t.dataset.cond === 'footing') { ctx.s.footing = t.value as typeof ctx.s.footing; ctx.save(); render(); }
  if (t.closest('#s-owned')) { readOwned(ctx); ctx.save(); showFt(ctx); }
  const k = t.dataset.tripin;
  if (k) {
    const tr = ctx.s.trip, v = t.value;
    if (k === 'spot' || k === 'date' || k === 'custom') { if (v) tr[k] = v; }
    else if (k === 'hours' || k === 'travel' || k === 'prep' || k === 'setup') {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) tr[k] = Math.min(n, 600);
    }
    ctx.save(); render();
  }
}

async function start(): Promise<void> {
  $('burstpath').setAttribute('d', starPath(50, 50, 50, 34, 16));
  let cat: Catalog;
  try {
    const res = await fetch('data/catalog.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    cat = (await res.json()) as Catalog;
  } catch {
    $('boot').innerHTML = '<div class="empty"><b>データを読み込めませんでした</b><p>電波のあるところで、もう一度開いてください。</p></div>';
    return;
  }
  ctx = new Ctx(cat, load());
  cat.areas.forEach((a) => (ctx.sst[a.id] = cachedSst(a.id)));
  $('boot').remove();
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('input', (e) => { if ((e.target as HTMLElement).closest('#s-owned')) onChange(e); });
  window.addEventListener('hashchange', route);
  badge();
  route();
  // 水温は開いたときに取る。取れたら描き直す。
  ctx.sst = await loadSst(cat.areas);
  render();
}

start();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => undefined));
}
