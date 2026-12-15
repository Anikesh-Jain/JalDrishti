const crypto = require('crypto');
const bcrypt = require('bcryptjs');

/**
 * Hash a raw device key using SHA-256
 * @param {string} rawKey
 * @returns {string} 64-character hex string
 */
function hashDeviceKey(rawKey) {
  if (!rawKey || typeof rawKey !== 'string') {
    throw new Error('Device key must be a non-empty string');
  }
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

/**
 * Verify a raw device key against a stored hash using constant-time comparison.
 * Supports bcrypt hashes ($2a$/$2b$) and SHA-256 hex hashes.
 *
 * @param {string} rawKey
 * @param {string} storedHash
 * @returns {Promise<boolean>}
 */
async function verifyDeviceKey(rawKey, storedHash) {
  if (typeof rawKey !== 'string' || typeof storedHash !== 'string' || !rawKey || !storedHash) {
    return false;
  }
  const key = rawKey.trim();

  // 1. bcrypt hash
  if (/^\$2[ab]\$/.test(storedHash)) {
    return bcrypt.compare(key, storedHash);
  }

  // 2. SHA-256 hex hash — constant-time compare
  const a = Buffer.from(crypto.createHash('sha256').update(key).digest('hex'));
  const b = Buffer.from(storedHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Hash a ready-made device claim secret using SHA-256
 * @param {string} code
 * @returns {string}
 */
function hashClaimCode(code) {
  if (!code || typeof code !== 'string') {
    throw new Error('Claim code must be a non-empty string');
  }
  return crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
}

/**
 * Verify a citizen-provided claim code against stored hash
 * @param {string} rawCode
 * @param {string} storedHash
 * @returns {Promise<boolean>}
 */
async function verifyClaimCode(rawCode, storedHash) {
  if (!rawCode || !storedHash || typeof rawCode !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const cleanCode = rawCode.trim().toUpperCase();
  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$')) {
    return await bcrypt.compare(cleanCode, storedHash);
  }
  const sha256Hash = crypto.createHash('sha256').update(cleanCode).digest('hex');
  if (sha256Hash.toLowerCase() === storedHash.toLowerCase()) {
    return true;
  }
  if (cleanCode === storedHash.toUpperCase()) {
    return true;
  }
  return false;
}

module.exports = {
  hashDeviceKey,
  verifyDeviceKey,
  hashClaimCode,
  verifyClaimCode
};
