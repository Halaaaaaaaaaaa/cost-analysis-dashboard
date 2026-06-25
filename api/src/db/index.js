const config = require('../config');

// 백엔드 선택: postgres | sqlite(로컬 기본)
const backend = config.dbDriver === 'postgres' ? require('./pg') : require('./sqlite');
const query = backend.query;

// 부문(dim) → cost_entry 컬럼. UI 'account' = DB 'channel'
const DIM_COLUMN = { vendor: 'vendor', country: 'country', account: 'channel' };
const DIM_NOTE_TYPE = { vendor: 'vendor', country: 'country', account: 'channel' };

/** 업로드된 (연,월) 목록 */
async function getPeriods() {
  const { rows } = await query(
    'SELECT DISTINCT year, month FROM cost_entry ORDER BY year, month'
  );
  return rows.map((r) => ({ year: Number(r.year), month: Number(r.month) }));
}

/** 특정 연도의 부문별 월별 집계 → {note, rows:[{name, monthly:{m:total}, total}]} */
async function getDimensionAggregate(year, dim) {
  const colName = DIM_COLUMN[dim];
  if (!colName) throw new Error(`알 수 없는 부문: ${dim}`);

  const { rows } = await query(
    `SELECT ${colName} AS name, month, SUM(cost) AS total
       FROM cost_entry WHERE year = ?
      GROUP BY ${colName}, month`,
    [year]
  );

  const byName = new Map();
  for (const r of rows) {
    if (!byName.has(r.name)) byName.set(r.name, { name: r.name, monthly: {}, total: 0 });
    const entry = byName.get(r.name);
    const v = Number(r.total);
    entry.monthly[Number(r.month)] = v;
    entry.total += v;
  }

  const noteRes = await query(
    'SELECT dim_name, note FROM dimension_note WHERE dim_type = ?',
    [DIM_NOTE_TYPE[dim]]
  );
  const note = noteRes.rows
    .filter((n) => n.note)
    .map((n) => `${n.dim_name} : ${n.note}`)
    .join(' / ');

  const result = Array.from(byName.values()).sort((a, b) => b.total - a.total);
  return { note, rows: result };
}

/** 대시보드 전체 데이터(연도 단위) */
async function getDashboard(year) {
  const periods = await getPeriods();
  const months = periods.filter((p) => p.year === year).map((p) => p.month).sort((a, b) => a - b);
  const [vendor, country, account] = await Promise.all([
    getDimensionAggregate(year, 'vendor'),
    getDimensionAggregate(year, 'country'),
    getDimensionAggregate(year, 'account'),
  ]);
  return { year, months, vendor, country, account };
}

/** 업로드 이력 */
async function getUploads() {
  const { rows } = await query(
    `SELECT id, file_name, year, month, row_count, uploaded_by, uploaded_at
       FROM upload_batch ORDER BY year DESC, month DESC, uploaded_at DESC`
  );
  return rows;
}

module.exports = { query, getPeriods, getDashboard, getUploads, driver: config.dbDriver };
