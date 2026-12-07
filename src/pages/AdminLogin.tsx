import { AlertTriangle, ArrowLeft, Copy, Eye, EyeOff, LockKeyhole, ShieldCheck, Terminal, UserRound, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandLockup, TrinetraMark } from '../components/Brand';
import { useAdminAuth } from '../context/AdminAuthContext';
import { ApiError } from '../lib/api';

type ApiState = 'checking' | 'ok' | 'error';

export default function AdminLogin() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [diagnostics, setDiagnostics] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [apiState, setApiState] = useState<ApiState>('checking');
  const { login, session } = useAdminAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (session) navigate('/admin', { replace: true });
  }, [session, navigate]);

  useEffect(() => {
    let active = true;
    const base = import.meta.env.VITE_API_URL ?? '/api';
    fetch(`${base}/health`, { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then(() => { if (active) setApiState('ok'); })
      .catch(() => { if (active) setApiState('error'); });
    return () => { active = false; };
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setDiagnostics('');
    setCopied(false);
    if (!username.trim() || !password) {
      setError('Enter the administrator username and password.');
      return;
    }
    setBusy(true);
    const startedAt = new Date().toISOString();
    try {
      await login(username, password);
      navigate('/admin', { replace: true });
    } catch (cause) {
      const status = cause instanceof ApiError ? cause.status : 0;
      const endpoint = cause instanceof ApiError && cause.endpoint ? cause.endpoint : 'POST /auth/admin/login';
      const requestId = cause instanceof ApiError ? cause.requestId : undefined;
      const message = cause instanceof Error ? cause.message : 'Administrator sign-in failed. Check the API and database connection.';
      const details = cause instanceof ApiError && cause.details ? JSON.stringify(cause.details, null, 2) : 'None';
      const stack = cause instanceof Error ? cause.stack ?? 'No stack available.' : 'No stack available.';
      const report = [
        'THRINETRA Administrator Login Diagnostic',
        `Timestamp: ${startedAt}`,
        `Page: ${window.location.href}`,
        `API base: ${import.meta.env.VITE_API_URL ?? '/api'}`,
        `Endpoint: ${endpoint}`,
        `HTTP status: ${status}`,
        `Request ID: ${requestId ?? 'None'}`,
        `Browser online: ${navigator.onLine}`,
        `User agent: ${navigator.userAgent}`,
        `Message: ${message}`,
        `Server details: ${details}`,
        '',
        'Browser stack:',
        stack,
      ].join('\n');
      setError(message);
      setDiagnostics(report);
    } finally {
      setBusy(false);
    }
  };

  const copyDiagnostics = async () => {
    try {
      await navigator.clipboard.writeText(diagnostics);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="admin-login-page">
      <section className="admin-login-visual">
        <BrandLockup light />
        <div className="admin-login-visual-copy">
          <span className="admin-login-emblem"><TrinetraMark size={78} /></span>
          <span className="eyebrow">AUTHORIZED PERSONNEL ONLY</span>
          <h1>Secure network<br /><em>administration.</em></h1>
          <p>Member verification, safety reports, invitations and audit records are available only to authenticated administrators.</p>
        </div>
        <div className="admin-login-points">
          <span><ShieldCheck size={17} /> Role checked against the live database</span>
          <span><LockKeyhole size={17} /> Personal session, never a public demo</span>
          <span><AlertTriangle size={17} /> All management actions are audited</span>
        </div>
      </section>
      <section className="admin-login-form-side">
        <Link to="/login" className="admin-login-back"><ArrowLeft size={15} /> Member sign in</Link>
        <div className="admin-login-form-wrap">
          <span className="admin-login-icon"><ShieldCheck size={28} /></span>
          <span className="eyebrow">THRINETRA MANAGEMENT</span>
          <h2>Administrator sign in</h2>
          <p>Use your authorized admin credentials. Member accounts cannot access this console.</p>
          <form onSubmit={submit} className="admin-login-form">
            <label className="field"><span>Admin username</span><div className="input-wrap"><UserRound size={18} /><input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" placeholder="Enter admin username" required /></div></label>
            <label className="field"><span>Password</span><div className="input-wrap"><LockKeyhole size={18} /><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" placeholder="Enter admin password" required /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password visibility">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            {error && (
              <div className="admin-login-error" role="alert">
                <strong>Administrator sign-in failed</strong>
                <p>{error}</p>
                {diagnostics && (
                  <>
                    <details>
                      <summary><Terminal size={14} /> Technical details</summary>
                      <pre>{diagnostics}</pre>
                    </details>
                    <button type="button" className="admin-diagnostics-copy" onClick={copyDiagnostics}>
                      <Copy size={14} /> {copied ? 'Diagnostics copied' : 'Copy diagnostics'}
                    </button>
                  </>
                )}
              </div>
            )}
            <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? 'Verifying credentials…' : 'Sign in to admin console'}</button>
          </form>
          <div className={`admin-login-api-state ${apiState}`}>
            {apiState === 'ok' ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span>{apiState === 'checking' ? 'Checking API connection…' : apiState === 'ok' ? 'API connection healthy' : 'API connection failed — open Technical details after a login attempt'}</span>
          </div>
          <div className="admin-login-note"><LockKeyhole size={14} /><span>This route is not linked from public navigation. The API must have a live <code>DATABASE_URL</code> and a seeded administrator account.</span></div>
        </div>
        <p className="admin-login-footer">Protected THRINETRA administration · Session ends when this tab is closed</p>
      </section>
    </div>
  );
}
