import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const SESSION_COOKIE = 'aether_github_session';
export const STATE_COOKIE = 'aether_github_oauth_state';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export function getCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }
  return null;
}

export function cookie(name, value, options = {}) {
  const bits = [`${name}=${encodeURIComponent(value)}`, 'Path=' + (options.path || '/'), 'HttpOnly', 'Secure', 'SameSite=Lax'];
  if (options.maxAge !== undefined) bits.push('Max-Age=' + options.maxAge);
  return bits.join('; ');
}

function keyFromSecret() {
  const secret = process.env.AETHER_GITHUB_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('AETHER_GITHUB_SESSION_SECRET is missing or too short.');
  return createHash('sha256').update(secret).digest();
}

export function sealSession(payload) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFromSecret(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

export function openSession(value) {
  if (!value) return null;
  try {
    const packed = Buffer.from(value, 'base64url');
    if (packed.length < 29) return null;
    const iv = packed.subarray(0, 12);
    const tag = packed.subarray(12, 28);
    const encrypted = packed.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', keyFromSecret(), iv);
    decipher.setAuthTag(tag);
    const payload = JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'));
    if (!payload.expiresAt || payload.expiresAt < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getRedirectUri() {
  return process.env.GITHUB_REDIRECT_URI || 'https://aether-personal-ai-iip3.vercel.app/api/github/callback';
}

export function requireMethod(req, res, method) {
  if (req.method === method) return true;
  res.setHeader('Allow', method);
  res.status(405).json({ error: 'Method not allowed.' });
  return false;
}
