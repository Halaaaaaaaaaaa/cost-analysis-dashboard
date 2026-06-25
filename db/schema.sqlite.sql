-- 임가공 비용 분석 대시보드 — DB 스키마 (SQLite / 로컬 개발용)
-- 운영(PostgreSQL)은 schema.sql 사용. 컬럼 구성은 동일.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS upload_batch (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    file_name   TEXT    NOT NULL,
    year        INTEGER NOT NULL,
    month       INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
    row_count   INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT    NOT NULL,
    uploaded_at TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (year, month)
);

CREATE TABLE IF NOT EXISTS cost_entry (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    year        INTEGER NOT NULL,
    month       INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
    vendor      TEXT    NOT NULL,
    work_desc   TEXT,
    country     TEXT    NOT NULL,
    channel     TEXT    NOT NULL,
    cost        INTEGER NOT NULL DEFAULT 0,
    upload_id   INTEGER NOT NULL REFERENCES upload_batch(id) ON DELETE CASCADE,
    created_at  TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_cost_period  ON cost_entry (year, month);
CREATE INDEX IF NOT EXISTS idx_cost_vendor  ON cost_entry (year, month, vendor);
CREATE INDEX IF NOT EXISTS idx_cost_country ON cost_entry (year, month, country);
CREATE INDEX IF NOT EXISTS idx_cost_channel ON cost_entry (year, month, channel);

CREATE TABLE IF NOT EXISTS dimension_note (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    dim_type  TEXT NOT NULL,
    dim_name  TEXT NOT NULL,
    note      TEXT,
    UNIQUE (dim_type, dim_name)
);

CREATE TABLE IF NOT EXISTS app_user (
    email TEXT PRIMARY KEY,
    role  TEXT NOT NULL DEFAULT 'viewer'
);
