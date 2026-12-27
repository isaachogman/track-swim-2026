import { decryptSession, readCookie, COOKIE_SESSION } from "./_oauth.js";

export default async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed" }); }
  const session = decryptSession(readCookie(req, COOKIE_SESSION));
  if (!session?.accessToken) return res.status(200).json({ connected: false });
  try {
    const response = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${session.accessToken}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
    });
    if (!response.ok) return res.status(200).json({ connected: false });
    const user = await response.json();
    return res.status(200).json({ connected: true, username: user.login, connectedAt: session.connectedAt, scopes: session.scopes });
  } catch {
    return res.status(503).json({ error: "Could not check the GitHub connection." });
  }
}
