require('dotenv').config();
const path = require('path');

const rootDir = path.resolve(__dirname, '../..');           // 프로젝트 루트(dashboard/)
const databaseUrl = process.env.DATABASE_URL || '';
const isPostgres = /^postgres(ql)?:\/\//i.test(databaseUrl);

const config = {
  rootDir,
  port: parseInt(process.env.PORT || '8080', 10),
  sessionSecret: process.env.SESSION_SECRET || 'dev-insecure-secret-change-me',

  // 인증/인가
  allowedDomain: process.env.ALLOWED_DOMAIN || '',          // 예: example.com (비면 dev: 제한 없음)
  // 도메인과 무관하게 허용할 개별 이메일(소유자/백업 관리자 등). 도메인 관문을 우회한다.
  allowedEmails: (process.env.ALLOWED_EMAILS || '')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  adminEmails: (process.env.ADMIN_EMAILS || '')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),

  // Google OAuth
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    callbackUrl: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:8080/auth/google/callback',
  },

  // 개발 편의: OAuth 미설정 시 가짜 로그인 (운영에서는 false)
  devFakeAuth: process.env.DEV_FAKE_AUTH === 'true',
  devFakeEmail: process.env.DEV_FAKE_EMAIL || 'dev-admin@example.com',

  // DB: DATABASE_URL이 postgres:// 면 Postgres, 아니면 SQLite(로컬 기본, 무설정)
  dbDriver: isPostgres ? 'postgres' : 'sqlite',
  databaseUrl,
  sqlitePath: process.env.SQLITE_PATH || path.resolve(rootDir, 'data/dashboard.db'),
  schemaSqlitePath: path.resolve(rootDir, 'db/schema.sqlite.sql'),

  // 임포터(Python)
  pythonBin: process.env.PYTHON_BIN || 'python',
  importerScript: process.env.IMPORTER_SCRIPT || path.resolve(rootDir, 'importer/importer.py'),
  uploadTmpDir: process.env.UPLOAD_TMP_DIR || path.resolve(rootDir, 'data/uploads'),
};

module.exports = config;
