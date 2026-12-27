import { callbackUrl, cookieHeader, decryptSession, encryptSession, readCookie, verifyState, COOKIE_STATE, COOKIE_SESSION } from "./_oauth.js";

function finish(res, result) {
  const target = result === "connected" ? "/?github=connected" : result === "denied" ? "/?github=denied" : "/?github=error";
  return res.redirect(302, target);
}
export default async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).send("Method not allowed"); }
  const clearState = cookieHeader(COOKIE_STATE, "", 0);
  if (req.query?.error) { res.setHeader("Set-Cookie", [clearState, cookieHeader(COOKIE_SESSION, "", 0)]); return finish(res, "denied"); }

  const savedState = verifyState(readCookie(req, COOKIE_STATE));
  if (!savedState || !req.query?.state || savedState.state !== req.query.state || !req.query?.code) {
    res.setHeader("Set-Cookie", clearState);
    return finish(res, "error");
  }
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) { res.setHeader("Set-Cookie", clearState); return finish(res, "error"); }

  try {
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code: req.query.code, redirect_uri: callbackUrl(), state: req.query.state })
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) throw new Error("GitHub token exchange failed");

    const userResponse = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
    });
    if (!userResponse.ok) throw new Error("GitHub account lookup failed");
    const githubUser = await userResponse.json();
    const session = {
      accessToken: tokenData.access_token,
      username: githubUser.login,
      githubId: githubUser.id,
      scopes: String(tokenData.scope || ""),
      connectedAt: new Date().toISOString(),
      aetherUserId: savedState.userId
    };
    const encrypted = encryptSession(session);
    res.setHeader("Set-Cookie", [clearState, cookieHeader(COOKIE_SESSION, encrypted, 60 * 60 * 24 * 30)]);
    return finish(res, "connected");
  } catch {
    res.setHeader("Set-Cookie", clearState);
    return finish(res, "error");
  }
}
