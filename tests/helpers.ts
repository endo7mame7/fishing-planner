import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCatalog, CSV_FILES, type CsvName } from '../src/lib/catalog';

export function realFiles(): Record<CsvName, string> {
  return Object.fromEntries(
    CSV_FILES.map((n) => [n, readFileSync(join(__dirname, '..', 'data', `${n}.csv`), 'utf-8')]),
  ) as Record<CsvName, string>;
}

export function realCatalog() {
  const { catalog, errors } = buildCatalog(realFiles(), '2026-12-15T00:00:00Z');
  if (errors.length) throw new Error(errors.join('\n'));
  return catalog;
}
