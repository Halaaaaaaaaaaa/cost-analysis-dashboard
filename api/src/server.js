const path = require('path');
const express = require('express');
const session = require('express-session');
const passport = require('passport');

const config = require('./config');
const { configurePassport } = require('./auth');
const { requireAuthPage, requireAdmin } = require('./auth/guards');
const authRoutes = require('./routes/auth');
const apiRoutes = require('./routes/api');

const app = express();
const FRONTEND_DIR = path.resolve(__dirname, '../../frontend');

app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 8, // 8시간
  },
}));

configurePassport();
app.use(passport.initialize());
app.use(passport.session());

// --- 라우트 ---
app.use('/auth', authRoutes);
app.use('/api', apiRoutes);

// --- 페이지 (정적) ---
// 로그인/거부 페이지는 공개
app.get('/login', (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'login.html')));
app.get('/denied', (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'denied.html')));

// 업로드 페이지는 관리자만
app.get('/upload', requireAdmin, (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'upload.html')));

// 대시보드(루트) 및 정적 자원은 로그인 필요
app.get('/', requireAuthPage, (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'index.html')));
app.use('/assets', requireAuthPage, express.static(path.join(FRONTEND_DIR, 'assets')));

// 헬스체크
app.get('/healthz', (req, res) => res.json({ ok: true }));

// 에러 핸들러
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[ERROR]', err);
  res.status(500).json({ error: { code: 'INTERNAL', message: err.message || '서버 오류' } });
});

app.listen(config.port, () => {
  console.log(`▶ Dashboard API listening on :${config.port}`);
  if (config.devFakeAuth) console.log('  ⚠ DEV_FAKE_AUTH 활성화 — 운영 환경에서는 비활성화하세요.');
  if (config.dbDriver === 'sqlite') console.log(`  • DB: SQLite (${config.sqlitePath})`);
  else console.log('  • DB: PostgreSQL');
});
