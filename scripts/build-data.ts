/**
 * data/*.csv を検査して public/data/catalog.json に書き出す。
 * まちがいが1つでもあれば終了コード1で止まる（GitHub Actions で公開を止める）。
 *   npm run data
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog, CSV_FILES, type CsvName } from '../src/lib/catalog';
import { parseTideTxt, type TideTable } from '../src/lib/tide';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = Object.fromEntries(
  CSV_FILES.map((n) => [n, readFileSync(join(root, 'data', `${n}.csv`), 'utf-8')]),
) as Record<CsvName, string>;

const { catalog, errors } = buildCatalog(files);

// 潮位表：data/tide/<地点記号>-<年>.txt（気象庁のテキストのまま）を地点ごとの JSON にまとめる
const tideDir = join(root, 'data', 'tide');
const tides: Record<string, TideTable> = {};
for (const f of existsSync(tideDir) ? readdirSync(tideDir) : []) {
  const m = /^([A-Z0-9]{2})-(\d{4})\.txt$/.exec(f);
  if (!m) { errors.push(`data/tide/${f}: 名前は <地点記号>-<年>.txt にします`); continue; }
  try {
    const t = parseTideTxt(readFileSync(join(tideDir, f), 'utf-8'), m[1]);
    const days = Object.keys(t);
    if (days.some((d) => !d.startsWith(m[2]))) errors.push(`data/tide/${f}: ${m[2]}年以外の日が入っています`);
    tides[m[1]] = { ...tides[m[1]], ...t };
  } catch (e) {
    errors.push(`data/tide/${f}: ${(e as Error).message}`);
  }
}
for (const st of catalog.tideStations) {
  if (!tides[st.code]) errors.push(`data/tide/: ${st.code}（${st.name}）の潮位表がありません`);
}
if (errors.length) {
  console.error(`data/*.csv に ${errors.length} 件のまちがいがあります:`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
const out = join(root, 'public', 'data', 'catalog.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(catalog));
mkdirSync(join(root, 'public', 'data', 'tide'), { recursive: true });
for (const [code, t] of Object.entries(tides)) {
  writeFileSync(join(root, 'public', 'data', 'tide', `${code}.json`), JSON.stringify(t));
}
console.log(
  `catalog.json を書き出しました: 魚${catalog.fish.length} 釣り方${catalog.methods.length} 規則${catalog.rules.length} ` +
  `釣り場${catalog.spots.length} 季節表${catalog.season.length} 釣果${catalog.reports.length} ` +
  `潮位表${Object.keys(tides).length}地点（${Object.values(tides).reduce((n, t) => n + Object.keys(t).length, 0)}日分）`,
);
