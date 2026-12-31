import crypto from "node:crypto";
import { cookieHeader, signedState, COOKIE_STATE } from "./_oauth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const origin = req.headers.origin;
  if (origin && origin !== `https://${req.headers.host}`) return res.status(403).json({ error: "Origin not allowed" });
  const clientId = process.env.GITHUB_CLIENT_ID;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const accessToken = (req.headers.authorization || "").replace(/^Bearer\\s+/i, "");
  if (!clientId) return res.status(503).json({ error: "GitHub client ID is missing from Vercel." });
  if (!supabaseUrl || !supabaseKey || !accessToken) return res.status(401).json({ error: "Sign in to AETHER before connecting GitHub." });
  try {
    const accountResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` } });
    if (!accountResponse.ok) return res.status(401).json({ error: "Your AETHER session expired. Sign in again." });
    const account = await accountResponse.json();
    if (!account.id) return res.status(401).json({ error: "Could not verify your AETHER account." });
    const response = await fetch("https://github.com/login/device/code", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, scope: "read:user public_repo" })
    });
    const data = await response.json();
    if (!response.ok || !data.device_code || !data.user_code || !data.verification_uri) {
      console.error("AETHER GitHub device authorization start failed:", JSON.stringify({ status: response.status, error: data.error || "invalid_response", description: data.error_description || "" }));
      return res.status(502).json({ error: data.error === "device_flow_disabled" ? "Enable Device Flow in your GitHub OAuth app settings, then try again." : "GitHub could not start device authorization." });
    }
    const signed = signedState({ state: crypto.randomBytes(16).toString("base64url"), userId: account.id, deviceCode: data.device_code, interval: Number(data.interval) || 5, exp: Date.now() + (Number(data.expires_in) || 900) * 1000 });
    res.setHeader("Set-Cookie", cookieHeader(COOKIE_STATE, signed, Number(data.expires_in) || 900));
    return res.status(200).json({ userCode: data.user_code, verificationUri: data.verification_uri, expiresIn: Number(data.expires_in) || 900, interval: Number(data.interval) || 5 });
  } catch (error) {
    console.error("AETHER GitHub device authorization failed:", error?.message || "unknown_error");
    return res.status(503).json({ error: "Could not start GitHub device authorization." });
  }
}
