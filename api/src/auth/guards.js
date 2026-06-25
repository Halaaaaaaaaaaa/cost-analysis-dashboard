/** 로그인 필수 (API용: 401 반환) */
function requireAuth(req, res, next) {
  if (req.isAuthenticated && req.isAuthenticated()) return next();
  return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '로그인이 필요합니다.' } });
}

/** 관리자 권한 필수 (403 반환) — 서버 측 권한 재검증 */
function requireAdmin(req, res, next) {
  if (!(req.isAuthenticated && req.isAuthenticated())) {
    return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: '로그인이 필요합니다.' } });
  }
  if (req.user && req.user.role === 'admin') return next();
  return res.status(403).json({ error: { code: 'FORBIDDEN', message: '관리자만 가능한 작업입니다.' } });
}

/** 페이지 접근 가드: 미로그인 시 /login으로 리다이렉트 */
function requireAuthPage(req, res, next) {
  if (req.isAuthenticated && req.isAuthenticated()) return next();
  return res.redirect('/login');
}

module.exports = { requireAuth, requireAdmin, requireAuthPage };
