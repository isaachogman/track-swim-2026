import { timingSafeEqual } from 'node:crypto';
import { cookie, getCookie, getRedirectUri, sealSession, SESSION_COOKIE, SESSION_MAX_AGE, STATE_COOKIE } from './_shared.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).send('Method not allowed.');
  }

  const clearState = cookie(STATE_COOKIE, '', { path: '/api/github/callback', maxAge: 0 });
  const fail = (message) => {
    res.setHeader('Set-Cookie', clearState);
    return res.redirect(302, '/?github_error=' + encodeURIComponent(message));
  };

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const returnedState = typeof req.query.state === 'string' ? req.query.state : '';
  const savedState = getCookie(req, STATE_COOKIE);
  if (!code || !returnedState || !savedState) return fail('GitHub authorization was incomplete. Please try connecting again.');
  const a = Buffer.from(returnedState);
  const b = Buffer.from(savedState);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return fail('GitHub sign-in state did not match. Please try again.');

  try {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: getRedirectUri(),
        state: returnedState
      })
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) {
      return fail('GitHub did not approve the connection. Check the OAuth app callback URL and client credentials.');
    }

    const userResponse = await fetch('https://api.github.com/user', {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + tokenData.access_token,
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });
    const user = await userResponse.json();
    if (!userResponse.ok || !user.login) return fail('GitHub authorized the app, but Aether could not read the account profile.');

    const session = sealSession({
      accessToken: tokenData.access_token,
      login: user.login,
      name: user.name || '',
      avatarUrl: user.avatar_url || '',
      expiresAt: Date.now() + SESSION_MAX_AGE * 1000
    });
    res.setHeader('Set-Cookie', [
      clearState,
      cookie(SESSION_COOKIE, session, { path: '/api/github', maxAge: SESSION_MAX_AGE })
    ]);
    return res.redirect(302, '/?github=connected');
  } catch {
    return fail('Aether could not complete the GitHub connection. Please try again.');
  }
}
