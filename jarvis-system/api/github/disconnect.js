import { cookieHeader, COOKIE_SESSION } from "./_oauth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  const accessToken = (req.headers.authorization || "").replace(/^Bearer\\s+/i, "");
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!accessToken || !supabaseUrl || !supabaseKey) return res.status(401).json({ error: "Sign in to AETHER first." });
  try {
    const accountResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` } });
    if (!accountResponse.ok) return res.status(401).json({ error: "Your AETHER session expired." });
    res.setHeader("Set-Cookie", cookieHeader(COOKIE_SESSION, "", 0));
    return res.status(200).json({ connected: false });
  } catch {
    return res.status(503).json({ error: "Could not verify your AETHER session." });
  }
}
