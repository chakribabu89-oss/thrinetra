import { ArrowLeft, CheckCircle2, Cloud, Code2, Database, Download, KeyRound, LockKeyhole, ShieldCheck, Smartphone, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLockup, TrinetraMark } from '../components/Brand';
import { DownloadButton } from '../components/DownloadButton';

function PublicPageShell({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="public-info-page">
      <header className="simple-header"><div className="container"><BrandLockup /><Link to="/" className="text-link"><ArrowLeft size={16} /> Back to home</Link></div></header>
      <main className="container public-info-wrap"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p className="public-info-intro">{intro}</p>{children}</main>
      <footer className="simple-footer"><div className="container"><span>© 2026 THRINETRA · Concept project, not an official CISF service.</span><Link to="/">Home</Link></div></footer>
    </div>
  );
}

export function PrivacyPage() {
  return <PublicPageShell eyebrow="PRIVACY BY DESIGN" title="Privacy Policy" intro="THRINETRA is designed to collect as little sensitive information as possible and to keep location and report data under member control."><div className="legal-content">
    <section><h2>1. Information in the demo</h2><p>This preview stores demo account details, contacts, reports, settings and alerts in your browser’s local storage. It does not transmit these demo actions to a server. You can clear them by clearing site data.</p></section>
    <section><h2>2. Location information</h2><p>Location sharing is opt-in. Nearby visibility can be disabled independently. A production implementation must request foreground and background permissions only when required, explain their purpose and allow immediate revocation.</p></section>
    <section><h2>3. Anonymous reporting</h2><p>Ordinary members must not see the identity of a report author. Protected audit information may be retained for authorized investigation under a documented access policy. Reports are unverified allegations until reviewed through an official process.</p></section>
    <section><h2>4. Emergency delivery</h2><p>No app can guarantee delivery when neither mobile data nor cellular SMS is available. Status screens must distinguish attempted, queued, sent and confirmed delivery.</p></section>
    <section><h2>5. Production requirements</h2><p>Before real deployment: complete a data-protection assessment, define retention periods, encrypt sensitive records, implement role-based access and audit logging, publish official contact channels and obtain organizational authorization.</p></section>
  </div></PublicPageShell>;
}

export function TermsPage() {
  return <PublicPageShell eyebrow="RESPONSIBLE USE" title="Terms of Use" intro="THRINETRA is a concept and demonstration platform. It must not be used as a substitute for emergency services or as a tool for making unverified public accusations."><div className="legal-content">
    <section><h2>1. No official affiliation</h2><p>This project is not affiliated with, approved by or endorsed by the Central Industrial Security Force. Official names, workflows and visual references are used only to communicate the supplied concept.</p></section>
    <section><h2>2. Emergency use</h2><p>In immediate danger in India, call 112. Demo SOS actions are simulated and do not alert police, contacts or any authority.</p></section>
    <section><h2>3. Report content</h2><p>Users must submit factual concerns only. Threats, personal contact details, addresses, abusive content, duplicate voting and automated voting are prohibited.</p></section>
    <section><h2>4. Verification and escalation</h2><p>Six verified votes trigger an escalation workflow for authorized review. They do not establish guilt and must not be presented as a disciplinary finding.</p></section>
    <section><h2>5. Production readiness</h2><p>A production release requires formal authorization, security review, real-device testing, monitored infrastructure, official directory data, backups, incident response and a correction/appeal process.</p></section>
  </div></PublicPageShell>;
}

export function PrinciplesPage() {
  const principles = [
    { icon: ShieldCheck, title: 'Safety before features', text: 'Every feature must improve a real safety outcome without creating false confidence.' },
    { icon: KeyRound, title: 'Verified, not assumed', text: 'An invitation key proves invitation only. CISF identity requires a separate authorized verification process.' },
    { icon: LockKeyhole, title: 'Minimum necessary data', text: 'Collect, expose and retain only what a specific feature needs, with clear consent and access controls.' },
    { icon: Cloud, title: 'Honest delivery status', text: 'Never claim that help is coming or a complaint was received unless the receiving system confirms it.' },
    { icon: Smartphone, title: 'Native where it matters', text: 'SMS, locked-screen alerts, background execution and reliable permissions require native Android capabilities.' },
    { icon: Database, title: 'Auditable oversight', text: 'Admins need protected audit records, session revocation and clear escalation logs — not pre-approval of ordinary reports.' },
  ];
  return <PublicPageShell eyebrow="DEVELOPMENT PRINCIPLES" title="Safety principles" intro="A safety application must be engineered and governed as a safety product, not treated as a normal demo once it reaches real users."><div className="public-principle-grid">{principles.map(({ icon: Icon, title, text }) => <article key={title}><span><Icon size={23} /></span><h2>{title}</h2><p>{text}</p></article>)}</div><div className="notice notice-gold"><ShieldCheck size={20} /><span>Before deployment, test real SMS delivery, location accuracy, locked-screen behaviour, battery restrictions, account security and escalation delivery on physical devices.</span></div></PublicPageShell>;
}

export function BuildGuidePage() {
  return <PublicPageShell eyebrow="BUILD · DEPLOY · TEST" title="Build & hosting guide" intro="The project includes a deployable web preview, API starter and native Android test APK. Physical-device validation and an authorized production release are still required."><div className="build-guide-actions"><DownloadButton label="Download guide" /><Link to="/app/home" className="button button-outline">Open live demo</Link></div><div className="build-steps">
    <article><span>01</span><div><h2>Run the web preview</h2><pre><code>{`npm install\nnpm run dev`}</code></pre><p>Open the local Vite URL. The app uses demo data and browser storage.</p></div></article>
    <article><span>02</span><div><h2>Start the API</h2><pre><code>{`cd server\nnpm install\ncp .env.example .env\nnpx prisma generate\nnpm run dev`}</code></pre><p>Set a PostgreSQL connection string and a strong JWT secret.</p></div></article>
    <article><span>03</span><div><h2>Deploy on Render</h2><p>Create a Blueprint from <code>render.yaml</code>. One Node Web Service serves the React website, Express API and Socket.IO together. Add the pooled and direct Neon URLs plus a strong <code>ADMIN_PASSWORD</code>.</p></div></article>
    <article><span>04</span><div><h2>Add a managed database</h2><p>Use Neon, Supabase or another PostgreSQL provider. Copy the connection string into <code>DATABASE_URL</code> and run Prisma migrations before production use.</p></div></article>
    <article><span>05</span><div><h2>Build the Kotlin Android app</h2><p>Use the included <code>android-native/build-apk.sh</code>. It compiles the Kotlin full-client launcher and Java safety core with <code>aapt2</code>, <code>kotlinc</code>, <code>javac</code>, <code>d8</code>, <code>zipalign</code> and <code>apksigner</code>—no Gradle or AndroidX. Replace the debug key before a release.</p></div></article>
    <article><span>06</span><div><h2>Test before distributing an APK</h2><p>Complete real-device drills for SOS delivery, background restrictions, indoor GPS, low battery, no-data/no-SMS scenarios, session revocation and escalation notifications.</p></div></article>
  </div><div className="notice notice-red"><ShieldCheck size={20} /><span>Free hosting is appropriate for development and demonstrations. A safety-critical production system requires dependable uptime, monitoring, backups, incident response and organizational ownership.</span></div></PublicPageShell>;
}
