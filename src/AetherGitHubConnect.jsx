import React, { useEffect, useState } from 'react';

export default function AetherGitHubConnect() {
  const [status, setStatus] = useState('loading');
  const [user, setUser] = useState(null);
  const [message, setMessage] = useState('');

  async function refresh() {
    try {
      const response = await fetch('/api/github/status', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json();
      setUser(data.user || null);
      setStatus(data.connected ? 'connected' : 'disconnected');
    } catch {
      setStatus('error');
      setMessage('Could not check the GitHub connection.');
    }
  }

  useEffect(() => {
    refresh();
    const params = new URLSearchParams(window.location.search);
    if (params.get('github') === 'connected') {
      setMessage('GitHub connected successfully.');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (params.has('github_error')) {
      setMessage(params.get('github_error') || 'GitHub connection failed.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  async function disconnect() {
    setMessage('');
    try {
      const response = await fetch('/api/github/disconnect', { method: 'POST', credentials: 'same-origin' });
      if (!response.ok) throw new Error('Disconnect failed');
      setUser(null);
      setStatus('disconnected');
      setMessage('GitHub disconnected from this Aether session.');
    } catch {
      setMessage('Could not disconnect GitHub. Please try again.');
    }
  }

  return (
    <section style={{ maxWidth: 1120, margin: '0 auto 18px', padding: '18px 20px', borderRadius: 16, border: '1px solid #263c55', background: 'linear-gradient(135deg,#101f32,#0b1726)', color: '#edf5ff', fontFamily: 'Arial,sans-serif', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 190, flex: '1 1 220px' }}>
          <div style={{ color: '#74baff', fontSize: 11, fontWeight: 800, letterSpacing: 2, marginBottom: 7 }}>AETHER · ACCOUNT CONNECTION</div>
          <div style={{ fontSize: 19, fontWeight: 750 }}>GitHub</div>
          <div style={{ color: '#aebed0', fontSize: 13, marginTop: 5 }}>
            {status === 'loading' ? 'Checking connection…' : status === 'connected' ? 'Connected as ' + (user?.login || 'GitHub user') : status === 'error' ? 'Connection status unavailable' : 'Connect your GitHub account securely.'}
          </div>
        </div>
        {status === 'connected' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {user?.avatarUrl && <img src={user.avatarUrl} alt="" width="38" height="38" style={{ borderRadius: '50%' }} />}
            <button onClick={disconnect} style={{ border: '1px solid #45617d', borderRadius: 10, background: '#172a40', color: '#edf5ff', padding: '11px 15px', fontWeight: 700 }}>Disconnect</button>
          </div>
        ) : (
          <a href="/api/github/login" style={{ display: 'inline-block', textDecoration: 'none', borderRadius: 10, background: '#2388ed', color: 'white', padding: '12px 17px', fontWeight: 750, fontSize: 14, opacity: status === 'loading' ? 0.7 : 1 }}>Connect GitHub</a>
        )}
      </div>
      {message && <p role="status" style={{ color: '#b9d7f5', fontSize: 13, margin: '12px 0 0' }}>{message}</p>}
      <p style={{ color: '#8297ad', fontSize: 11, lineHeight: 1.5, margin: '12px 0 0' }}>Your GitHub access token stays encrypted in an HttpOnly server cookie. It is never sent to the browser JavaScript.</p>
    </section>
  );
}
