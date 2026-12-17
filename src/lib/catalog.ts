import { parseCsv } from './csv';
import { goToG } from './units';
import type { CarryRule, CarryWhen, GoRule } from './plan';
import type {
  TideStation, Area, Catalog, Fish, GearRule, Group, Item, Method, Report, RuleOp, SeasonRow, Source, Spot, SpotType,
} from './types';

export const CSV_FILES = [
  'sources', 'fish', 'methods', 'gear_rules', 'areas', 'spots', 'season', 'reports',
  'tide_stations', 'go_rules', 'carry',
] as const;
export type CsvName = (typeof CSV_FILES)[number];

const GROUPS: Group[] = ['iso', 'nage', 'light', 'lure'];
const ITEMS: Item[] = ['rod', 'reel', 'weight', 'line'];
const OPS: RuleOp[] = ['base', 'shift', 'cap'];
const SPOT_TYPES: SpotType[] = ['breakwater', 'facility', 'surf', 'rocky'];
const WHEN_KEYS: Record<string, string[]> = {
  footing: ['low', 'high'],
  spot_type: SPOT_TYPES,
  user: ['kids'],
};
const ITEM_UNIT: Record<Item, string[]> = { rod: ['m'], reel: ['番'], weight: ['号', 'g'], line: ['号'] };

export interface BuildResult {
  catalog: Catalog;
  errors: string[];
}

/**
 * data/*.csv の中身から、アプリが読むカタログを組み立てる。
 * 形や参照のまちがいは errors に集め、1つでもあれば公開しない（ビルドを止める）。
 */
export function buildCatalog(files: Record<CsvName, string>, builtAt = new Date().toISOString()): BuildResult {
  const errors: string[] = [];
  const t = (name: CsvName) => parseCsv(files[name] ?? '');

  const err = (file: string, line: number, msg: string) => errors.push(`${file}.csv ${line}行目: ${msg}`);
  const num = (file: string, line: number, col: string, v: string, opt = false): number | undefined => {
    if (v === '') {
      if (!opt) err(file, line, `${col} が空です`);
      return undefined;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) {
      err(file, line, `${col} が数ではありません（${v}）`);
      return undefined;
    }
    return n;
  };
  const list = (v: string) => (v ? v.split('|').map((s) => s.trim()).filter(Boolean) : []);
  const uniq = (file: string, rows: { id: string }[]) => {
    const seen = new Set<string>();
    rows.forEach((r, i) => {
      if (!r.id) err(file, i + 2, 'id が空です');
      else if (seen.has(r.id)) err(file, i + 2, `id ${r.id} が重複しています`);
      seen.add(r.id);
    });
  };
  const extra = (file: string, rows: Record<string, string>[]) =>
    rows.forEach((r, i) => r.__extra !== undefined && err(file, i + 2, '見出しより欄が多いです（カンマを含む値は "" で囲む）'));

  // 出典
  const srcRows = t('sources');
  extra('sources', srcRows);
  const sources: Source[] = srcRows.map((r) => ({ id: r.id, name: r.name, url: r.url }));
  uniq('sources', sources);
  sources.forEach((s, i) => !/^https?:\/\//.test(s.url) && err('sources', i + 2, `url が http(s) で始まっていません`));
  const srcIds = new Set(sources.map((s) => s.id));
  const checkSrc = (file: string, line: number, ids: string[]) =>
    ids.forEach((id) => !srcIds.has(id) && err(file, line, `出典 ${id} が sources.csv にありません`));

  // 魚
  const fishRows = t('fish');
  extra('fish', fishRows);
  const fish: Fish[] = fishRows.map((r, i) => ({
    id: r.id,
    name: r.name,
    en: r.en,
    tempLo: num('fish', i + 2, 'temp_lo', r.temp_lo) ?? 0,
    tempHi: num('fish', i + 2, 'temp_hi', r.temp_hi) ?? 0,
    shape: num('fish', i + 2, 'shape', r.shape) ?? 1,
    verified: r.verified === '1',
    note: r.note ?? '',
    methods: [],
  }));
  uniq('fish', fish);
  fish.forEach((f, i) => f.tempLo > f.tempHi && err('fish', i + 2, '適水温の下限が上限より大きいです'));
  const fishById = new Map(fish.map((f) => [f.id, f]));

  // 釣り方
  const mRows = t('methods');
  extra('methods', mRows);
  const methods: Method[] = mRows.map((r, i) => {
    const line = i + 2;
    if (!fishById.has(r.fish)) err('methods', line, `魚 ${r.fish} が fish.csv にありません`);
    if (!GROUPS.includes(r.group as Group)) err('methods', line, `group ${r.group} は ${GROUPS.join('/')} のどれかにします`);
    const alt = list(r.alt_groups);
    alt.forEach((g) => !GROUPS.includes(g as Group) && err('methods', line, `alt_groups の ${g} が不正です`));
    if (r.weight_unit !== '号' && r.weight_unit !== 'g') err('methods', line, 'weight_unit は 号 か g にします');
    const src = list(r.sources);
    checkSrc('methods', line, src);
    return {
      id: r.id,
      fish: r.fish,
      name: r.name,
      group: r.group as Group,
      altGroups: alt as Group[],
      beginner: r.beginner === '1',
      rodType: r.rod_type,
      weightUnit: r.weight_unit as '号' | 'g',
      weightLabel: r.weight_label,
      lineType: r.line_type,
      lineM: num('methods', line, 'line_m', r.line_m) ?? 0,
      leader: r.leader,
      leaderNeeded: r.leader_needed === '1',
      rig: r.rig,
      extras: list(r.extras),
      sources: src,
      memo: r.memo ?? '',
      unverified: list(r.unverified),
    };
  });
  uniq('methods', methods);
  methods.forEach((m) => fishById.get(m.fish)?.methods.push(m.id));
  fish.forEach((f, i) => f.methods.length === 0 && err('fish', i + 2, `${f.name} に釣り方が1つもありません`));
  const methodIds = new Set(methods.map((m) => m.id));

  // ギア規則
  const gRows = t('gear_rules');
  extra('gear_rules', gRows);
  const rules: GearRule[] = [];
  gRows.forEach((r, i) => {
    const line = i + 2;
    const file = 'gear_rules';
    if (!methodIds.has(r.method)) err(file, line, `釣り方 ${r.method} が methods.csv にありません`);
    if (!ITEMS.includes(r.item as Item)) return err(file, line, `item ${r.item} は ${ITEMS.join('/')} のどれかにします`);
    if (!OPS.includes(r.op as RuleOp)) return err(file, line, `op ${r.op} は ${OPS.join('/')} のどれかにします`);
    const item = r.item as Item;
    if (!ITEM_UNIT[item].includes(r.unit)) err(file, line, `${item} の unit は ${ITEM_UNIT[item].join('/')} にします`);
    const when: Record<string, string> = {};
    for (const part of list(r.when.replace(/&/g, '|'))) {
      const [k, v] = part.split('=');
      if (!WHEN_KEYS[k] || !WHEN_KEYS[k].includes(v)) err(file, line, `when の ${part} が不正です`);
      else when[k] = v;
    }
    const conv = (v: number | undefined) => (v === undefined ? undefined : item === 'weight' && r.unit === '号' ? goToG(v) : v);
    const src = list(r.sources);
    checkSrc(file, line, src);
    const rule: GearRule = {
      method: r.method,
      item,
      when,
      op: r.op as RuleOp,
      recStatus: r.rec_status === 'source' ? 'source' : 'tentative',
      reason: r.reason,
      sources: src,
    };
    if (r.rec_status !== 'source' && r.rec_status !== 'tentative') err(file, line, 'rec_status は source か tentative にします');
    if (r.rec_status === 'source' && src.length === 0) err(file, line, 'rec_status が source なのに出典がありません');
    if (rule.op === 'base') {
      if (Object.keys(when).length) err(file, line, 'base の規則に when は付けられません');
      const a0 = conv(num(file, line, 'acc_lo', r.acc_lo)), a1 = conv(num(file, line, 'acc_hi', r.acc_hi));
      const r0 = conv(num(file, line, 'rec_lo', r.rec_lo)), r1 = conv(num(file, line, 'rec_hi', r.rec_hi));
      if ([a0, a1, r0, r1].some((v) => v === undefined)) return;
      rule.acc = [a0!, a1!];
      rule.rec = [r0!, r1!];
      if (a0! > a1! || r0! > r1!) err(file, line, '下限が上限より大きいです');
      if (r0! < a0! - 1e-9 || r1! > a1! + 1e-9) err(file, line, 'おすすめの範囲が使える範囲からはみ出しています');
    } else if (rule.op === 'shift') {
      const d0 = conv(num(file, line, 'rec_lo', r.rec_lo)), d1 = conv(num(file, line, 'rec_hi', r.rec_hi));
      if (d0 === undefined || d1 === undefined) return;
      rule.shift = [d0, d1];
    } else {
      const c = conv(num(file, line, 'rec_hi', r.rec_hi));
      if (c === undefined) return;
      rule.cap = c;
    }
    rules.push(rule);
  });
  for (const m of methods) {
    for (const it of ITEMS) {
      const n = rules.filter((r) => r.method === m.id && r.item === it && r.op === 'base').length;
      if (n !== 1) errors.push(`gear_rules.csv: ${m.id} の ${it} の base 規則が ${n} 件です（1件にします）`);
    }
  }

  // 潮位表の地点
  const tsRows = t('tide_stations');
  extra('tide_stations', tsRows);
  const tideStations: TideStation[] = tsRows.map((r, i) => ({
    code: r.code, name: r.name,
    lat: num('tide_stations', i + 2, 'lat', r.lat) ?? 0,
    lon: num('tide_stations', i + 2, 'lon', r.lon) ?? 0,
  }));
  uniq('tide_stations', tideStations.map((x) => ({ id: x.code })));
  tideStations.forEach((x, i) => !/^[A-Z0-9]{2}$/.test(x.code) && err('tide_stations', i + 2, 'code は英数字2文字にします'));
  const tideCodes = new Set(tideStations.map((x) => x.code));

  // エリア・釣り場
  const aRows = t('areas');
  extra('areas', aRows);
  const areas: Area[] = aRows.map((r, i) => ({
    id: r.id,
    name: r.name,
    sub: r.sub,
    sstLat: num('areas', i + 2, 'sst_lat', r.sst_lat) ?? 0,
    sstLon: num('areas', i + 2, 'sst_lon', r.sst_lon) ?? 0,
    tideStation: r.tide_station ?? '',
  }));
  uniq('areas', areas);
  areas.forEach((a, i) => !tideCodes.has(a.tideStation) && err('areas', i + 2, `潮位表の地点 ${a.tideStation} が tide_stations.csv にありません`));
  const areaIds = new Set(areas.map((a) => a.id));

  const sRows = t('spots');
  extra('spots', sRows);
  const spots: Spot[] = sRows.map((r, i) => {
    const line = i + 2;
    if (!areaIds.has(r.area)) err('spots', line, `エリア ${r.area} が areas.csv にありません`);
    if (!SPOT_TYPES.includes(r.type as SpotType)) err('spots', line, `type は ${SPOT_TYPES.join('/')} のどれかにします`);
    if (r.footing && r.footing !== 'low' && r.footing !== 'high') err('spots', line, 'footing は low か high か空にします');
    const lat = num('spots', line, 'lat', r.lat, true) ?? null;
    const lon = num('spots', line, 'lon', r.lon, true) ?? null;
    const coord = (r.coord ?? '') as Spot['coord'];
    if (!['verified', 'approx', ''].includes(coord)) err('spots', line, 'coord は verified か approx か空にします');
    if ((lat === null) !== (lon === null)) err('spots', line, 'lat と lon は両方入れるか両方空にします');
    if (lat !== null && !coord) err('spots', line, '位置を入れたら coord（verified か approx）も入れます');
    if (lat === null && coord) err('spots', line, '位置が空なのに coord が入っています');
    // 愛知県の海のまわりに収まっているか（ざっくり）
    if (lat !== null && lon !== null && (lat < 34.4 || lat > 35.3 || lon < 136.6 || lon > 137.5)) {
      err('spots', line, '位置が愛知県の海の範囲から外れています');
    }
    if (!['unverified', 'ok', 'closed'].includes(r.access)) err('spots', line, 'access は unverified か ok か closed にします');
    if (r.checked_at && !/^\d{4}-\d{2}-\d{2}$/.test(r.checked_at)) err('spots', line, 'checked_at は YYYY-MM-DD にします');
    return {
      id: r.id, name: r.name, area: r.area, lat, lon, coord,
      type: r.type as SpotType,
      footing: (r.footing ?? '') as Spot['footing'],
      fence: r.fence ?? '', toilet: r.toilet ?? '', parking: r.parking ?? '', kids: r.kids ?? '',
      hours: r.hours ?? '', rules: r.rules ?? '', catchUrl: r.catch_url ?? '',
      checkedAt: r.checked_at ?? '', source: r.source ?? '',
      access: r.access as Spot['access'], note: r.note ?? '',
    };
  });
  uniq('spots', spots);
  const spotIds = new Set(spots.map((s) => s.id));

  // 季節表
  const seRows = t('season');
  extra('season', seRows);
  const seen = new Set<string>();
  const season: SeasonRow[] = seRows.map((r, i) => {
    const line = i + 2;
    if (!areaIds.has(r.area)) err('season', line, `エリア ${r.area} がありません`);
    if (!fishById.has(r.fish)) err('season', line, `魚 ${r.fish} がありません`);
    const key = `${r.area}/${r.fish}`;
    if (seen.has(key)) err('season', line, `${key} が重複しています`);
    seen.add(key);
    const months = Array.from({ length: 12 }, (_, m) => {
      const v = num('season', line, `m${m + 1}`, r[`m${m + 1}`]) ?? 0;
      if (![0, 1, 2, 3].includes(v)) err('season', line, `m${m + 1} は 0〜3 にします`);
      return v;
    });
    return { area: r.area, fish: r.fish, months, note: r.note ?? '' };
  });
  for (const a of areas) for (const f of fish) {
    if (!seen.has(`${a.id}/${f.id}`)) errors.push(`season.csv: ${a.id} × ${f.id} の行がありません`);
  }

  // 釣果の情報
  const rRows = t('reports');
  extra('reports', rRows);
  const reports: Report[] = rRows.map((r, i) => {
    const line = i + 2;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) err('reports', line, 'date は YYYY-MM-DD にします');
    if (!spotIds.has(r.spot)) err('reports', line, `釣り場 ${r.spot} がありません`);
    if (!fishById.has(r.fish)) err('reports', line, `魚 ${r.fish} がありません`);
    return { date: r.date, spot: r.spot, fish: r.fish, sourceName: r.source_name ?? '', url: r.url ?? '' };
  });

  // 行く・行かないの目安
  const GO_KEYS: GoRule['key'][] = ['wind', 'gust', 'wave', 'rain_prob', 'rain', 'temp'];
  const goRows = t('go_rules');
  extra('go_rules', goRows);
  const goRules: GoRule[] = goRows.map((r, i) => {
    const line = i + 2, f = 'go_rules';
    if (!GO_KEYS.includes(r.key as GoRule['key'])) err(f, line, `key は ${GO_KEYS.join('/')} のどれかにします`);
    if (r.dir !== 'above' && r.dir !== 'below') err(f, line, 'dir は above か below にします');
    const g: GoRule = {
      key: r.key as GoRule['key'], label: r.label, unit: r.unit, dir: r.dir as GoRule['dir'],
      caution: num(f, line, 'caution', r.caution, true) ?? null,
      stop: num(f, line, 'stop', r.stop, true) ?? null,
      kidsStop: num(f, line, 'kids_stop', r.kids_stop, true) ?? null,
      note: r.note ?? '',
    };
    if (g.caution === null && g.stop === null) err(f, line, 'caution と stop の少なくとも一方を入れます');
    const worse = (a: number | null, b: number | null) => a !== null && b !== null && (g.dir === 'above' ? a > b : a < b);
    if (worse(g.caution, g.stop)) err(f, line, 'caution が stop より厳しくありません（順番が逆です）');
    if (worse(g.kidsStop, g.stop)) err(f, line, 'kids_stop は stop と同じか、より厳しくします');
    return g;
  });
  uniq('go_rules', goRules.map((g) => ({ id: g.key })));

  // 持ち物
  const WHENS: CarryWhen[] = ['always', 'kids', 'rain', 'cold', 'hot', 'night', 'high'];
  const cRows = t('carry');
  extra('carry', cRows);
  const carry: CarryRule[] = cRows.map((r, i) => {
    if (!r.item) err('carry', i + 2, 'item が空です');
    if (!WHENS.includes(r.when as CarryWhen)) err('carry', i + 2, `when は ${WHENS.join('/')} のどれかにします`);
    return { item: r.item, when: r.when as CarryWhen, note: r.note ?? '' };
  });
  uniq('carry', carry.map((c) => ({ id: `${c.when}/${c.item}` })));

  return {
    catalog: { builtAt, sources, fish, methods, rules, areas, spots, season, reports, tideStations, goRules, carry },
    errors,
  };
}
