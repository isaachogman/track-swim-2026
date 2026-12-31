import { cookieHeader, encryptClientSecret, COOKIE_CLIENT_SECRET } from "./_oauth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const origin = req.headers.origin;
  if (origin && origin !== `https://${req.headers.host}`) return res.status(403).json({ error: "Origin not allowed" });
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const accessToken = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!supabaseUrl || !supabaseKey || !accessToken) return res.status(401).json({ error: "Sign in to AETHER before saving GitHub credentials." });
  try {
    const accountResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` } });
    if (!accountResponse.ok) return res.status(401).json({ error: "Your AETHER session expired. Sign in again." });
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const clientSecret = typeof body.clientSecret === "string" ? body.clientSecret.trim() : "";
    if (clientSecret.length < 20 || clientSecret.length > 512) return res.status(400).json({ error: "Enter the GitHub OAuth client secret from your GitHub app settings." });
    const encrypted = encryptClientSecret(clientSecret);
    res.setHeader("Set-Cookie", cookieHeader(COOKIE_CLIENT_SECRET, encrypted, 60 * 60 * 24 * 365));
    return res.status(200).json({ saved: true });
  } catch (error) {
    console.error("AETHER GitHub credential save failed:", error?.message || "unknown_error");
    return res.status(503).json({ error: "Could not securely save the GitHub credential." });
  }
}
