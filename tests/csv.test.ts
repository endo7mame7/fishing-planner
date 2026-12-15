import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';

describe('parseCsv', () => {
  it('見出しで行をオブジェクトにする', () => {
    expect(parseCsv('a,b\n1,2\n')).toEqual([{ a: '1', b: '2' }]);
  });
  it('ダブルクォートの中のカンマ・改行・二重クォートを扱う', () => {
    const rows = parseCsv('a,b\r\n"x,y","he said ""hi""\nok"\r\n');
    expect(rows).toEqual([{ a: 'x,y', b: 'he said "hi"\nok' }]);
  });
  it('空行と BOM を読み飛ばす', () => {
    expect(parseCsv('﻿a\n1\n\n2')).toEqual([{ a: '1' }, { a: '2' }]);
  });
  it('見出しより多い欄を __extra に残す', () => {
    expect(parseCsv('a\n1,2')[0].__extra).toBe('2');
  });
});
