import { cookie, getCookie, openSession, requireMethod, SESSION_COOKIE } from './_shared.js';

export default function handler(req, res) {
  if (!requireMethod(req, res, 'GET')) return;
  const session = openSession(getCookie(req, SESSION_COOKIE));
  if (!session) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ connected: false });
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    connected: true,
    user: { login: session.login, name: session.name, avatarUrl: session.avatarUrl }
  });
}
