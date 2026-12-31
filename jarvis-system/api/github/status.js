import { decryptSession, decryptClientSecret, readCookie, COOKIE_SESSION, COOKIE_CLIENT_SECRET } from "./_oauth.js";

export default async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed" }); }
  const accessToken = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const hasClientSecret = Boolean(decryptClientSecret(readCookie(req, COOKIE_CLIENT_SECRET)) || process.env.GITHUB_CLIENT_SECRET);
  if (!accessToken || !supabaseUrl || !supabaseKey) return res.status(200).json({ connected: false, hasClientSecret });
  try {
    const accountResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` } });
    if (!accountResponse.ok) return res.status(200).json({ connected: false, hasClientSecret });
    const account = await accountResponse.json();
    const session = decryptSession(readCookie(req, COOKIE_SESSION));
    if (!session?.accessToken || session.aetherUserId !== account.id) return res.status(200).json({ connected: false });
    const response = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${session.accessToken}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
    });
    if (!response.ok) return res.status(200).json({ connected: false });
    const user = await response.json();
    return res.status(200).json({ connected: true, username: user.login, connectedAt: session.connectedAt, scopes: session.scopes, hasClientSecret });
  } catch {
    return res.status(503).json({ error: "Could not check the GitHub connection." });
  }
}
