const passport = require('passport');
const { Strategy: GoogleStrategy } = require('passport-google-oauth20');
const config = require('../config');

/** 이메일 → 역할(admin/viewer) 결정 */
function roleForEmail(email) {
  return config.adminEmails.includes((email || '').toLowerCase()) ? 'admin' : 'viewer';
}

/** 도메인 허용 여부 (allowedDomain 비어있으면 dev: 전체 허용) */
function isDomainAllowed(email) {
  if (!config.allowedDomain) return true;
  const e = (email || '').toLowerCase();
  // 명시적 허용 이메일(ALLOWED_EMAILS)은 도메인과 무관하게 통과
  if (config.allowedEmails.includes(e)) return true;
  const domain = e.split('@')[1] || '';
  return domain === config.allowedDomain.toLowerCase();
}

function buildUser(email, name) {
  return { email, name: name || email, role: roleForEmail(email) };
}

function configurePassport() {
  passport.serializeUser((user, done) => done(null, user));
  passport.deserializeUser((user, done) => done(null, user));

  if (config.google.clientId && config.google.clientSecret) {
    passport.use(new GoogleStrategy(
      {
        clientID: config.google.clientId,
        clientSecret: config.google.clientSecret,
        callbackURL: config.google.callbackUrl,
        scope: ['openid', 'email', 'profile'],
      },
      (accessToken, refreshToken, profile, done) => {
        const email = profile.emails && profile.emails[0] && profile.emails[0].value;
        if (!email) return done(null, false, { message: 'no-email' });
        if (!isDomainAllowed(email)) return done(null, false, { message: 'domain-denied' });
        return done(null, buildUser(email, profile.displayName));
      }
    ));
  }
}

module.exports = { configurePassport, roleForEmail, isDomainAllowed, buildUser };
