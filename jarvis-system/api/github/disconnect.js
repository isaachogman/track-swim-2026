import { cookieHeader, COOKIE_SESSION } from "./_oauth.js";

export default function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }
  res.setHeader("Set-Cookie", cookieHeader(COOKIE_SESSION, "", 0));
  return res.status(200).json({ connected: false });
}
