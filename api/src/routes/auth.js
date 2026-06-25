const express = require('express');
const passport = require('passport');
const config = require('../config');
const { isDomainAllowed, buildUser } = require('../auth');

const router = express.Router();

// Google 로그인 시작
router.get('/google', (req, res, next) => {
  if (!config.google.clientId) {
    return res.status(503).send('Google OAuth 미설정 (GOOGLE_CLIENT_ID 필요). 개발 시 DEV_FAKE_AUTH 사용.');
  }
  return passport.authenticate('google', { scope: ['openid', 'email', 'profile'] })(req, res, next);
});

// Google 콜백
router.get('/google/callback',
  passport.authenticate('google', { failureRedirect: '/denied' }),
  (req, res) => res.redirect('/'));

// 개발용 가짜 로그인 (DEV_FAKE_AUTH=true 일 때만)
router.post('/dev-login', (req, res) => {
  if (!config.devFakeAuth) return res.status(404).end();
  const email = config.devFakeEmail;
  if (!isDomainAllowed(email)) return res.redirect('/denied');
  req.login(buildUser(email, 'Dev User'), (err) => {
    if (err) return res.status(500).json({ error: { code: 'LOGIN_FAILED', message: String(err) } });
    return res.redirect('/');
  });
});

router.post('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.session.destroy(() => res.redirect('/login'));
  });
});

module.exports = router;
