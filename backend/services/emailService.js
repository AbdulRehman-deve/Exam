// ============================================================================
// Nigraan — Email Service (Nodemailer)
// ============================================================================
const nodemailer = require('nodemailer');
const crypto = require('crypto');
const SentEmail = require('../models/SentEmail');

const OTP_SECRET = process.env.OTP_SECRET || 'nigraan-otp-secure-salt-2026';

let mailTransporter = null;
let mockMailTransporter = null;
let currentSmtpConfig = null;

function sanitizeSmtpPass(pass) {
  if (typeof pass !== 'string') return '';
  return pass.trim();
}

function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return re.test(email.trim());
}

function generateSecureOTP() {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOTP(otp, email) {
  return crypto.createHmac('sha256', OTP_SECRET)
    .update(`${(email || '').trim().toLowerCase()}:${otp}`)
    .digest('hex');
}

function verifyOTPHash(candidateOtp, email, expectedHash) {
  if (!candidateOtp || !expectedHash) return false;
  const candidateHash = hashOTP(candidateOtp, email);
  try {
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch (e) {
    return false;
  }
}

function generateSignedOtpToken(payload) {
  const dataStr = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', OTP_SECRET).update(dataStr).digest('base64url');
  return `${dataStr}.${signature}`;
}

function verifySignedOtpToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [dataStr, signature] = parts;
  if (!dataStr || !signature) return null;
  const expectedSig = crypto.createHmac('sha256', OTP_SECRET).update(dataStr).digest('base64url');
  try {
    const a = Buffer.from(signature);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const json = JSON.parse(Buffer.from(dataStr, 'base64url').toString('utf8'));
    if (!json.exp || Date.now() > json.exp) return null;
    return json;
  } catch (e) {
    return null;
  }
}

function buildTransporter(cfg) {
  if (!cfg || !cfg.host || !cfg.user || !cfg.pass) return null;
  try {
    const port = parseInt(cfg.port, 10) || 587;
    const isSecure = port === 465;
    return nodemailer.createTransport({
      host: cfg.host.trim(),
      port,
      secure: isSecure,
      requireTLS: !isSecure && port === 587,
      auth: { user: cfg.user.trim(), pass: sanitizeSmtpPass(cfg.pass) },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
      tls: { rejectUnauthorized: false },
    });
  } catch (err) {
    console.error('Transporter creation error:', err.message);
    return null;
  }
}

function initSmtp() {
  let cfg = process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
    ? {
        host: process.env.SMTP_HOST.trim(),
        port: parseInt(process.env.SMTP_PORT, 10) || 587,
        user: process.env.SMTP_USER.trim(),
        pass: sanitizeSmtpPass(process.env.SMTP_PASS),
        from: process.env.SMTP_FROM || '"Nigraan Portal" <no-reply@nigraan.com>',
        replyTo: process.env.SMTP_REPLY_TO || 'no-reply@nigraan.com',
      }
    : null;

  if (!cfg) {
    try {
      const fs = require('fs');
      const path = require('path');
      const dbPaths = [
        path.join(__dirname, '../nigraan_database.json'),
        path.join(__dirname, '../../nigraan_database.json'),
        path.join(process.cwd(), 'backend/nigraan_database.json'),
        path.join(process.cwd(), 'frontend/api/nigraan_database.json'),
        path.join(process.cwd(), 'nigraan_database.json')
      ];
      for (const p of dbPaths) {
        if (fs.existsSync(p)) {
          const dbData = JSON.parse(fs.readFileSync(p, 'utf8'));
          if (dbData && dbData.smtp_config && dbData.smtp_config.host && dbData.smtp_config.user && dbData.smtp_config.pass) {
            cfg = {
              host: dbData.smtp_config.host.trim(),
              port: parseInt(dbData.smtp_config.port, 10) || 587,
              user: dbData.smtp_config.user.trim(),
              pass: sanitizeSmtpPass(dbData.smtp_config.pass),
              from: dbData.smtp_config.from || '"Nigraan Portal" <no-reply@nigraan.com>',
              replyTo: dbData.smtp_config.reply_to || 'no-reply@nigraan.com',
            };
            break;
          }
        }
      }
    } catch (e) {}
  }

  if (cfg) {
    currentSmtpConfig = cfg;
    mailTransporter = buildTransporter(cfg);
    if (mailTransporter) {
      console.log(`📧 SMTP initialized (${cfg.host}:${cfg.port} as ${cfg.user})`);
      mailTransporter.verify()
        .then(() => console.log(`✅ SMTP connection verified with ${cfg.host}`))
        .catch(e => console.warn(`⚠️ SMTP verify warning: ${e.message}`));
    }
  } else {
    console.log('ℹ️  SMTP not configured. Set SMTP_HOST/SMTP_USER/SMTP_PASS in .env');
  }
}

function setMockTransporter(mock) {
  mockMailTransporter = mock;
}

function getMockTransporter() {
  return mockMailTransporter;
}

function getTransporter() {
  return mockMailTransporter || mailTransporter;
}

function getCurrentSmtpConfig() {
  return currentSmtpConfig;
}

function setSmtpConfig(cfg, transporter) {
  currentSmtpConfig = cfg;
  mailTransporter = transporter;
}

async function sendEmail({ to, subject, text, html }) {
  const normTo = (to || '').trim().toLowerCase();
  if (!normTo || !isValidEmail(normTo)) {
    return { success: false, error_code: 'INVALID_RECIPIENT', message: `Invalid recipient: "${to}"` };
  }

  const fromHeader = (currentSmtpConfig && currentSmtpConfig.from) || '"Nigraan Portal" <no-reply@nigraan.com>';
  const replyToHeader = (currentSmtpConfig && currentSmtpConfig.replyTo) || 'no-reply@nigraan.com';

  const logEntry = {
    email_id: `MAIL-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    from: fromHeader,
    reply_to: replyToHeader,
    to: normTo,
    subject,
    text: text || '',
    html: html || '',
    sent_at: new Date(),
  };

  if (mockMailTransporter && mockMailTransporter.isUnconfigured) {
    return { success: false, error_code: 'SMTP_UNCONFIGURED', message: 'SMTP not configured.' };
  }

  let activeTransporter = mockMailTransporter || mailTransporter;
  if (!activeTransporter && !mockMailTransporter) {
    initSmtp();
    activeTransporter = mockMailTransporter || mailTransporter;
  }

  if (!activeTransporter) {
    const isTest = process.env.NODE_ENV === 'test' || process.env.ALLOW_SIMULATED_EMAIL === 'true' || process.env.NODE_ENV === 'development';
    if (isTest && (!mockMailTransporter || !mockMailTransporter.isUnconfigured)) {
      logEntry.smtp_delivered = false;
      logEntry.delivery_method = 'simulated';
      logEntry.message_id = `sim-${Date.now()}`;
      await SentEmail.create(logEntry).catch(() => {});
      return { success: true, smtp_delivered: false, method: 'simulated', message_id: logEntry.message_id };
    }
    return { success: false, error_code: 'SMTP_UNCONFIGURED', message: 'SMTP not configured.' };
  }

  try {
    const info = await activeTransporter.sendMail({ from: fromHeader, replyTo: replyToHeader, to: normTo, subject, text, html });
    logEntry.smtp_delivered = true;
    logEntry.delivery_method = 'smtp';
    logEntry.message_id = (info && info.messageId) ? info.messageId : `msg-${Date.now()}`;
    await SentEmail.create(logEntry).catch(() => {});
    return { success: true, smtp_delivered: true, method: 'smtp', message_id: logEntry.message_id };
  } catch (err) {
    console.error(`❌ SMTP delivery failed to ${normTo}: ${err.message}`);
    return { success: false, error_code: 'SMTP_SEND_FAILED', message: err.message };
  }
}

function generateOTPEmailHTML({ student_name, name, student_id, section, otp, purpose = 'examination' }) {
  const safeName = student_name || name || 'Candidate';
  const safeId = student_id || 'FA22-BCS-005';
  const safeSection = section || 'BSCS-4A';
  const safeOtp = otp || '------';

  const introText = purpose === 'password_reset'
    ? `You have requested a secure One-Time Password (OTP) to reset your account password on the Nigraan examination portal.`
    : `You have requested a secure One-Time Password (OTP) to authenticate into the examination terminal for Student ID <strong>${safeId}</strong> (Section: <strong>${safeSection}</strong>).`;

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Nigraan • One-Time Password</title>
</head>
<body style="margin: 0; padding: 30px 15px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f1f5f9;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 580px; width: 100%; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 14px rgba(0,0,0,0.06);">
          
          <!-- Top Dark Navy Header -->
          <tr>
            <td style="background-color: #0c1322; padding: 28px 24px; text-align: center;">
              <h1 style="margin: 0 0 6px 0; font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.2px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                Nigraan &bull; Secure Examination Portal
              </h1>
              <p style="margin: 0; font-size: 13px; font-weight: 400; color: #94a3b8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                Institutional Online Evaluation &amp; Anti-Cheat Engine
              </p>
            </td>
          </tr>

          <!-- Main Content Body -->
          <tr>
            <td style="padding: 32px 36px 26px 36px; background-color: #ffffff;">
              <p style="margin: 0 0 16px 0; font-size: 15px; color: #1e293b; line-height: 1.5;">
                Dear <strong>${safeName}</strong>,
              </p>
              
              <p style="margin: 0 0 24px 0; font-size: 14px; color: #334155; line-height: 1.6;">
                ${introText}
              </p>

              <!-- Dashed Cyan Box with Big Bold Code -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 24px 0;">
                <tr>
                  <td style="border: 2px dashed #06b6d4; border-radius: 10px; padding: 22px 16px; text-align: center; background-color: #ffffff;">
                    <div style="font-size: 12px; font-weight: 700; color: #64748b; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 12px;">
                      YOUR ONE-TIME PASSWORD (OTP)
                    </div>
                    
                    <div style="font-size: 40px; font-weight: 800; color: #0284c7; letter-spacing: 8px; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin-bottom: 12px; line-height: 1.1;">
                      ${safeOtp}
                    </div>
                    
                    <div style="font-size: 13px; font-weight: 700; color: #dc2626;">
                      &#x23F1;&#xFE0F; Valid for 5 minutes only &bull; Single workstation lock enforced
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Confidentiality Notice -->
              <p style="margin: 20px 0 0 0; font-size: 13px; color: #64748b; line-height: 1.5;">
                For security reasons, never share this code with anyone. Passwords and codes are confidential.
              </p>
            </td>
          </tr>

          <!-- Bottom Light Gray Footer -->
          <tr>
            <td style="background-color: #f1f5f9; padding: 18px 24px; text-align: center; border-top: 1px solid #e2e8f0;">
              <p style="margin: 0 0 4px 0; font-size: 12px; color: #64748b; line-height: 1.4;">
                Nigraan Academic Security System &bull; Confidential Assessment Services
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8; line-height: 1.4;">
                Automated system notification sent from &lt;no-reply@Nigraan.com&gt;. Please do not reply.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

module.exports = {
  initSmtp,
  buildTransporter,
  setMockTransporter,
  getMockTransporter,
  getTransporter,
  getCurrentSmtpConfig,
  setSmtpConfig,
  sendEmail,
  generateOTPEmailHTML,
  generateSecureOTP,
  hashOTP,
  verifyOTPHash,
  generateSignedOtpToken,
  verifySignedOtpToken,
  isValidEmail,
  sanitizeSmtpPass,
};
