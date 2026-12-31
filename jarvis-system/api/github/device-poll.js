import { cookieHeader, decryptSession, encryptSession, readCookie, verifyState, COOKIE_STATE, COOKIE_SESSION } from "./_oauth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const accessToken = (req.headers.authorization || "").replace(/^Bearer\\s+/i, "");
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!accessToken || !supabaseUrl || !supabaseKey) return res.status(401).json({ error: "Sign in to AETHER again." });
  const saved = verifyState(readCookie(req, COOKIE_STATE));
  if (!saved?.deviceCode) return res.status(400).json({ error: "Device authorization expired. Start again." });
  try {
    const accountResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` } });
    if (!accountResponse.ok) return res.status(401).json({ error: "Your AETHER session expired. Sign in again." });
    const account = await accountResponse.json();
    if (account.id !== saved.userId) return res.status(403).json({ error: "AETHER account changed. Start GitHub connection again." });
    const clientId = process.env.GITHUB_CLIENT_ID;
    if (!clientId) return res.status(503).json({ error: "GitHub client ID is missing from Vercel." });
    const response = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, device_code: saved.deviceCode, grant_type: "urn:ietf:params:oauth:grant-type:device_code" })
    });
    const data = await response.json();
    if (data.error === "authorization_pending") return res.status(200).json({ pending: true });
    if (data.error === "slow_down") return res.status(200).json({ pending: true, slowDown: true });
    if (!response.ok || !data.access_token) {
      console.error("AETHER GitHub device token exchange failed:", JSON.stringify({ status: response.status, error: data.error || "no_access_token" }));
      res.setHeader("Set-Cookie", cookieHeader(COOKIE_STATE, "", 0));
      return res.status(400).json({ error: data.error === "expired_token" ? "GitHub authorization expired. Start again." : "GitHub authorization was not completed." });
    }
    const userResponse = await fetch("https://api.github.com/user", { headers: { Authorization: `Bearer ${data.access_token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" } });
    if (!userResponse.ok) throw new Error("GitHub account lookup failed");
    const user = await userResponse.json();
    const session = { accessToken: data.access_token, username: user.login, githubId: user.id, scopes: String(data.scope || ""), connectedAt: new Date().toISOString(), aetherUserId: account.id };
    res.setHeader("Set-Cookie", [cookieHeader(COOKIE_STATE, "", 0), cookieHeader(COOKIE_SESSION, encryptSession(session), 60 * 60 * 24 * 30)]);
    return res.status(200).json({ connected: true, username: user.login });
  } catch (error) {
    console.error("AETHER GitHub device poll failed:", error?.message || "unknown_error");
    return res.status(503).json({ error: "Could not finish GitHub connection." });
  }
}
