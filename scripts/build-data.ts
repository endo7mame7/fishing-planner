/**
 * data/*.csv を検査して public/data/catalog.json に書き出す。
 * まちがいが1つでもあれば終了コード1で止まる（GitHub Actions で公開を止める）。
 *   npm run data
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog, CSV_FILES, type CsvName } from '../src/lib/catalog';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const files = Object.fromEntries(
  CSV_FILES.map((n) => [n, readFileSync(join(root, 'data', `${n}.csv`), 'utf-8')]),
) as Record<CsvName, string>;

const { catalog, errors } = buildCatalog(files);
if (errors.length) {
  console.error(`data/*.csv に ${errors.length} 件のまちがいがあります:`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
const out = join(root, 'public', 'data', 'catalog.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(catalog));
console.log(
  `catalog.json を書き出しました: 魚${catalog.fish.length} 釣り方${catalog.methods.length} 規則${catalog.rules.length} ` +
  `釣り場${catalog.spots.length} 季節表${catalog.season.length} 釣果${catalog.reports.length}`,
);
