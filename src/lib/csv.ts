/**
 * RFC 4180 に沿った小さなCSVパーサ。ダブルクォートで囲んだ欄の中のカンマ・改行・
 * 二重のダブルクォートを扱う。1行目を見出しとして、行ごとのオブジェクトを返す。
 */
export function parseCsv(text: string): Record<string, string>[] {
  const rows = parseRows(text.replace(/^﻿/, ''));
  if (rows.length === 0) return [];
  const head = rows[0].map((h) => h.trim());
  const out: Record<string, string>[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (r.length === 1 && r[0].trim() === '') continue; // 空行
    const o: Record<string, string> = {};
    head.forEach((h, j) => {
      o[h] = (r[j] ?? '').trim();
    });
    // 見出しより多い欄は検査で見つけられるように残す
    if (r.length > head.length) o.__extra = r.slice(head.length).join(',');
    out.push(o);
  }
  return out;
}

function parseRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
      continue;
    }
    if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
