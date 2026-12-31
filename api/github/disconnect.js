import { cookie, requireMethod, SESSION_COOKIE } from './_shared.js';

export default function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return;
  res.setHeader('Set-Cookie', cookie(SESSION_COOKIE, '', { path: '/api/github', maxAge: 0 }));
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ connected: false });
}
