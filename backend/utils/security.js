// ============================================================================
// Nigraan — NoSQL Injection Prevention & Strict Input Validation Utilities
// ============================================================================
const mongoose = require('mongoose');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OBJECT_ID_HEX_REGEX = /^[a-fA-F0-9]{24}$/;
const PROTECTED_FIELDS = new Set([
  '_id',
  'role',
  'roles',
  'permissions',
  'isAdmin',
  'is_admin',
  'password',
  'passwordHash',
  'password_hash',
  'otp_hash',
  'otp_expires',
  'otp_attempts',
  'owner_id',
  'created_by',
]);

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Recursively detects MongoDB operator keys ($ne, $gt, $where, $regex, etc.),
 * dotted key injection, or prototype pollution keys in untrusted objects/arrays.
 */
function hasDangerousKeys(value, depth = 0) {
  if (depth > 10 || value === null || value === undefined) return false;
  if (Array.isArray(value)) {
    return value.some(item => hasDangerousKeys(item, depth + 1));
  }
  if (typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (
        key.startsWith('$') ||
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype'
      ) {
        return true;
      }
      if (hasDangerousKeys(value[key], depth + 1)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Validates that a value is strictly a string (rejecting objects, arrays, numbers, etc.).
 */
function validateString(val, fieldName, { required = true, minLen = 1, maxLen = 500, trim = true } = {}) {
  if (val === undefined || val === null) {
    if (!required) return { ok: true, value: '' };
    return { ok: false, error_code: `MISSING_${fieldName.toUpperCase()}`, message: `${fieldName} is required.` };
  }
  if (typeof val !== 'string') {
    return {
      ok: false,
      error_code: 'INVALID_INPUT_TYPE',
      message: `${fieldName} must be a string; objects and arrays are not allowed.`,
    };
  }
  const normalized = trim ? val.trim() : val;
  if (required && normalized.length < minLen) {
    return {
      ok: false,
      error_code: `INVALID_${fieldName.toUpperCase()}`,
      message: `${fieldName} must be at least ${minLen} character(s).`,
    };
  }
  if (normalized.length > maxLen) {
    return {
      ok: false,
      error_code: `${fieldName.toUpperCase()}_TOO_LONG`,
      message: `${fieldName} must not exceed ${maxLen} characters.`,
    };
  }
  return { ok: true, value: normalized };
}

/**
 * Strictly validates and normalizes an email address. Rejects objects, arrays, and malformed strings.
 */
function validateEmail(val, fieldName = 'email') {
  const strCheck = validateString(val, fieldName, { required: true, minLen: 5, maxLen: 254 });
  if (!strCheck.ok) return strCheck;
  const normalized = strCheck.value.toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    return {
      ok: false,
      error_code: 'INVALID_EMAIL',
      message: 'Please provide a valid email address.',
    };
  }
  return { ok: true, value: normalized };
}

/**
 * Strict Mongoose ObjectId validation (rejects 12-char arbitrary strings and non-24-hex strings).
 */
function isValidObjectId(id) {
  if (typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (!OBJECT_ID_HEX_REGEX.test(trimmed)) return false;
  return mongoose.Types.ObjectId.isValid(trimmed) && String(new mongoose.Types.ObjectId(trimmed)) === trimmed.toLowerCase();
}

/**
 * Escapes regex metacharacters to prevent ReDoS / regex injection.
 */
function escapeRegExp(str) {
  return String(str).replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
}

/**
 * Parses and bounds pagination parameters (`page`, `limit`).
 */
function parsePagination(query = {}, { defaultPage = 1, defaultLimit = 50, maxLimit = 200 } = {}) {
  const rawPage = query.page;
  const rawLimit = query.limit;

  let page = defaultPage;
  if (rawPage !== undefined && rawPage !== '') {
    if (typeof rawPage !== 'string' && typeof rawPage !== 'number') {
      return { ok: false, error_code: 'INVALID_PAGINATION', message: 'page must be a positive integer.' };
    }
    const parsedPage = Number(rawPage);
    if (!Number.isInteger(parsedPage) || parsedPage < 1 || parsedPage > 100000) {
      return { ok: false, error_code: 'INVALID_PAGINATION', message: 'page must be a positive integer.' };
    }
    page = parsedPage;
  }

  let limit = defaultLimit;
  if (rawLimit !== undefined && rawLimit !== '') {
    if (rawLimit === 'all' || rawLimit === '0') {
      limit = maxLimit;
    } else {
      if (typeof rawLimit !== 'string' && typeof rawLimit !== 'number') {
        return { ok: false, error_code: 'INVALID_PAGINATION', message: 'limit must be a positive integer.' };
      }
      const parsedLimit = Number(rawLimit);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
        return { ok: false, error_code: 'INVALID_PAGINATION', message: 'limit must be a positive integer.' };
      }
      limit = Math.min(parsedLimit, maxLimit);
    }
  }

  return { ok: true, page, limit, skip: (page - 1) * limit };
}

/**
 * Validates sorting field against an allowlist and normalizes direction (1 / -1).
 */
function parseSort(query = {}, allowedFields = ['created_at'], defaultField = 'created_at', defaultOrder = -1) {
  const rawField = query.sortBy ?? query.sort_by;
  const rawOrder = query.sortOrder ?? query.sort_order ?? query.order;

  let sortField = defaultField;
  if (rawField !== undefined && rawField !== '') {
    if (typeof rawField !== 'string' || !allowedFields.includes(rawField.trim())) {
      return {
        ok: false,
        error_code: 'INVALID_SORT_FIELD',
        message: `Invalid sort field. Allowed fields: ${allowedFields.join(', ')}.`,
      };
    }
    sortField = rawField.trim();
  }

  let sortDir = defaultOrder;
  if (rawOrder !== undefined && rawOrder !== '') {
    const orderStr = String(rawOrder).trim().toLowerCase();
    if (orderStr === 'asc' || orderStr === '1') sortDir = 1;
    else if (orderStr === 'desc' || orderStr === '-1') sortDir = -1;
    else {
      return {
        ok: false,
        error_code: 'INVALID_SORT_ORDER',
        message: 'Sort order must be "asc" or "desc".',
      };
    }
  }

  return { ok: true, sort: { [sortField]: sortDir }, sortField, sortDir };
}

/**
 * Extracts only explicitly allowed scalar/safe fields from `body` and strips protected fields.
 */
function pickAllowedFields(body, allowedFields = []) {
  if (!isPlainObject(body)) return {};
  const result = {};
  for (const field of allowedFields) {
    if (PROTECTED_FIELDS.has(field)) continue;
    if (Object.prototype.hasOwnProperty.call(body, field) && body[field] !== undefined) {
      const val = body[field];
      if (!hasDangerousKeys(val)) {
        result[field] = val;
      }
    }
  }
  return result;
}

module.exports = {
  PROTECTED_FIELDS,
  isPlainObject,
  hasDangerousKeys,
  validateString,
  validateEmail,
  isValidObjectId,
  escapeRegExp,
  parsePagination,
  parseSort,
  pickAllowedFields,
};
