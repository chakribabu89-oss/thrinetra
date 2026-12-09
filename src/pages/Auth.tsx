import { Eye, EyeOff, KeyRound, LockKeyhole, Mail, MapPin, ShieldCheck, ShieldHalf, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TrinetraMark } from '../components/Brand';
import { Modal } from '../components/UI';
import { useApp } from '../context/AppContext';
import { metroLines, type MetroLine } from '../data';

function isAppAuthMode() {
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('source') === 'app';
    if (fromQuery) localStorage.setItem('thrinetra:app-mode', '1');
    return fromQuery || localStorage.getItem('thrinetra:app-mode') === '1';
  } catch {
    return false;
  }
}

export function AuthShell({ children, mode }: { children: React.ReactNode; mode: 'login' | 'register' }) {
  const isApp = isAppAuthMode();
  return (
    <div className={`auth-page auth-exact ${isApp ? 'auth-in-app' : ''}`}>
      <div className="auth-phone">
        <section className="auth-form-side">
          {!isApp && <Link to="/" className="auth-back">← Back to website</Link>}
          <div className="auth-form-wrap">
            <div className="auth-emblem"><TrinetraMark size={66} /></div>
            <span className="eyebrow">{mode === 'login' ? 'WELCOME BACK' : 'JOIN THE NETWORK'}</span>
            <h2>{mode === 'login' ? 'Welcome Back' : 'Create Your Account'}</h2>
            <p className="auth-subtitle">{mode === 'login' ? 'Login to your Thrinetra account' : 'Join Thrinetra and stay safe'}</p>
            {children}
            {mode === 'login' && (
              <div className="admin-entrance-row">
                <span>Network administrator?</span>
                <Link to="/admin/login" className="admin-entrance-icon" aria-label="Administrator sign in" title="Administrator sign in">
                  <ShieldHalf size={17} />
                  <span className="admin-entrance-tooltip">Admin sign in</span>
                </Link>
              </div>
            )}
          </div>
          <p className="auth-footer">© 2026 THRINETRA · Stay Safe · Stay Alert · Stay Empowered</p>
        </section>
      </div>
    </div>
  );
}

export function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { login, liveMode } = useApp();
  const navigate = useNavigate();
  const appSuffix = isAppAuthMode() ? '?source=app' : '';

  useEffect(() => {
    if (liveMode) navigate('/app/home', { replace: true });
  }, [liveMode, navigate]);

  if (liveMode) {
    return (
      <div className="auth-page auth-exact auth-in-app">
        <div className="auth-phone">
          <section className="auth-form-side">
            <div className="auth-form-wrap">
              <div className="auth-emblem"><TrinetraMark size={66} /></div>
              <p className="auth-subtitle">Opening THRINETRA…</p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!username.trim() || !password) return setError('Enter your username and password.');
    setBusy(true);
    try {
      await login(username, password);
      navigate('/app/home');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign in failed. Check the API and database connection.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell mode="login">
      <form onSubmit={submit} className="auth-form">
        <label className="field"><span>Username</span><div className="input-wrap"><UserRound size={18} /><input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter your username" autoComplete="username" required /></div></label>
        <label className="field"><span>Password</span><div className="input-wrap"><LockKeyhole size={18} /><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" required /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Toggle password visibility">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="button button-primary button-full auth-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button>
        <button type="button" className="auth-forgot" onClick={() => setForgotOpen(true)}>Forgot Password?</button>
        <p className="auth-switch">New to THRINETRA? <Link to={`/register${appSuffix}`}>Create an account</Link></p>
      </form>
      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Reset your password">
        <p className="form-help">In production, a single-use reset link is sent to your registered contact method. This demo does not send email.</p>
        <label className="field"><span>Username</span><div className="input-wrap"><Mail size={18} /><input placeholder="Your CISF username" /></div></label>
        <button className="button button-primary button-full" onClick={() => setForgotOpen(false)}>Request reset link</button>
      </Modal>
    </AuthShell>
  );
}

export function RegisterPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [line, setLine] = useState<MetroLine>('Blue Line');
  const [activationKey, setActivationKey] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { register } = useApp();
  const navigate = useNavigate();
  const appSuffix = isAppAuthMode() ? '?source=app' : '';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) return setError('Use at least 8 characters for your password.');
    if (password !== confirm) return setError('Your passwords do not match.');
    if (!accepted) return setError('Please accept the Terms of Use and Privacy Policy.');
    setBusy(true);
    try {
      await register(username, password, line, activationKey);
      navigate('/app/home');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Registration failed. Check the activation key and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell mode="register">
      <form onSubmit={submit} className="auth-form auth-register-form">
        <label className="field"><span>Username</span><div className="input-wrap"><UserRound size={18} /><input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter a username" required /></div></label>
        <label className="field"><span>Password</span><div className="input-wrap"><LockKeyhole size={18} /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Minimum 8 characters" required /></div></label>
        <label className="field"><span>Confirm Password</span><div className="input-wrap"><LockKeyhole size={18} /><input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="Confirm your password" required /></div></label>
        <label className="field"><span>Delhi Metro Line</span><div className="input-wrap"><MapPin size={18} /><select value={line} onChange={(event) => setLine(event.target.value as MetroLine)}>{metroLines.map((item) => <option key={item}>{item}</option>)}</select></div></label>
        <label className="field"><span>Activation Key</span><div className="input-wrap"><KeyRound size={18} /><input value={activationKey} onChange={(event) => setActivationKey(event.target.value.toUpperCase())} placeholder="THRIN-XXXX-XXX" required /></div><small className="field-hint">Single-use key · expires after 30 seconds</small></label>
        <label className="check-label terms-check"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /><span>I agree to the <Link to="/terms">Terms of Use</Link> and <Link to="/privacy">Privacy Policy</Link>.</span></label>
        {error && <div className="form-error">{error}</div>}
        <button className="button button-primary button-full auth-submit" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create Account'}</button>
        <div className="auth-divider"><span>or</span></div>
        <p className="auth-switch">Already have an account? <Link to={`/login${appSuffix}`}>Login</Link></p>
      </form>
      <div className="auth-security-note"><ShieldCheck size={15} /><span>Invitation-only · Full member access activates immediately</span></div>
    </AuthShell>
  );
}
