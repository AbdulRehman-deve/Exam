// ============================================================================
// Nigraan — Login Activity & Security Event Model (MongoDB / Mongoose)
// ============================================================================
const mongoose = require('mongoose');

const loginActivitySchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      required: true,
      enum: [
        'LOGIN_SUCCESS',
        'LOGIN_FAILED',
        'IP_RATE_LIMITED',
        'IP_TEMPORARILY_RESTRICTED',
        'ACCOUNT_THROTTLED',
        'SUSPICIOUS_IP_DETECTED',
        'CAPTCHA_REQUIRED',
        'CAPTCHA_FAILED',
        'TWO_FA_CHALLENGE_ISSUED',
        'TWO_FA_SUCCESS',
        'TWO_FA_FAILED',
        'PASSWORD_UPDATED',
        'NEW_DEVICE_LOGIN',
      ],
    },
    email: { type: String, default: '', index: true },
    userId: { type: String, default: '' },
    role: { type: String, default: '' },
    ip: { type: String, required: true, index: true },
    userAgent: { type: String, default: '' },
    location: { type: String, default: '' },
    success: { type: Boolean, default: false },
    suspicious: { type: Boolean, default: false, index: true },
    reason: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.models.LoginActivity || mongoose.model('LoginActivity', loginActivitySchema);
