const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const multer = require('multer');

const config = require('../config');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../auth/guards');

const router = express.Router();

// 업로드 임시 저장소
fs.mkdirSync(config.uploadTmpDir, { recursive: true });
const upload = multer({
  dest: config.uploadTmpDir,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.originalname.toLowerCase().endsWith('.xlsx')) return cb(null, true);
    return cb(new Error('xlsx 파일만 업로드 가능합니다.'));
  },
});

// 현재 사용자
router.get('/me', requireAuth, (req, res) => {
  res.json({ email: req.user.email, name: req.user.name, role: req.user.role });
});

// 업로드된 연·월 목록
router.get('/periods', requireAuth, async (req, res, next) => {
  try {
    res.json(await db.getPeriods());
  } catch (e) { next(e); }
});

// 대시보드 집계 (연도 단위)
router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const year = parseInt(req.query.year, 10);
    if (!year) return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'year 파라미터 필요' } });
    res.json(await db.getDashboard(year));
  } catch (e) { next(e); }
});

// 업로드 이력
router.get('/uploads', requireAuth, async (req, res, next) => {
  try {
    res.json(await db.getUploads());
  } catch (e) { next(e); }
});

// 엑셀 업로드 (관리자 전용) → Python 임포터 실행
router.post('/uploads', requireAdmin, upload.single('file'), async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ error: { code: 'NO_FILE', message: '파일이 없습니다.' } });
  }
  // 임시 경로는 ASCII(UUID)로 고정 — 경로 인코딩 이슈 회피. 한글 원본명은 별도 표시용으로 전달.
  const displayName = decodeOriginalName(req.file.originalname);
  const namedPath = path.join(config.uploadTmpDir, `${crypto.randomUUID()}.xlsx`);

  try {
    fs.renameSync(req.file.path, namedPath);

    const args = [config.importerScript, '--file', namedPath,
      '--filename', displayName, '--uploader', req.user.email];
    const child = spawn(config.pythonBin, args, {
      env: {
        ...process.env,
        DB_DRIVER: config.dbDriver,
        DATABASE_URL: config.databaseUrl,
        SQLITE_PATH: config.sqlitePath,
      },
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString(); });
    child.stderr.on('data', (d) => { stderr += d.toString(); });

    child.on('error', (err) => {
      cleanup(namedPath);
      next(new Error(`임포터 실행 실패: ${err.message}`));
    });

    child.on('close', (code) => {
      cleanup(namedPath);
      let payload;
      try {
        payload = JSON.parse(stdout.trim().split('\n').pop());
      } catch (e) {
        return res.status(500).json({
          error: { code: 'IMPORTER_OUTPUT', message: '임포터 출력 파싱 실패', detail: stderr || stdout },
        });
      }
      if (payload.status === 'ok') return res.json(payload);
      if (payload.status === 'rejected') return res.status(422).json(payload);
      return res.status(500).json({ error: { code: 'IMPORT_FAILED', message: payload.message || '적재 실패' } });
    });
  } catch (e) {
    cleanup(namedPath);
    next(e);
  }
});

function cleanup(p) {
  try { if (p && fs.existsSync(p)) fs.unlinkSync(p); } catch (_) { /* ignore */ }
}

// multipart 파일명 복원: 브라우저는 보통 UTF-8 전송(busboy는 latin1로 디코드해 전달).
// latin1→utf8 재해석이 깨지지 않으면 채택, 아니면 원본 유지 후 치환문자 제거.
function decodeOriginalName(name) {
  let out = name;
  try {
    const u = Buffer.from(name, 'latin1').toString('utf8');
    if (!u.includes('�')) out = u;
  } catch (_) { /* keep original */ }
  out = out.replace(/�/g, '').trim();
  return out || 'upload.xlsx';
}

module.exports = router;
