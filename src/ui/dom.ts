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
