import { CATCH_NAME, type CatchLv } from '../lib/catchability';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

const FISHPATH = [
  '',
  'M4 22 C14 10 34 8 50 18 L60 12 L58 22 L60 32 L50 26 C34 36 14 34 4 22 Z',
  'M4 22 C10 8 32 6 48 16 L60 8 L56 22 L60 36 L48 28 C32 38 10 36 4 22 Z M18 10 L30 4 L40 10 Z',
  'M4 24 C8 8 30 6 46 16 L58 10 L56 24 L58 36 L46 30 C30 40 8 38 4 24 Z M12 12 L18 2 L24 10 L30 2 L36 12 Z',
  'M2 22 C14 14 36 12 52 18 L62 12 L60 22 L62 32 L52 26 C36 32 14 30 2 22 Z',
  'M2 22 C14 8 36 8 50 18 L62 8 L58 22 L62 36 L50 26 C36 36 14 36 2 22 Z M22 10 L34 2 L42 12 Z',
  'M4 26 C6 12 24 10 44 18 L58 14 L56 26 L58 36 L44 32 C24 38 6 36 4 26 Z M10 14 C12 8 18 8 20 14 Z',
  // 7 サバ：細長く、尾の手前に小さなひれ
  'M2 22 C12 12 34 10 50 19 L62 11 L59 22 L62 33 L50 25 C34 34 12 32 2 22 Z M42 14 L45 10 L47 16 Z M42 30 L45 34 L47 28 Z',
  // 8 イワシ：小さく細い
  'M8 22 C16 16 32 15 46 20 L56 14 L54 22 L56 30 L46 24 C32 29 16 28 8 22 Z',
  // 9 アオリイカ：左が胴とひれ、右が足
  'M2 22 L10 12 L14 16 C22 12 34 13 42 18 L42 26 C34 31 22 32 14 28 L10 32 Z M42 18 L62 13 L47 21 L62 22 L47 23 L62 31 L42 26 Z',
  // 10 クロダイ：体高があり、背びれが大きい
  'M4 22 C8 6 30 4 46 15 L60 8 L56 22 L60 36 L46 29 C30 40 8 38 4 22 Z M14 9 L22 2 L44 12 Z',
  // 11 タチウオ：帯のように長い
  'M2 20 C10 14 18 15 24 18 C34 22 46 22 62 17 L62 21 C46 27 34 28 24 25 C16 23 10 25 2 24 Z',
  // 12 カレイ：平たい楕円
  'M4 22 C4 6 40 4 48 17 L58 11 L56 22 L58 33 L48 27 C40 40 4 38 4 22 Z',
];
export const fishSvg = (shape: number) =>
  `<svg class="ill" viewBox="0 0 64 44" aria-hidden="true"><path d="${FISHPATH[shape] ?? FISHPATH[1]}"/></svg>`;

export function starPath(cx: number, cy: number, ro: number, ri: number, n: number): string {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro, a = (Math.PI * i) / n - Math.PI / 2;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}Z`;
}

export const lvChip = (lv: CatchLv, label = CATCH_NAME[lv]) =>
  `<span class="chip lv-${lv}">${lv === 'hit' ? '<span class="dot"></span>' : ''}<span>${esc(label)}</span></span>`;

let toastT: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string): void {
  const t = $('toast');
  (t.firstElementChild as HTMLElement).textContent = msg;
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), 2600);
}

export const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
