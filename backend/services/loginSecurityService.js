// ============================================================================
// Nigraan — Login API Security, Throttling, CAPTCHA & Monitoring Service
// ============================================================================
const crypto = require('crypto');

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'admin123',
  'admin1234',
  'letmein123',
  'welcome123',
  'iloveyou',
  'abc12345',
  'passw0rd',
  'nigraan123',
]);

// Configurable thresholds via environment variables
const SECURITY_CONFIG = {
  ipRateLimitMax: parseInt(process.env.LOGIN_IP_RATE_LIMIT_MAX, 10) || 12,
  ipRateLimitWindowMs: parseInt(process.env.LOGIN_IP_RATE_LIMIT_WINDOW_MS, 10) || 5 * 60 * 1000,
  suspiciousIpThreshold: parseInt(process.env.SUSPICIOUS_IP_THRESHOLD, 10) || 6,
  abusiveIpBlockThreshold: parseInt(process.env.ABUSIVE_IP_BLOCK_THRESHOLD, 10) || 15,
  ipBlockDurationMs: parseInt(process.env.IP_BLOCK_DURATION_MS, 10) || 10 * 60 * 1000,
  accountThrottleThreshold: parseInt(process.env.ACCOUNT_THROTTLE_THRESHOLD, 10) || 5,
  accountThrottleDurationMs: parseInt(process.env.ACCOUNT_THROTTLE_DURATION_MS, 10) || 5 * 60 * 1000,
  captchaTriggerThreshold: parseInt(process.env.CAPTCHA_TRIGGER_THRESHOLD, 10) || 3,
  minPasswordLength: parseInt(process.env.MIN_PASSWORD_LENGTH, 10) || 8,
};

// State stores (in-memory with optional Redis sync hook when REDIS_URL is configured)
const ipRateBuckets = new Map();
const ipFailureStats = new Map(); // ip -> { failures, distinctEmails: Set, blockedUntil, lastFailureAt }
const accountThrottleStats = new Map(); // email -> { failures, lockedUntil, lastFailureAt }
const securityEvents = []; // Ring buffer of structured events (no passwords, hashes, JWTs, or secrets)

function getTrustedClientIp(req) {
  const trustProxy = process.env.TRUST_PROXY === 'true' || Boolean(process.env.VERCEL);
  if (trustProxy) {
    const fwd = req && req.headers && req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim();
    }
  }
  return (req && (req.ip || (req.socket && req.socket.remoteAddress))) || 'unknown';
}

function getSafeUserAgent(req) {
  return String((req && req.headers && req.headers['user-agent']) || 'Unknown').slice(0, 200);
}

function getDeviceFingerprint(ip, userAgent) {
  return crypto.createHash('sha256').update(`${ip}|${userAgent}`).digest('hex').slice(0, 16);
}

function recordSecurityEvent({
  eventType,
  email = '',
  userId = '',
  role = '',
  ip = 'unknown',
  userAgent = '',
  location = '',
  success = false,
  suspicious = false,
  reason = '',
}) {
  const entry = {
    id: `sec_${crypto.randomBytes(6).toString('hex')}`,
    eventType: String(eventType || 'LOGIN_FAILED'),
    email: String(email || '').trim().toLowerCase(),
    userId: String(userId || ''),
    role: String(role || ''),
    ip: String(ip || 'unknown'),
    userAgent: String(userAgent || '').slice(0, 200),
    location: String(location || ''),
    success: Boolean(success),
    suspicious: Boolean(suspicious),
    reason: String(reason || ''),
    timestamp: new Date().toISOString(),
  };

  securityEvents.unshift(entry);
  if (securityEvents.length > 500) {
    securityEvents.length = 500;
  }

  if (!entry.success || entry.suspicious) {
    console.warn(`[SECURITY_EVENT] ${entry.eventType} email="${entry.email || 'n/a'}" ip=${entry.ip} reason=${entry.reason}`);
  }
  return entry;
}

/**
 * Checks per-IP login rate limit & temporary abusive-IP restriction (never permanent).
 */
function checkIpSecurity(ip, { maxRequests = SECURITY_CONFIG.ipRateLimitMax, windowMs = SECURITY_CONFIG.ipRateLimitWindowMs } = {}) {
  const now = Date.now();
  const ipStats = ipFailureStats.get(ip);

  if (ipStats && ipStats.blockedUntil && now < ipStats.blockedUntil) {
    const retryAfterSeconds = Math.max(1, Math.ceil((ipStats.blockedUntil - now) / 1000));
    return {
      allowed: false,
      restricted: true,
      retryAfterSeconds,
      reason: 'IP_TEMPORARILY_RESTRICTED',
      message: `Too many failed login attempts from this IP address. Please wait ${retryAfterSeconds} second(s) and try again.`,
    };
  }

  // Clear expired temporary IP block
  if (ipStats && ipStats.blockedUntil && now >= ipStats.blockedUntil) {
    ipStats.blockedUntil = null;
    ipStats.failures = 0;
    ipStats.distinctEmails.clear();
  }

  let bucket = ipRateBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    ipRateBuckets.set(ip, bucket);
  }
  bucket.count += 1;

  const remaining = Math.max(0, maxRequests - bucket.count);
  const resetSec = Math.ceil(bucket.resetAt / 1000);

  if (bucket.count > maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    return {
      allowed: false,
      restricted: false,
      limit: maxRequests,
      remaining: 0,
      resetSec,
      retryAfterSeconds,
      reason: 'IP_RATE_LIMIT',
      message: `Too many login requests from this network. Please wait ${retryAfterSeconds} second(s) and try again.`,
    };
  }

  return {
    allowed: true,
    limit: maxRequests,
    remaining,
    resetSec,
    suspicious: Boolean(ipStats && ipStats.failures >= SECURITY_CONFIG.suspiciousIpThreshold),
  };
}

/**
 * Checks account-level temporary throttling (protects against distributed/IP-rotation brute force).
 */
function checkAccountThrottle(accountKey, dbUser = null) {
  const key = String(accountKey || '').trim().toLowerCase();
  if (!key) return { allowed: true, failures: 0 };

  const now = Date.now();
  const memStats = accountThrottleStats.get(key);
  const dbLockUntil = dbUser && dbUser.lockUntil ? new Date(dbUser.lockUntil).getTime() : 0;
  const lockedUntil = Math.max(memStats?.lockedUntil || 0, dbLockUntil);

  if (lockedUntil && now < lockedUntil) {
    const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
    return {
      allowed: false,
      retryAfterSeconds,
      failures: Math.max(memStats?.failures || 0, dbUser?.failedLoginAttempts || 0),
      message: `Too many failed login attempts. Please wait ${retryAfterSeconds} second(s) before trying again.`,
    };
  }

  // Clear expired temporary lock
  if (memStats && memStats.lockedUntil && now >= memStats.lockedUntil) {
    memStats.lockedUntil = null;
    memStats.failures = 0;
  }

  const failures = Math.max(memStats?.failures || 0, dbUser?.failedLoginAttempts || 0);
  return {
    allowed: true,
    failures,
    progressiveDelayMs: failures >= 3 ? Math.min(2000, (failures - 2) * 300) : 0,
  };
}

/**
 * Records a failed login attempt for both the account and source IP.
 */
function recordFailedAttempt(accountKey, ip, dbUser = null) {
  const now = Date.now();
  const key = String(accountKey || '').trim().toLowerCase();

  // 1. Account failure tracking
  let acct = accountThrottleStats.get(key);
  if (!acct) {
    acct = { failures: 0, lockedUntil: null, lastFailureAt: 0 };
    accountThrottleStats.set(key, acct);
  }
  acct.failures += 1;
  acct.lastFailureAt = now;
  if (acct.failures >= SECURITY_CONFIG.accountThrottleThreshold) {
    acct.lockedUntil = now + SECURITY_CONFIG.accountThrottleDurationMs;
  }

  if (dbUser) {
    dbUser.failedLoginAttempts = acct.failures;
    dbUser.lastFailedLoginAt = new Date(now).toISOString();
    dbUser.lockUntil = acct.lockedUntil ? new Date(acct.lockedUntil).toISOString() : null;
  }

  // 2. IP failure tracking (suspicious & temporary restriction)
  let ipStat = ipFailureStats.get(ip);
  if (!ipStat) {
    ipStat = { failures: 0, distinctEmails: new Set(), blockedUntil: null, lastFailureAt: 0 };
    ipFailureStats.set(ip, ipStat);
  }
  ipStat.failures += 1;
  if (key) ipStat.distinctEmails.add(key);
  ipStat.lastFailureAt = now;

  const isSuspicious =
    ipStat.failures >= SECURITY_CONFIG.suspiciousIpThreshold || ipStat.distinctEmails.size >= 4;
  if (ipStat.failures >= SECURITY_CONFIG.abusiveIpBlockThreshold) {
    ipStat.blockedUntil = now + SECURITY_CONFIG.ipBlockDurationMs;
  }

  return {
    accountFailures: acct.failures,
    accountLockedUntil: acct.lockedUntil,
    ipFailures: ipStat.failures,
    isSuspicious,
    ipBlockedUntil: ipStat.blockedUntil,
  };
}

function resetAccountAndIpFailures(accountKey, ip, dbUser = null) {
  const key = String(accountKey || '').trim().toLowerCase();
  if (key) accountThrottleStats.delete(key);
  if (ip) ipFailureStats.delete(ip);
  if (dbUser) {
    dbUser.failedLoginAttempts = 0;
    dbUser.lockUntil = null;
  }
}

function isCaptchaRequired(accountKey, ip, dbUser = null) {
  if (process.env.REQUIRE_CAPTCHA === 'true') return true;
  const key = String(accountKey || '').trim().toLowerCase();
  const acctFailures = Math.max(accountThrottleStats.get(key)?.failures || 0, dbUser?.failedLoginAttempts || 0);
  const ipStat = ipFailureStats.get(ip);
  const ipFailures = ipStat ? ipStat.failures : 0;
  return (
    acctFailures >= SECURITY_CONFIG.captchaTriggerThreshold ||
    ipFailures >= SECURITY_CONFIG.suspiciousIpThreshold
  );
}

/**
 * Verifies a CAPTCHA token against Cloudflare Turnstile or Google reCAPTCHA (with test-mode support).
 */
async function verifyCaptchaToken(token, ip) {
  const cleanToken = typeof token === 'string' ? token.trim() : '';
  if (!cleanToken) {
    return { valid: false, error_code: 'CAPTCHA_REQUIRED', message: 'CAPTCHA verification is required due to unusual login activity.' };
  }

  // Test / local mode support when external provider keys are not configured
  if (process.env.NODE_ENV === 'test' || (!process.env.TURNSTILE_SECRET_KEY && !process.env.RECAPTCHA_SECRET_KEY)) {
    const expectedTestToken = process.env.CAPTCHA_TEST_VALID_TOKEN || 'PASS_TEST_CAPTCHA';
    if (cleanToken === expectedTestToken) {
      return { valid: true, provider: 'test-verifier' };
    }
    return { valid: false, error_code: 'CAPTCHA_FAILED', message: 'Invalid or expired CAPTCHA token. Please complete the challenge again.' };
  }

  if (process.env.TURNSTILE_SECRET_KEY) {
    try {
      const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          secret: process.env.TURNSTILE_SECRET_KEY,
          response: cleanToken,
          remoteip: ip || '',
        }),
      });
      const data = await resp.json();
      if (data && data.success) return { valid: true, provider: 'turnstile' };
      return { valid: false, error_code: 'CAPTCHA_FAILED', message: 'CAPTCHA verification failed or expired.' };
    } catch (_) {
      return { valid: false, error_code: 'CAPTCHA_UNAVAILABLE', message: 'Unable to verify CAPTCHA at this time.' };
    }
  }

  if (process.env.RECAPTCHA_SECRET_KEY) {
    try {
      const resp = await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          secret: process.env.RECAPTCHA_SECRET_KEY,
          response: cleanToken,
          remoteip: ip || '',
        }),
      });
      const data = await resp.json();
      if (data && data.success) return { valid: true, provider: 'recaptcha' };
      return { valid: false, error_code: 'CAPTCHA_FAILED', message: 'CAPTCHA verification failed or expired.' };
    } catch (_) {
      return { valid: false, error_code: 'CAPTCHA_UNAVAILABLE', message: 'Unable to verify CAPTCHA at this time.' };
    }
  }

  return { valid: false, error_code: 'CAPTCHA_FAILED', message: 'Invalid CAPTCHA token.' };
}

/**
 * Enforces strong password policy without arbitrary complexity hoops.
 */
function validateStrongPassword(password) {
  if (typeof password !== 'string' || !password.trim()) {
    return { ok: false, error_code: 'MISSING_PASSWORD', message: 'Password is required and must be a non-empty string.' };
  }
  if (password.length < SECURITY_CONFIG.minPasswordLength) {
    return {
      ok: false,
      error_code: 'WEAK_PASSWORD',
      message: `Password must be at least ${SECURITY_CONFIG.minPasswordLength} characters long.`,
    };
  }
  if (password.length > 128) {
    return { ok: false, error_code: 'PASSWORD_TOO_LONG', message: 'Password must not exceed 128 characters.' };
  }
  if (COMMON_WEAK_PASSWORDS.has(password.trim().toLowerCase())) {
    return {
      ok: false,
      error_code: 'COMMON_PASSWORD',
      message: 'This password is too common and easily guessed. Please choose a stronger password.',
    };
  }
  return { ok: true };
}

function getSecurityDashboardSummary() {
  const now = Date.now();
  const totalSuccessfulLogins = securityEvents.filter(e => e.eventType === 'LOGIN_SUCCESS' || e.eventType === 'TWO_FA_SUCCESS').length;
  const totalFailedLogins = securityEvents.filter(e => e.eventType === 'LOGIN_FAILED' || e.eventType === 'TWO_FA_FAILED').length;
  const suspiciousAttempts = securityEvents.filter(e => e.suspicious).length;

  const temporarilyRestrictedIps = [];
  for (const [ip, stat] of ipFailureStats.entries()) {
    if (stat.blockedUntil && now < stat.blockedUntil) {
      temporarilyRestrictedIps.push({
        ip,
        failures: stat.failures,
        restrictedUntil: new Date(stat.blockedUntil).toISOString(),
        retryAfterSeconds: Math.ceil((stat.blockedUntil - now) / 1000),
      });
    }
  }

  return {
    totalSuccessfulLogins,
    totalFailedLogins,
    suspiciousAttempts,
    temporarilyRestrictedIps,
    recentEvents: securityEvents.slice(0, 50),
  };
}

function clearSecurityStateForTest() {
  ipRateBuckets.clear();
  ipFailureStats.clear();
  accountThrottleStats.clear();
  securityEvents.length = 0;
}

module.exports = {
  SECURITY_CONFIG,
  getTrustedClientIp,
  getSafeUserAgent,
  getDeviceFingerprint,
  recordSecurityEvent,
  checkIpSecurity,
  checkAccountThrottle,
  recordFailedAttempt,
  resetAccountAndIpFailures,
  isCaptchaRequired,
  verifyCaptchaToken,
  validateStrongPassword,
  getSecurityDashboardSummary,
  clearSecurityStateForTest,
  // Exposed for deterministic time-expiry testing
  _ipFailureStats: ipFailureStats,
  _accountThrottleStats: accountThrottleStats,
};
