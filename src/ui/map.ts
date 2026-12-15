import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CATCH_NAME, type CatchLv } from '../lib/catchability';
import type { Spot } from '../lib/types';
import type { Ctx } from './ctx';
import { esc } from './dom';

/**
 * 地理院タイル（淡色地図）を Leaflet で表示し、釣り場をピンで置く。
 * 出典の明示のみで申請不要（国土地理院 測量成果の利用手続 Q&A）。
 */
const TILE = 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png';
const ATTR = '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>';

let map: L.Map | null = null;
let layer: L.LayerGroup | null = null;

function pinIcon(n: number, lv: CatchLv, on: boolean): L.DivIcon {
  return L.divIcon({
    className: `mpin ${lv}${on ? ' on' : ''}`,
    html: `<div><svg viewBox="0 0 30 38" aria-hidden="true"><path d="M15 36 L5 20 A11 11 0 1 1 25 20 Z"/><text x="15" y="19">${n}</text></svg></div>`,
    iconSize: [30, 38],
    iconAnchor: [15, 37],
  });
}

/** 釣り場の一番よい段。魚で絞っているときはその魚の段。 */
export function pinLv(ctx: Ctx, sp: Spot): CatchLv {
  const infos = ctx.catchAt(sp);
  if (ctx.s.mapFish) return infos.find((c) => c.fish.id === ctx.s.mapFish)?.lv ?? 'off';
  return infos[0]?.lv ?? 'off';
}

export function visibleSpots(ctx: Ctx): Spot[] {
  // 魚で絞ったら、その魚をいま狙える釣り場だけ残す
  return ctx.cat.spots.filter((sp) => !ctx.s.mapFish || pinLv(ctx, sp) !== 'off');
}

export function drawMap(ctx: Ctx, el: HTMLElement, onPick: (id: string) => void): void {
  if (!map) {
    map = L.map(el, { zoomControl: true, attributionControl: true, minZoom: 8, maxZoom: 17 });
    L.tileLayer(TILE, { attribution: ATTR, maxNativeZoom: 18 }).addTo(map);
    map.attributionControl.setPrefix(false);
    map.setView([34.82, 137.0], 9);
    layer = L.layerGroup().addTo(map);
  }
  layer!.clearLayers();
  const spots = visibleSpots(ctx);
  ctx.cat.spots.forEach((sp, i) => {
    if (!spots.includes(sp) || sp.lat === null || sp.lon === null) return;
    const lv = pinLv(ctx, sp);
    const m = L.marker([sp.lat, sp.lon] as [number, number], {
      icon: pinIcon(i + 1, lv, ctx.s.spot === sp.id),
      title: `${sp.name}、${CATCH_NAME[lv]}の魚あり`,
      keyboard: true,
      riseOnHover: true,
    });
    m.on('click', () => onPick(sp.id));
    m.bindTooltip(esc(sp.name), { direction: 'top', offset: [0, -34] });
    layer!.addLayer(m);
  });
  // 表示を切り替えたあとに大きさを測り直す
  requestAnimationFrame(() => map?.invalidateSize());
}

/** 位置が分からず地図に置けない釣り場 */
export function unplacedSpots(ctx: Ctx): Spot[] {
  return visibleSpots(ctx).filter((sp) => sp.lat === null || sp.lon === null);
}
