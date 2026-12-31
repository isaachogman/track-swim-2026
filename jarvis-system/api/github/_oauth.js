import crypto from "node:crypto";

const COOKIE_STATE = "__Host-aether-github-state";
const COOKIE_SESSION = "__Host-aether-github";
const COOKIE_CLIENT_SECRET = "__Host-aether-github-client-secret";

function secret() {
  const value = process.env.AETHER_GITHUB_SESSION_SECRET || "";
  if (value.length < 32) throw new Error("AETHER_GITHUB_SESSION_SECRET must contain at least 32 characters.");
  return crypto.createHash("sha256").update(value, "utf8").digest();
}
function key(label) {
  return crypto.createHmac("sha256", secret()).update("AETHER:" + label).digest();
}
export function callbackUrl() {
  return process.env.AETHER_GITHUB_REDIRECT_URI || "https://aether-personal-ai-iip3.vercel.app/api/github/callback";
}
export function readCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return "";
}
export function cookieHeader(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
export function signedState(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", key("oauth-state")).update(data).digest("base64url");
  return data + "." + sig;
}
export function verifyState(value) {
  if (!value || typeof value !== "string") return null;
  const [data, signature] = value.split(".");
  if (!data || !signature) return null;
  const expected = crypto.createHmac("sha256", key("oauth-state")).update(data).digest();
  let actual;
  try { actual = Buffer.from(signature, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!payload.userId || !payload.state || !Number.isFinite(payload.exp) || payload.exp < Date.now()) return null;
    return payload;
  } catch { return null; }
}
export function encryptSession(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key("github-cookie"), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}
export function decryptSession(value) {
  if (!value) return null;
  try {
    const [ivPart, tagPart, dataPart] = value.split(".");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key("github-cookie"), Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    const plain = Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
    return JSON.parse(plain);
  } catch { return null; }
}
export function encryptClientSecret(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key("github-client-secret"), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}
export function decryptClientSecret(value) {
  if (!value) return "";
  try {
    const [ivPart, tagPart, dataPart] = value.split(".");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key("github-client-secret"), Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
  } catch { return ""; }
}
export function clearCookies() {
  return [
    cookieHeader(COOKIE_STATE, "", 0),
    cookieHeader(COOKIE_SESSION, "", 0)
  ];
}
export { COOKIE_STATE, COOKIE_SESSION, COOKIE_CLIENT_SECRET };
