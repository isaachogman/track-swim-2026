import { callbackUrl, cookieHeader, decryptSession, encryptSession, readCookie, verifyState, COOKIE_STATE, COOKIE_SESSION, COOKIE_CLIENT_SECRET, decryptClientSecret } from "./_oauth.js";

function finish(res, result) {
  const target = result === "connected" ? "/?github=connected" : result === "denied" ? "/?github=denied" : "/?github=error";
  return res.redirect(302, target);
}
export default async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).send("Method not allowed"); }
  const clearState = cookieHeader(COOKIE_STATE, "", 0);
  if (req.query?.error) {
    console.warn("AETHER GitHub OAuth was declined by GitHub:", String(req.query.error).slice(0, 80));
    res.setHeader("Set-Cookie", [clearState, cookieHeader(COOKIE_SESSION, "", 0)]);
    return finish(res, "denied");
  }

  const savedState = verifyState(readCookie(req, COOKIE_STATE));
  if (!savedState || !req.query?.state || savedState.state !== req.query.state || !req.query?.code) {
    console.error("AETHER GitHub OAuth state check failed:", JSON.stringify({
      stateCookiePresent: Boolean(readCookie(req, COOKIE_STATE)),
      stateParameterPresent: Boolean(req.query?.state),
      stateMatches: Boolean(savedState && req.query?.state && savedState.state === req.query.state),
      codePresent: Boolean(req.query?.code)
    }));
    res.setHeader("Set-Cookie", clearState);
    return finish(res, "error");
  }
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = decryptClientSecret(readCookie(req, COOKIE_CLIENT_SECRET)) || process.env.GITHUB_CLIENT_SECRET || "";
  if (!clientId || !clientSecret) {
    console.error("AETHER GitHub OAuth credentials missing:", JSON.stringify({ clientIdPresent: Boolean(clientId), clientSecretPresent: Boolean(clientSecret) }));
    res.setHeader("Set-Cookie", clearState);
    return finish(res, "error");
  }

  try {
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code: req.query.code, redirect_uri: callbackUrl(), state: req.query.state })
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error("AETHER GitHub token exchange rejected:", JSON.stringify({
        httpStatus: tokenResponse.status,
        githubError: tokenData.error || "no_access_token",
        errorDescription: tokenData.error_description || ""
      }));
      throw new Error("GitHub token exchange failed");
    }

    const userResponse = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
    });
    if (!userResponse.ok) {
      console.error("AETHER GitHub account lookup failed:", JSON.stringify({ httpStatus: userResponse.status }));
      throw new Error("GitHub account lookup failed");
    }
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
  } catch (error) {
    console.error("AETHER GitHub callback failed:", error?.message || "unknown_error");
    res.setHeader("Set-Cookie", clearState);
    return finish(res, "error");
  }
}
