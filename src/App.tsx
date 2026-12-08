import { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { CallProvider } from './context/CallContext';
import { AdminAuthProvider, useAdminAuth } from './context/AdminAuthContext';
import { Toast } from './components/Toast';
import { MobileLayout } from './components/MobileLayout';
import { BrandLockup } from './components/Brand';
import Landing from './pages/Landing';
import { LoginPage, RegisterPage } from './pages/Auth';
import Home from './pages/Home';
import Contacts from './pages/Contacts';
import Commands from './pages/Commands';
import Nearby from './pages/Nearby';
import Calls from './pages/Calls';
import Reports from './pages/Reports';
import Officers from './pages/Officers';
import { SafetyPage, SettingsPage } from './pages/Safety';
import Alerts from './pages/Alerts';
import { GuidePage, SupportPage } from './pages/Guide';
import Profile, { MorePage } from './pages/Profile';
import Admin from './pages/Admin';
import AdminLogin from './pages/AdminLogin';
import { BuildGuidePage, PrinciplesPage, PrivacyPage, TermsPage } from './pages/PublicInfo';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  return null;
}

function AppSessionGate({ children }: { children: React.ReactNode }) {
  const { liveMode } = useApp();
  let appMode = false;
  try {
    appMode = localStorage.getItem('thrinetra:app-mode') === '1'
      || new URLSearchParams(window.location.search).get('source') === 'app';
  } catch { /* Storage may be unavailable; the web demo remains accessible. */ }
  if (appMode && !liveMode) return <Navigate to="/login?source=app" replace />;
  return <>{children}</>;
}

const withApp = (page: React.ReactNode) => <AppSessionGate><MobileLayout>{page}</MobileLayout></AppSessionGate>;

function ProtectedAdmin() {
  const { session, checking } = useAdminAuth();
  if (checking) return <div className="admin-loading"><BrandLockup light /><p>Verifying administrator session…</p></div>;
  if (!session) return <AdminLogin />;
  return <Admin />;
}

function NotFound() {
  return <div className="not-found"><BrandLockup /><span>404</span><h1>This path is not on the network.</h1><p>The page you requested does not exist.</p><Link to="/" className="button button-primary">Return home</Link></div>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <CallProvider>
        <AdminAuthProvider>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/app/home" element={withApp(<Home />)} />
          <Route path="/app/contacts" element={withApp(<Contacts />)} />
          <Route path="/app/commands" element={withApp(<Commands />)} />
          <Route path="/app/nearby" element={withApp(<Nearby />)} />
          <Route path="/app/calls" element={withApp(<Calls />)} />
          <Route path="/app/reports" element={withApp(<Reports />)} />
          <Route path="/app/officers" element={withApp(<Officers />)} />
          <Route path="/app/safety" element={withApp(<SafetyPage />)} />
          <Route path="/app/settings" element={withApp(<SettingsPage />)} />
          <Route path="/app/alerts" element={withApp(<Alerts />)} />
          <Route path="/app/guide" element={withApp(<GuidePage />)} />
          <Route path="/app/support" element={withApp(<SupportPage />)} />
          <Route path="/app/profile" element={withApp(<Profile />)} />
          <Route path="/app/more" element={withApp(<MorePage />)} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<ProtectedAdmin />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/principles" element={<PrinciplesPage />} />
          <Route path="/guide" element={<BuildGuidePage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <Toast />
        </AdminAuthProvider>
        </CallProvider>
      </AppProvider>
    </BrowserRouter>
  );
}
