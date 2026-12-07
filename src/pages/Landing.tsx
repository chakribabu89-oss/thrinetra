import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Code2,
  Database,
  Download,
  Eye,
  Flag,
  Github,
  Globe2,
  Headphones,
  HeartHandshake,
  KeyRound,
  LockKeyhole,
  MapPin,
  Menu,
  Mic,
  Navigation,
  Phone,
  Radio,
  Rocket,
  Server,
  ShieldCheck,
  Siren,
  Smartphone,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon, BrandLockup, TrinetraMark } from '../components/Brand';
import { DownloadButton } from '../components/DownloadButton';
import { PhoneFrame, StatusBar } from '../components/MobileLayout';

const features = [
  { icon: Siren, title: 'Emergency SOS', text: 'Voice trigger, GPS lookup, trusted-contact alerts and a clear emergency status screen.', tone: 'red' },
  { icon: Users, title: 'Nearby safety network', text: 'Find opted-in, verified colleagues on the same shift within a configurable radius.', tone: 'gold' },
  { icon: Flag, title: 'Anonymous Red Flag Board', text: 'Publish concerns immediately, detect patterns and escalate after six verified votes.', tone: 'blue' },
  { icon: Phone, title: 'Internet audio calls', text: 'WebRTC calling lets nearby colleagues coordinate without using regular call minutes.', tone: 'green' },
  { icon: MapPin, title: 'Metro station assist', text: 'Nearest-station suggestions from a local database, with manual correction for indoor GPS.', tone: 'violet' },
  { icon: ShieldCheck, title: 'Official support directory', text: 'Reach senior women officers and the designated Internal Committee through verified contacts.', tone: 'cyan' },
];

const principles = [
  { icon: Eye, title: 'Consent-first privacy', text: 'Location sharing is opt-in, reversible and never public to ordinary members.' },
  { icon: LockKeyhole, title: 'Verified access', text: 'Invitation-only registration plus administrator verification before member privileges.' },
  { icon: HeartHandshake, title: 'No false promises', text: 'Delivery status is honest. The interface never claims an alert was received without confirmation.' },
  { icon: BookOpen, title: 'Allegations, not guilt', text: 'Reports are clearly labelled. Six votes trigger review — never an automatic finding.' },
];

const faqs = [
  { q: 'Is THRINETRA an official CISF application?', a: 'No. This project is a concept and working prototype based on the supplied CISF women safety workflow. It is not affiliated with, approved by or endorsed by CISF. Any production use requires formal authorization, official data and security review.' },
  { q: 'What can I use in the free demo?', a: 'You can explore every mobile screen, simulate SOS, add trusted contacts, browse nearby colleagues, vote and comment on reports, and generate demo activation keys. The administrator console is separate and requires authorized administrator credentials. Demo member actions stay in your browser and do not send real alerts.' },
  { q: 'Can the website replace the Android app?', a: 'No. The website is a high-fidelity product preview and installable PWA. Locked-screen SOS, background location and SMS fallback require the native Android test build. It is built with Java and XML using Android framework APIs; real-device validation is still required.' },
  { q: 'How can it be hosted for free?', a: 'The React frontend can be deployed as a Render Static Site, and the Express API as a Render Web Service. Use a free-tier PostgreSQL provider such as Neon or Supabase for development. Free infrastructure is suitable for prototypes, not unmonitored safety-critical production.' },
  { q: 'What is included in the project?', a: 'A complete React + TypeScript mobile-app-style frontend, an Express API starter with JWT authentication and Prisma models, a responsive public website, admin dashboard demo, PWA support, deployment blueprint and Android build guidance.' },
];

export default function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="landing-page">
      <header className="site-header">
        <div className="container header-inner">
          <BrandLockup />
          <nav className={menuOpen ? 'site-nav open' : 'site-nav'}>
            <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
            <a href="#safety" onClick={() => setMenuOpen(false)}>Safety</a>
            <a href="#technology" onClick={() => setMenuOpen(false)}>Technology</a>
            <a href="#faq" onClick={() => setMenuOpen(false)}>FAQ</a>
            <Link to="/login" onClick={() => setMenuOpen(false)}>Sign in</Link>
          </nav>
          <div className="header-actions"><Link to="/app/home" className="button button-ghost desktop-only">Live demo</Link><DownloadButton className="button-small" label="Get the app" /><button className="menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu">{menuOpen ? <X size={22} /> : <Menu size={22} />}</button></div>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-grid-bg" />
          <div className="container hero-grid">
            <motion.div className="hero-copy" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
              <div className="hero-kicker"><span><ShieldCheck size={15} /></span> CISF WOMEN SAFETY NETWORK <i /> CONCEPT PREVIEW</div>
              <h1>Her safety.<br />Her network.<br /><em>Her strength.</em></h1>
              <p>THRINETRA connects CISF women personnel with emergency support, trusted colleagues and official help — designed for real shifts, real concerns and real peace of mind.</p>
              <div className="hero-actions"><DownloadButton label="Download for Android" /><Link to="/app/home" className="button button-outline"><Smartphone size={18} /> Explore live app</Link></div>
              <div className="hero-trust"><span><CheckCircle2 size={15} /> Invitation-only</span><span><CheckCircle2 size={15} /> Privacy-first</span><span><CheckCircle2 size={15} /> Offline-aware</span></div>
            </motion.div>
            <motion.div className="hero-visual" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.65, delay: 0.12 }}>
              <div className="hero-glow" />
              <PhoneFrame className="hero-phone">
                <StatusBar />
                <img src="/assets/thrinetra-home.png" alt="THRINETRA mobile app home screen" className="hero-phone-image" />
              </PhoneFrame>
              <motion.div className="floating-card float-sos" animate={{ y: [0, -8, 0] }} transition={{ duration: 4, repeat: Infinity }}><span><Siren size={20} /></span><div><strong>SOS ready</strong><small>Voice · GPS · Contacts</small></div><i /></motion.div>
              <motion.div className="floating-card float-network" animate={{ y: [0, 8, 0] }} transition={{ duration: 4.6, repeat: Infinity }}><span><Users size={20} /></span><div><strong>3 sisters nearby</strong><small>Verified · B Shift</small></div><CheckCircle2 size={17} className="text-green" /></motion.div>
              <div className="hero-emblem"><TrinetraMark size={68} /></div>
            </motion.div>
          </div>
          <div className="container hero-stats"><div><strong>1 km</strong><span>Default nearby radius</span></div><div><strong>30 sec</strong><span>Single-use activation key</span></div><div><strong>6+ votes</strong><span>Authorized review trigger</span></div><div><strong>24×7</strong><span>Safety companion</span></div></div>
        </section>

        <section className="trust-strip"><div className="container"><span>BUILT AROUND THE REALITIES OF A CISF SHIFT</span><div><p><Siren size={17} /> Emergency response</p><p><Navigation size={17} /> Late-night travel</p><p><Flag size={17} /> Workplace concerns</p><p><HeartHandshake size={17} /> Sisterhood support</p></div></div></section>

        <section id="features" className="section features-section">
          <div className="container">
            <div className="section-intro"><span className="eyebrow">ONE CONNECTED SAFETY NETWORK</span><h2>Everything she needs.<br /><em>Nothing she does not.</em></h2><p>Purpose-built modules work together without overwhelming the user. Every critical action stays within reach.</p></div>
            <div className="feature-grid">{features.map(({ icon: Icon, title, text, tone }, index) => <motion.article className={`feature-card feature-${tone}`} key={title} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.05 }}><span className="feature-number">0{index + 1}</span><span className="feature-icon"><Icon size={25} /></span><h3>{title}</h3><p>{text}</p><Link to="/app/home">Explore module <ArrowRight size={15} /></Link></motion.article>)}</div>
          </div>
        </section>

        <section id="safety" className="section safety-section">
          <div className="container safety-grid">
            <div className="safety-visual">
              <div className="safety-orbit"><TrinetraMark size={120} /></div>
              <div className="safety-ring ring-a" /><div className="safety-ring ring-b" />
              <div className="safety-node node-a"><Mic size={20} /><span>Voice trigger</span></div>
              <div className="safety-node node-b"><MapPin size={20} /><span>Location</span></div>
              <div className="safety-node node-c"><Users size={20} /><span>Trusted circle</span></div>
              <div className="safety-node node-d"><Phone size={20} /><span>112</span></div>
            </div>
            <div className="safety-copy"><span className="eyebrow">SAFETY WITHOUT COMPROMISE</span><h2>Powerful protection.<br /><em>Thoughtful privacy.</em></h2><p>Safety tools are only useful when they are trustworthy. THRINETRA is designed around informed consent, accurate status and authorized oversight.</p><div className="principle-list">{principles.map(({ icon: Icon, title, text }) => <div key={title}><span><Icon size={20} /></span><div><h3>{title}</h3><p>{text}</p></div></div>)}</div></div>
          </div>
        </section>

        <section className="section scenario-section">
          <div className="container">
            <div className="section-intro centered"><span className="eyebrow">DESIGNED FOR REAL MOMENTS</span><h2>From the last metro<br />to the <em>first call for help.</em></h2></div>
            <div className="scenario-grid">
              <article><span className="scenario-icon"><Navigation size={27} /></span><small>11:42 PM · BLUE LINE</small><h3>A missed metro. A safer way home.</h3><p>Ananya enables B Shift availability, sees a verified colleague 240 metres away and connects through an in-app call.</p><div className="scenario-flow"><span>Shift on</span><i /><span>Nearby match</span><i /><span>Secure call</span></div></article>
              <article><span className="scenario-icon red"><Siren size={27} /></span><small>ANYTIME · ANYWHERE</small><h3>One phrase starts support.</h3><p>“Help Help Help” activates the SOS sequence: location lookup, trusted-contact alerts and immediate access to 112.</p><div className="scenario-flow"><span>Voice trigger</span><i /><span>GPS</span><i /><span>Alert</span></div></article>
              <article><span className="scenario-icon blue"><Flag size={27} /></span><small>ANONYMOUS · VERIFIED VOTES</small><h3>A concern becomes a pattern.</h3><p>Women share factual experiences anonymously. Six verified votes trigger authorized review — never an automatic verdict.</p><div className="scenario-flow"><span>Report</span><i /><span>Support</span><i /><span>Review</span></div></article>
            </div>
          </div>
        </section>

        <section id="technology" className="section technology-section">
          <div className="container">
            <div className="technology-head"><div><span className="eyebrow">MODERN, MAINTAINABLE, DEPLOYABLE</span><h2>Built with technology<br />that <em>earns trust.</em></h2></div><p>A clean separation between the mobile experience, backend services and native Android capabilities.</p></div>
            <div className="tech-grid">
              <article><span className="tech-icon"><Smartphone size={24} /></span><div><small>MOBILE EXPERIENCE</small><h3>Native Android · Java + XML</h3><p>Framework-only permissions, foreground recognition, SMS/GPS SOS, durable server-receipt retries and a home-screen widget.</p><div className="tech-tags"><span>Android</span><span>Java</span><span>Direct APK build</span></div></div></article>
              <article><span className="tech-icon"><Code2 size={24} /></span><div><small>WEB PREVIEW</small><h3>React + TypeScript + Vite</h3><p>A fast, accessible, mobile-first PWA with every product screen and interactive demo flows.</p><div className="tech-tags"><span>React</span><span>TypeScript</span><span>PWA</span></div></div></article>
              <article><span className="tech-icon"><Server size={24} /></span><div><small>BACKEND</small><h3>Node.js + Express + WebSockets</h3><p>JWT authentication, role-based access, SOS processing, real-time events and audit trails.</p><div className="tech-tags"><span>Node.js</span><span>Express</span><span>Socket.IO</span></div></div></article>
              <article><span className="tech-icon"><Database size={24} /></span><div><small>DATA</small><h3>PostgreSQL + Prisma</h3><p>Managed relational data for accounts, invitations, reports, votes, officers and protected audit records.</p><div className="tech-tags"><span>PostgreSQL</span><span>Prisma</span><span>Socket.IO</span></div></div></article>
            </div>
            <div className="hosting-banner"><div className="hosting-icon"><Cloud size={30} /></div><div><span className="eyebrow">FREE TO START</span><h3>Deploy the prototype on Render.</h3><p>Static frontend + Node API + free-tier PostgreSQL. The included blueprint and guide walk you through every step.</p></div><Link to="/guide" className="button button-outline">Read the build guide <ArrowRight size={17} /></Link></div>
          </div>
        </section>

        <section className="section screens-section">
          <div className="container"><div className="section-intro centered"><span className="eyebrow">EVERY SCREEN, APP-LIKE</span><h2>A familiar experience.<br /><em>A more focused purpose.</em></h2><p>Explore the complete interactive prototype — from onboarding to the admin console.</p></div><div className="screen-showcase">
            <Link to="/app/home" className="showcase-card"><div className="showcase-mock home-mock"><div className="mock-top"><TrinetraMark size={24} /><span>THRINETRA</span><BellRing size={14} /></div><div className="mock-sos"><Siren size={25} /><strong>SOS</strong></div><div className="mock-grid">{Array.from({ length: 4 }).map((_, index) => <i key={index} />)}</div><div className="mock-panel"><span /><span /><span /></div></div><div><strong>Home & SOS</strong><span>Emergency actions within one tap</span></div></Link>
            <Link to="/app/nearby" className="showcase-card"><div className="showcase-mock nearby-mock"><div className="mock-map"><i /><i /><i /><span className="mock-you" />{Array.from({ length: 3 }).map((_, index) => <span key={index} className={`mock-person p${index}`} />)}</div><div className="mock-list"><span /><span /><span /></div></div><div><strong>Nearby sisters</strong><span>Consent-based shift matching</span></div></Link>
            <Link to="/app/reports" className="showcase-card"><div className="showcase-mock report-mock"><div className="mock-report"><Flag size={18} /><span><strong>Red Flag Board</strong><small>Anonymous · Verified votes</small></span></div>{Array.from({ length: 3 }).map((_, index) => <div className="mock-report-card" key={index}><i /><span><b /><b /><b /></span></div>)}</div><div><strong>Red Flag Board</strong><span>Pattern detection with safeguards</span></div></Link>
            <Link to="/app/officers" className="showcase-card"><div className="showcase-mock officers-mock"><div className="mock-officer-mark"><ShieldCheck size={26} /></div><strong>Official support</strong>{Array.from({ length: 3 }).map((_, index) => <div className="mock-officer-row" key={index}><i /><span><b /><b /></span><Phone size={12} /></div>)}</div><div><strong>Support directory</strong><span>Verified public contacts only</span></div></Link>
          </div></div>
        </section>

        <section id="faq" className="section faq-section"><div className="container faq-grid"><div><span className="eyebrow">GOOD QUESTIONS</span><h2>Clarity before<br /><em>you download.</em></h2><p>This is a working concept, not a claim of official approval. Here is what that means.</p><Link to="/guide" className="text-link">Read safety & build principles <ArrowRight size={16} /></Link></div><div className="faq-list-public">{faqs.map((faq, index) => <article className={openFaq === index ? 'open' : ''} key={faq.q}><button onClick={() => setOpenFaq(openFaq === index ? null : index)}><span>{faq.q}</span><ChevronDown size={18} /></button><AnimatePresence initial={false}>{openFaq === index && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}><p>{faq.a}</p></motion.div>}</AnimatePresence></article>)}</div></div></section>

        <section className="download-section"><div className="container download-card"><div className="download-emblem"><TrinetraMark size={90} /></div><div className="download-copy"><span className="eyebrow">STAY SAFE · STAY ALERT · STAY EMPOWERED</span><h2>Your safety network.<br /><em>One tap away.</em></h2><p>Download the native Android test build, install the PWA, or follow the deployment and real-device testing guide.</p><div className="download-actions"><DownloadButton label="Download app" /><Link to="/app/home" className="button button-outline">Try the live demo <ArrowRight size={17} /></Link></div><div className="download-meta"><span><Smartphone size={14} /> Android 9+</span><span><Zap size={14} /> PWA ready</span><span><ShieldCheck size={14} /> Demo data only</span></div></div><div className="download-app-icon"><AppIcon size={150} /><span>THRINETRA</span><small>v0.1.0 test build</small></div></div></section>
      </main>

      <footer className="site-footer"><div className="container footer-main"><div><BrandLockup light /><p>A secure safety and support network concept for CISF women personnel. Built around trust, privacy and sisterhood.</p></div><div><strong>Product</strong><a href="#features">Features</a><Link to="/app/home">Live demo</Link><Link to="/app/officers">Support directory</Link><Link to="/guide">Build guide</Link></div><div><strong>Trust</strong><Link to="/privacy">Privacy policy</Link><Link to="/terms">Terms of use</Link><Link to="/principles">Safety principles</Link><a href="#faq">FAQ</a></div><div><strong>Connect</strong><a href="mailto:hello@thrinetra.example">Contact</a><a href="https://render.com" target="_blank" rel="noreferrer">Render hosting</a><a href="https://neon.tech" target="_blank" rel="noreferrer">Neon database</a></div></div><div className="container footer-bottom"><span>© 2026 THRINETRA. Concept project. Not affiliated with or endorsed by CISF.</span><span>Made for her safety. Designed for her dignity.</span></div></footer>
    </div>
  );
}
