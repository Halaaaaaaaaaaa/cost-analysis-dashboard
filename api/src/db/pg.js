// PostgreSQL 백엔드 (운영). DATABASE_URL=postgres://... 일 때 사용.
const { Pool } = require('pg');
const config = require('../config');

const pool = new Pool({ connectionString: config.databaseUrl });

// 공통 인터페이스: ?-플레이스홀더를 $1..$n 으로 변환
function query(sql, params = []) {
  let i = 0;
  const text = sql.replace(/\?/g, () => `$${++i}`);
  return pool.query(text, params);
}

module.exports = { query, pool };
