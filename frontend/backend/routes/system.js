// ============================================================================
// Nigraan — System & Testing Routes (Mock SMTP, Last Email, SMTP Config)
// ============================================================================
const express = require('express');
const router = express.Router();
const SentEmail = require('../models/SentEmail');
const {
  setMockTransporter,
  initSmtp,
  buildTransporter,
  getCurrentSmtpConfig,
  setSmtpConfig,
  getTransporter,
  sendEmail,
  sanitizeSmtpPass,
  isValidEmail,
} = require('../services/emailService');

// POST /api/test/mock-smtp (or /api/system/mock-smtp)
router.post('/mock-smtp', async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ success: false, message: 'Test controller disabled in production.' });
  }
  try {
    const { mode, error_message } = req.body;
    if (mode === 'success') {
      setMockTransporter({
        verify: async () => true,
        sendMail: async (opts) => ({
          messageId: `<mock-${Date.now()}@nigraan.test>`,
          response: '250 2.0.0 OK (Mocked)',
          accepted: [opts.to],
          rejected: [],
        }),
      });
      return res.status(200).json({ success: true, message: 'Mock SMTP set to SUCCESS' });
    } else if (mode === 'auth_failure') {
      setMockTransporter({
        verify: async () => { throw new Error(error_message || '535 5.7.8 Username and Password not accepted'); },
        sendMail: async () => { throw new Error(error_message || '535 5.7.8 Username and Password not accepted'); },
      });
      return res.status(200).json({ success: true, message: 'Mock SMTP set to AUTH_FAILURE' });
    } else if (mode === 'network_failure') {
      setMockTransporter({
        verify: async () => { throw new Error(error_message || 'ETIMEDOUT connection to smtp.gmail.com:587'); },
        sendMail: async () => { throw new Error(error_message || 'ETIMEDOUT connection to smtp.gmail.com:587'); },
      });
      return res.status(200).json({ success: true, message: 'Mock SMTP set to NETWORK_FAILURE' });
    } else if (mode === 'unconfigured') {
      setMockTransporter({ isUnconfigured: true });
      return res.status(200).json({ success: true, message: 'Mock SMTP set to UNCONFIGURED' });
    } else if (mode === 'reset') {
      setMockTransporter(null);
      initSmtp();
      return res.status(200).json({ success: true, message: 'SMTP configuration reset to default' });
    } else {
      return res.status(400).json({ success: false, message: 'Unknown test mode' });
    }
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/system/last-email
router.get('/last-email', async (req, res) => {
  try {
    const emailQuery = (req.query.email || '').trim().toLowerCase();
    const query = emailQuery ? { to: emailQuery } : {};
    const email = await SentEmail.findOne(query).sort({ sent_at: -1 });

    if (!email) {
      return res.status(404).json({ success: false, message: 'No email records found.' });
    }
    return res.status(200).json({ success: true, email });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/system/smtp-config
router.get('/smtp-config', async (req, res) => {
  try {
    const cfg = getCurrentSmtpConfig();
    const active = !!getTransporter();
    return res.json({
      success: true,
      configured: !!(cfg && cfg.host && cfg.user),
      active,
      config: cfg ? {
        host: cfg.host,
        port: cfg.port,
        user: cfg.user,
        from: cfg.from || '',
        enabled: cfg.enabled !== false,
      } : null,
    });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/system/smtp-config
router.post('/smtp-config', async (req, res) => {
  try {
    const { host, port, user, pass, from, enabled } = req.body;
    if (!host || !user || !pass) {
      return res.status(400).json({ success: false, message: 'SMTP Host, User, and Password are required.' });
    }
    const cleanPass = sanitizeSmtpPass(pass);
    const newConfig = {
      host: host.trim(),
      port: parseInt(port, 10) || 587,
      user: user.trim(),
      pass: cleanPass,
      from: from ? from.trim() : `"Nigraan" <${user.trim()}>`,
      enabled: enabled !== false,
    };
    const testTransporter = buildTransporter(newConfig);
    if (!testTransporter) {
      return res.status(400).json({ success: false, message: 'Failed to initialize SMTP transporter.' });
    }
    await testTransporter.verify();
    setSmtpConfig(newConfig, testTransporter);
    return res.json({
      success: true,
      message: `SMTP connection to ${newConfig.host} verified successfully!`,
      config: { host: newConfig.host, port: newConfig.port, user: newConfig.user, from: newConfig.from },
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: `SMTP verification failed: ${err.message}` });
  }
});

// POST /api/system/smtp-test
router.post('/smtp-test', async (req, res) => {
  try {
    const { test_email } = req.body;
    const target = (test_email || '').trim().toLowerCase();
    if (!target || !isValidEmail(target)) {
      return res.status(400).json({ success: false, message: 'A valid recipient email address is required.' });
    }
    const result = await sendEmail({
      to: target,
      subject: 'Nigraan • Outgoing SMTP Test Message',
      text: `Hello,\n\nThis is a verification test message from Nigraan.\nTimestamp: ${new Date().toLocaleString()}`,
    });
    if (!result.success || !result.smtp_delivered) {
      return res.status(500).json({ success: false, message: result.message || 'Failed to dispatch test email.' });
    }
    return res.json({ success: true, message: `Test email delivered successfully to ${target} via SMTP!` });
  } catch (err) { return res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
