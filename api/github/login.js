import { randomBytes } from 'node:crypto';
import { cookie, getRedirectUri, requireMethod, STATE_COOKIE } from './_shared.js';

export default function handler(req, res) {
  if (!requireMethod(req, res, 'GET')) return;
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  const sessionSecret = process.env.AETHER_GITHUB_SESSION_SECRET;
  if (!clientId || !clientSecret || !sessionSecret) {
    return res.status(503).send('Aether GitHub connection is not configured. Check the server-side GitHub OAuth environment variables in Vercel.');
  }

  const state = randomBytes(32).toString('hex');
  res.setHeader('Set-Cookie', cookie(STATE_COOKIE, state, { path: '/api/github/callback', maxAge: 600 }));
  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.searchParams.set('client_id', clientId);
  authorize.searchParams.set('redirect_uri', getRedirectUri());
  authorize.searchParams.set('scope', 'read:user user:email');
  authorize.searchParams.set('state', state);
  res.redirect(302, authorize.toString());
}
