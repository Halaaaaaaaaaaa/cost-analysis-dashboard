// SQLite 백엔드 (Node 내장 node:sqlite). 로컬 개발용 — 추가 설치 불필요.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');

fs.mkdirSync(path.dirname(config.sqlitePath), { recursive: true });

const db = new DatabaseSync(config.sqlitePath);
db.exec('PRAGMA journal_mode = WAL');   // 동시 읽기/쓰기 안정성 (업로드와 조회 동시)
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(config.schemaSqlitePath, 'utf8'));

// ?-플레이스홀더 통일. SELECT는 {rows}, 그 외는 실행 결과.
function query(sql, params = []) {
  const stmt = db.prepare(sql);
  if (/^\s*select/i.test(sql)) return { rows: stmt.all(...params) };
  const info = stmt.run(...params);
  return { rows: [], info };
}

module.exports = { query, raw: db };
