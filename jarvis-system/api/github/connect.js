import crypto from "node:crypto";
import { callbackUrl, cookieHeader, signedState, COOKIE_STATE } from "./_oauth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const origin = req.headers.origin;
  if (origin && origin !== `https://${req.headers.host}`) return res.status(403).json({ error: "Origin not allowed" });

  const clientId = process.env.GITHUB_CLIENT_ID;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const accessToken = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!clientId) return res.status(503).json({ error: "Add GITHUB_CLIENT_ID in Vercel before connecting GitHub." });
  if (!supabaseUrl || !supabaseKey || !accessToken) return res.status(401).json({ error: "Sign in to AETHER before connecting GitHub." });

  try {
    const accountResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` } });
    if (!accountResponse.ok) return res.status(401).json({ error: "Your AETHER session expired. Sign in again." });
    const account = await accountResponse.json();
    if (!account.id) return res.status(401).json({ error: "Could not verify your AETHER account." });

    const state = crypto.randomBytes(32).toString("base64url");
    const signed = signedState({ state, userId: account.id, exp: Date.now() + 10 * 60 * 1000 });
    res.setHeader("Set-Cookie", cookieHeader(COOKIE_STATE, signed, 600));
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl(),
      scope: "read:user public_repo",
      state,
      allow_signup: "false"
    });
    return res.status(200).json({ authorizationUrl: "https://github.com/login/oauth/authorize?" + params.toString() });
  } catch (error) {
    console.error("AETHER GitHub connect failed:", error?.message || error);
    return res.status(503).json({ error: "Could not start secure GitHub authorization." });
  }
}
