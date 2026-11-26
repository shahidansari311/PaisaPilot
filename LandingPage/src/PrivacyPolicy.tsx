import { useState } from 'react'
import {
  ShieldCheck,
  Lock,
  Database,
  Smartphone,
  Share2,
  FileText,
  Mail,
  Phone,
  ArrowLeft,
  Sun,
  Moon,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  ExternalLink,
  EyeOff,
  Bell,
  FolderDown,
  MessageSquareText,
  Globe,
  Info
} from 'lucide-react'

function Github({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0C17.3 4.7 18.3 5 18.3 5c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5Z"/>
    </svg>
  )
}

function Linkedin({ className = '' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path>
      <rect x="2" y="9" width="4" height="12"></rect>
      <circle cx="4" cy="4" r="2"></circle>
    </svg>
  )
}

function Twitter({ className = '' }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z"></path>
    </svg>
  )
}

interface PrivacyPolicyProps {
  light: boolean
  onToggleTheme: () => void
  onNavigateHome: () => void
}

export default function PrivacyPolicy({ light, onToggleTheme, onNavigateHome }: PrivacyPolicyProps) {
  const [activeSection, setActiveSection] = useState('summary')
  const ext = { target: '_blank', rel: 'noreferrer' }
  const REPO = 'https://github.com/shahidansari311/PaisaPilot'

  const scrollTo = (id: string) => {
    setActiveSection(id)
    const el = document.getElementById(id)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-night font-sans text-ink antialiased selection:bg-mint/30">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-line/60 bg-night/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={onNavigateHome}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel/60 px-3 py-2 text-xs font-semibold text-fog transition hover:border-mint/50 hover:text-ink sm:text-sm"
              aria-label="Return to homepage"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Home</span>
            </button>
            <div className="h-4 w-px bg-line" />
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault()
                onNavigateHome()
              }}
              className="flex items-center gap-2 font-display font-bold text-ink"
            >
              <img src="/icon.png" alt="PaisaPilot logo" className="h-7 w-7 rounded-lg" />
              <span className="hidden sm:inline">Paisa<span className="text-mint">Pilot</span></span>
            </a>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="mailto:shahidansari945256@gmail.com"
              className="hidden items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-fog transition hover:border-mint/50 hover:text-ink md:flex"
            >
              <Mail className="h-3.5 w-3.5 text-mint" />
              <span>shahidansari945256@gmail.com</span>
            </a>
            <button
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="grid h-9 w-9 place-items-center rounded-xl border border-line transition hover:border-mint/50"
            >
              {light ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-gold" />}
            </button>
            <a
              href={REPO}
              {...ext}
              className="grid h-9 w-9 place-items-center rounded-xl border border-line transition hover:border-mint/50 sm:w-auto sm:px-3 sm:py-2"
              title="View on GitHub"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <Github className="h-4 w-4" />
                <span className="hidden sm:inline">GitHub</span>
              </span>
            </a>
          </div>
        </div>
      </header>

      {/* Hero Header */}
      <section className="relative border-b border-line/60 bg-gradient-to-b from-navy to-night px-5 py-12 sm:px-6 sm:py-16 md:py-20">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgba(168,85,247,.15),transparent)]" />
        <div className="relative mx-auto max-w-4xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-mint/30 bg-mint/10 px-3.5 py-1.5 text-xs font-semibold text-mint">
            <ShieldCheck className="h-4 w-4" />
            <span>Official Policy · Google Play Compliant</span>
          </div>
          <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight sm:text-5xl md:text-6xl">
            Privacy Policy
          </h1>
          <p className="mt-4 text-base text-fog sm:text-lg">
            For the <span className="font-semibold text-ink">PaisaPilot</span> mobile application and services
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-fog sm:text-sm">
            <span>Effective Date: <strong className="text-ink">November 26, 2026</strong></span>
            <span>•</span>
            <span>Last Updated: <strong className="text-ink">November 26, 2026</strong></span>
            <span>•</span>
            <span>Developer: <strong className="text-ink">Shahid Ansari</strong></span>
          </div>

          {/* Quick Contact Card */}
          <div className="mt-8 rounded-2xl border border-mint/20 bg-panel/70 p-4 backdrop-blur sm:p-6 text-left">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-mint">Developer & Data Controller</p>
                <h2 className="mt-1 font-display text-lg font-bold sm:text-xl">Shahid Ansari</h2>
                <p className="text-xs text-fog sm:text-sm">Independent Developer · Uttar Pradesh, India</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="tel:8858369783"
                  className="inline-flex items-center gap-2 rounded-xl border border-line bg-navy px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-mint hover:bg-mint/10"
                >
                  <Phone className="h-3.5 w-3.5 text-mint" />
                  <span>+91 8858369783</span>
                </a>
                <a
                  href="mailto:shahidansari945256@gmail.com"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-mint to-emerald px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Send Email</span>
                </a>
                <a
                  href="https://wa.me/918858369783"
                  {...ext}
                  className="inline-flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2 text-xs font-semibold text-success transition hover:bg-success/20"
                >
                  <MessageSquareText className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Layout */}
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[260px_1fr]">
          
          {/* Table of Contents / Sidebar */}
          <aside className="hidden lg:block">
            <div className="sticky top-20 rounded-2xl border border-line bg-panel/50 p-5 backdrop-blur">
              <p className="font-display text-xs font-bold uppercase tracking-wider text-fog">Policy Navigation</p>
              <nav className="mt-3 flex flex-col gap-1 text-sm">
                {[
                  { id: 'summary', label: '1. Summary & Core Pillars' },
                  { id: 'developer-info', label: '2. Developer Information' },
                  { id: 'data-collection', label: '3. Data We Collect & Store' },
                  { id: 'sms-parser', label: '4. SMS Parser Disclosures' },
                  { id: 'cloud-sync', label: '5. Shared Groups & Sync' },
                  { id: 'permissions', label: '6. App Permissions' },
                  { id: 'third-party', label: '7. Third-Party Services' },
                  { id: 'data-deletion', label: '8. Data Retention & Deletion' },
                  { id: 'security', label: '9. Security Standards' },
                  { id: 'children', label: "10. Children's Privacy" },
                  { id: 'changes', label: '11. Changes to this Policy' },
                  { id: 'contact', label: '12. Contact Details' },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => scrollTo(item.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      activeSection === item.id
                        ? 'bg-mint/15 font-semibold text-mint'
                        : 'text-fog hover:bg-line/40 hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>
          </aside>

          {/* Privacy Content Sections */}
          <main className="space-y-12 text-sm leading-relaxed text-fog sm:text-base">

            {/* 1. Summary & Core Pillars */}
            <section id="summary" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">1</span>
                <h2>Summary & Core Privacy Pillars</h2>
              </div>
              <p>
                <strong>PaisaPilot</strong> is an offline-first, open-source personal finance application created by <strong>Shahid Ansari</strong>.
                We believe your personal financial history is private and belongs strictly to you.
              </p>

              <div className="grid gap-3 sm:grid-cols-2 pt-2">
                <div className="rounded-2xl border border-line bg-panel/60 p-4">
                  <div className="flex items-center gap-2 text-success">
                    <Database className="h-5 w-5" />
                    <strong className="text-ink">100% Local-First Storage</strong>
                  </div>
                  <p className="mt-2 text-xs leading-normal text-fog sm:text-sm">
                    Personal transactions, budgets, salary cycles, and accounts remain stored exclusively on your device inside an offline SQLite database.
                  </p>
                </div>

                <div className="rounded-2xl border border-line bg-panel/60 p-4">
                  <div className="flex items-center gap-2 text-mint">
                    <EyeOff className="h-5 w-5" />
                    <strong className="text-ink">Zero Background SMS Reading</strong>
                  </div>
                  <p className="mt-2 text-xs leading-normal text-fog sm:text-sm">
                    We do not request Android <code className="rounded bg-night px-1 py-0.5 text-xs text-mint">READ_SMS</code> permissions. SMS parsing only works when you manually paste SMS text into the app.
                  </p>
                </div>

                <div className="rounded-2xl border border-line bg-panel/60 p-4">
                  <div className="flex items-center gap-2 text-gold">
                    <Lock className="h-5 w-5" />
                    <strong className="text-ink">No Ads & No Data Selling</strong>
                  </div>
                  <p className="mt-2 text-xs leading-normal text-fog sm:text-sm">
                    We never sell, rent, monetize, or broker your personal or financial information to third-party ad networks or data brokers.
                  </p>
                </div>

                <div className="rounded-2xl border border-line bg-panel/60 p-4">
                  <div className="flex items-center gap-2 text-violet">
                    <CheckCircle2 className="h-5 w-5" />
                    <strong className="text-ink">Open Source Transparency</strong>
                  </div>
                  <p className="mt-2 text-xs leading-normal text-fog sm:text-sm">
                    The entire codebase is publicly available on GitHub for independent audit, verification, and community review.
                  </p>
                </div>
              </div>
            </section>

            {/* 2. Developer Information */}
            <section id="developer-info" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">2</span>
                <h2>Developer & Data Controller Details</h2>
              </div>
              <p>
                For the purposes of applicable data protection regulations (including Google Play User Data policies, Indian Digital Personal Data Protection Act, and GDPR where applicable), the data controller responsible for the PaisaPilot application is:
              </p>
              <div className="rounded-2xl border border-line bg-panel/40 p-5">
                <dl className="grid gap-3 sm:grid-cols-2 text-xs sm:text-sm">
                  <div>
                    <dt className="text-fog">Developer Name</dt>
                    <dd className="font-semibold text-ink">Shahid Ansari</dd>
                  </div>
                  <div>
                    <dt className="text-fog">Direct Contact Phone / Mobile</dt>
                    <dd className="font-semibold text-ink">
                      <a href="tel:8858369783" className="text-mint hover:underline">+91 8858369783</a>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-fog">Official Contact Email</dt>
                    <dd className="font-semibold text-ink">
                      <a href="mailto:shahidansari945256@gmail.com" className="text-mint hover:underline">shahidansari945256@gmail.com</a>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-fog">Official Website</dt>
                    <dd className="font-semibold text-ink">
                      <a href="https://paisapilotapp.vercel.app" {...ext} className="text-mint hover:underline">https://paisapilotapp.vercel.app</a>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-fog">Application Package Name</dt>
                    <dd className="font-mono text-xs text-ink">com.shahid310.PaisaPilot</dd>
                  </div>
                  <div>
                    <dt className="text-fog">Source Code Repository</dt>
                    <dd className="text-ink">
                      <a href={REPO} {...ext} className="text-mint hover:underline">github.com/shahidansari311/PaisaPilot</a>
                    </dd>
                  </div>
                </dl>
              </div>
            </section>

            {/* 3. Data We Collect & Store */}
            <section id="data-collection" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">3</span>
                <h2>Information We Collect and How We Use It</h2>
              </div>
              <p>
                We minimize data collection to what is strictly necessary to run a functional personal finance tracker. Here is a clear breakdown:
              </p>

              <div className="space-y-4">
                <div className="rounded-xl border border-line bg-panel/30 p-4">
                  <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
                    <Database className="h-4 w-4 text-mint" />
                    A. Local Personal Finance Data (Device Only)
                  </h3>
                  <ul className="mt-2 list-disc pl-5 space-y-1 text-xs sm:text-sm">
                    <li><strong>Expense & Income records:</strong> Transaction amounts, dates, notes, tags, and category labels.</li>
                    <li><strong>Budget configurations:</strong> Monthly spending limits, custom salary cycle start dates (e.g., 25th of month).</li>
                    <li><strong>Account balances & categories:</strong> Custom wallets, cash, or bank account labels entered manually.</li>
                    <li><strong>Borrow & Lend ledgers:</strong> Names of individuals and amounts borrowed/lent recorded by you.</li>
                  </ul>
                  <p className="mt-2 text-xs text-success font-medium">
                    ✓ Storage Location: Stored solely on your physical device via SQLite database. This data is NEVER uploaded or sent to our servers.
                  </p>
                </div>

                <div className="rounded-xl border border-line bg-panel/30 p-4">
                  <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
                    <Share2 className="h-4 w-4 text-violet" />
                    B. Collaborative Shared Rooms & Live Split Groups (Optional Cloud Sync)
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm">
                    If and only if you choose to use the group splitting features (such as Shared Rooms or Live Trip Splits):
                  </p>
                  <ul className="mt-2 list-disc pl-5 space-y-1 text-xs sm:text-sm">
                    <li>Room/Group titles (e.g., "Manali Trip 2026", "Flat 402 Rent").</li>
                    <li>Participant display names and participant IDs chosen by you.</li>
                    <li>Shared bill items, amounts paid, split ratios, and settlement status.</li>
                  </ul>
                  <p className="mt-2 text-xs text-fog">
                    Sync Provider: Synchronized securely via Supabase Realtime encrypted database so your invited roommates or friends can collaborate in real time.
                  </p>
                </div>

                <div className="rounded-xl border border-line bg-panel/30 p-4">
                  <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
                    <FileText className="h-4 w-4 text-gold" />
                    C. Receipt Images & OCR (Optional)
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm">
                    If you choose to scan physical receipts using the in-app camera or pick receipt photos from your gallery:
                  </p>
                  <ul className="mt-2 list-disc pl-5 space-y-1 text-xs sm:text-sm">
                    <li>Images are processed on-device for Optical Character Recognition (OCR) to detect expense amounts and merchant names.</li>
                    <li>We do not store your private photos on remote servers for facial recognition, advertising, or profiling.</li>
                  </ul>
                </div>

                <div className="rounded-xl border border-line bg-panel/30 p-4">
                  <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
                    <Info className="h-4 w-4 text-mint" />
                    D. Crash Reports & Technical Diagnostics
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm">
                    To maintain application stability, we utilize <strong>Google Firebase Crashlytics</strong> and <strong>Firebase Analytics</strong>:
                  </p>
                  <ul className="mt-2 list-disc pl-5 space-y-1 text-xs sm:text-sm">
                    <li>Crash stack traces, device model (e.g., Samsung Galaxy S23, Pixel 8), operating system version, and system language.</li>
                    <li>Anonymous session statistics (e.g., app opens, navigation errors).</li>
                    <li><strong>No PII:</strong> No bank credentials, transaction amounts, SMS contents, or personally identifiable information are included in crash logs.</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* 4. SMS Parser Disclosures */}
            <section id="sms-parser" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">4</span>
                <h2>SMS Parser Disclosures & Compliance</h2>
              </div>
              <div className="rounded-2xl border border-mint/30 bg-mint/5 p-5">
                <div className="flex items-start gap-3">
                  <EyeOff className="h-6 w-6 shrink-0 text-mint mt-0.5" />
                  <div className="space-y-2">
                    <h3 className="font-display font-bold text-ink text-base">
                      PaisaPilot does NOT read your SMS messages in the background
                    </h3>
                    <p className="text-xs sm:text-sm leading-relaxed text-fog">
                      In strict compliance with Google Play Store SMS policies:
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-fog">
                      <li>PaisaPilot does <strong>NOT</strong> request or use the Android <code className="rounded bg-night px-1 py-0.5 text-xs text-mint">android.permission.READ_SMS</code> or <code className="rounded bg-night px-1 py-0.5 text-xs text-mint">android.permission.RECEIVE_SMS</code> permissions.</li>
                      <li>The SMS parser feature is entirely <strong>manual and user-initiated</strong>: users manually paste a copied bank transaction SMS message into the app.</li>
                      <li>The parsing of the pasted text (amount, merchant name, date) is executed <strong>100% locally on your device</strong> using regular expressions.</li>
                      <li>The pasted message is <strong>never transmitted</strong> over the internet, never logged to external servers, and never shared.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </section>

            {/* 5. Shared Groups & Sync */}
            <section id="cloud-sync" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">5</span>
                <h2>Shared Rooms, Live Split Groups & Supabase Sync</h2>
              </div>
              <p>
                When you share a flat with roommates or travel with friends, you can create a shared ledger or split group. Here is how that data is managed:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong>Opt-in Collaboration:</strong> Cloud synchronization is only enabled for specific transactions you add inside a Shared Room or Split Group.
                </li>
                <li>
                  <strong>Isolated Isolation:</strong> Your personal expenses, salary budgets, and private transactions outside the shared group are never uploaded to Supabase and stay in your phone&apos;s SQLite database.
                </li>
                <li>
                  <strong>Member Access:</strong> Anyone who has the unique Room ID or invite link can view the shared expenses added to that room. Do not share room invite codes with untrusted parties.
                </li>
              </ul>
            </section>

            {/* 6. App Permissions */}
            <section id="permissions" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">6</span>
                <h2>Device Permissions Requested & Blocked</h2>
              </div>
              <p>
                PaisaPilot requests only minimal permissions strictly necessary for user-requested functions.
              </p>

              <div className="overflow-x-auto rounded-2xl border border-line">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-line bg-panel/80 font-display font-semibold text-ink">
                    <tr>
                      <th className="p-3 sm:p-4">Permission</th>
                      <th className="p-3 sm:p-4">Status</th>
                      <th className="p-3 sm:p-4">Purpose / Justification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line text-fog">
                    <tr>
                      <td className="p-3 sm:p-4 font-mono text-xs text-ink">INTERNET</td>
                      <td className="p-3 sm:p-4"><span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">Required</span></td>
                      <td className="p-3 sm:p-4">Syncing Shared Rooms/Split Groups via Supabase and transmitting crash diagnostic reports.</td>
                    </tr>
                    <tr>
                      <td className="p-3 sm:p-4 font-mono text-xs text-ink">POST_NOTIFICATIONS</td>
                      <td className="p-3 sm:p-4"><span className="rounded-full bg-mint/15 px-2 py-0.5 text-xs font-semibold text-mint">Optional</span></td>
                      <td className="p-3 sm:p-4">Delivering local daily reminders to log your expenses at your preferred time.</td>
                    </tr>
                    <tr>
                      <td className="p-3 sm:p-4 font-mono text-xs text-ink">STORAGE / MEDIA</td>
                      <td className="p-3 sm:p-4"><span className="rounded-full bg-mint/15 px-2 py-0.5 text-xs font-semibold text-mint">Optional</span></td>
                      <td className="p-3 sm:p-4">Exporting reports (PDF, Excel, CSV) to device storage and selecting receipt images for OCR.</td>
                    </tr>
                    <tr>
                      <td className="p-3 sm:p-4 font-mono text-xs text-ink">CAMERA</td>
                      <td className="p-3 sm:p-4"><span className="rounded-full bg-mint/15 px-2 py-0.5 text-xs font-semibold text-mint">Optional</span></td>
                      <td className="p-3 sm:p-4">Capturing physical paper receipt photos for in-app OCR extraction when chosen by the user.</td>
                    </tr>
                    <tr>
                      <td className="p-3 sm:p-4 font-mono text-xs text-danger">READ_CONTACTS</td>
                      <td className="p-3 sm:p-4"><span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs font-semibold text-danger">BLOCKED</span></td>
                      <td className="p-3 sm:p-4">Never requested. We never access your phone contacts.</td>
                    </tr>
                    <tr>
                      <td className="p-3 sm:p-4 font-mono text-xs text-danger">READ_SMS</td>
                      <td className="p-3 sm:p-4"><span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs font-semibold text-danger">BLOCKED</span></td>
                      <td className="p-3 sm:p-4">Never requested. Background SMS reading is forbidden in our app.</td>
                    </tr>
                    <tr>
                      <td className="p-3 sm:p-4 font-mono text-xs text-danger">LOCATION (Fine/Coarse)</td>
                      <td className="p-3 sm:p-4"><span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs font-semibold text-danger">BLOCKED</span></td>
                      <td className="p-3 sm:p-4">Never requested. We do not track your location.</td>
                    </tr>
                    <tr>
                      <td className="p-3 sm:p-4 font-mono text-xs text-danger">RECORD_AUDIO</td>
                      <td className="p-3 sm:p-4"><span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs font-semibold text-danger">BLOCKED</span></td>
                      <td className="p-3 sm:p-4">Never requested. Microphone access is blocked.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* 7. Third-Party Services */}
            <section id="third-party" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">7</span>
                <h2>Third-Party Services & Libraries</h2>
              </div>
              <p>
                The app incorporates third-party SDKs that may collect technical telemetry under their respective privacy policies:
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <a
                  href="https://policies.google.com/privacy"
                  {...ext}
                  className="group rounded-xl border border-line bg-panel/40 p-4 transition hover:border-mint/50"
                >
                  <div className="flex items-center justify-between font-semibold text-ink">
                    <span>Google Play Services</span>
                    <ExternalLink className="h-4 w-4 text-fog group-hover:text-mint" />
                  </div>
                  <p className="mt-1 text-xs text-fog">Base Android runtime services and push notification infrastructure.</p>
                </a>

                <a
                  href="https://firebase.google.com/support/privacy"
                  {...ext}
                  className="group rounded-xl border border-line bg-panel/40 p-4 transition hover:border-mint/50"
                >
                  <div className="flex items-center justify-between font-semibold text-ink">
                    <span>Firebase Crashlytics & Analytics</span>
                    <ExternalLink className="h-4 w-4 text-fog group-hover:text-mint" />
                  </div>
                  <p className="mt-1 text-xs text-fog">Real-time crash detection, error stack traces, and stability monitoring.</p>
                </a>

                <a
                  href="https://supabase.com/privacy"
                  {...ext}
                  className="group rounded-xl border border-line bg-panel/40 p-4 transition hover:border-mint/50"
                >
                  <div className="flex items-center justify-between font-semibold text-ink">
                    <span>Supabase</span>
                    <ExternalLink className="h-4 w-4 text-fog group-hover:text-mint" />
                  </div>
                  <p className="mt-1 text-xs text-fog">Encrypted PostgreSQL database and WebSocket relay for collaborative shared rooms.</p>
                </a>

                <a
                  href="https://expo.dev/privacy"
                  {...ext}
                  className="group rounded-xl border border-line bg-panel/40 p-4 transition hover:border-mint/50"
                >
                  <div className="flex items-center justify-between font-semibold text-ink">
                    <span>Expo Application Services (EAS)</span>
                    <ExternalLink className="h-4 w-4 text-fog group-hover:text-mint" />
                  </div>
                  <p className="mt-1 text-xs text-fog">Build infrastructure and optional runtime over-the-air bugfix delivery.</p>
                </a>
              </div>
            </section>

            {/* 8. Data Retention & Deletion */}
            <section id="data-deletion" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">8</span>
                <h2>Data Retention and Account / Data Deletion Policy</h2>
              </div>
              <p>
                In compliance with Google Play User Data Deletion requirements, users maintain complete sovereignty over their data:
              </p>

              <div className="rounded-2xl border border-line bg-panel/60 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <Trash2 className="h-5 w-5 text-mint mt-1 shrink-0" />
                  <div>
                    <h3 className="font-display font-bold text-ink text-base">How to Delete Your Local Data</h3>
                    <p className="mt-1 text-xs sm:text-sm text-fog">
                      Because personal financial records exist locally on your phone, you can wipe all data at any moment by navigating to:
                      <br />
                      <strong className="text-ink">PaisaPilot App → Settings → Clear Data / Reset Database</strong>, or by clearing app storage in Android System Settings, or by uninstalling the application.
                    </p>
                  </div>
                </div>

                <div className="border-t border-line/60 pt-4 flex items-start gap-3">
                  <Mail className="h-5 w-5 text-gold mt-1 shrink-0" />
                  <div>
                    <h3 className="font-display font-bold text-ink text-base">How to Request Cloud / Shared Room Data Deletion</h3>
                    <p className="mt-1 text-xs sm:text-sm text-fog">
                      If you created or participated in a cloud-synchronized Shared Room or Split Group and wish to have all associated records permanently purged from our Supabase servers:
                    </p>
                    <ol className="mt-2 list-decimal pl-5 space-y-1 text-xs sm:text-sm text-fog">
                      <li>Send an email to <a href="mailto:shahidansari945256@gmail.com?subject=PaisaPilot%20Data%20Deletion%20Request" className="text-mint font-semibold underline">shahidansari945256@gmail.com</a> or message <a href="https://wa.me/918858369783" className="text-mint font-semibold underline">+91 8858369783</a>.</li>
                      <li>Use the subject line: <code className="rounded bg-night px-1.5 py-0.5 text-xs text-mint">PaisaPilot Data Deletion Request</code>.</li>
                      <li>Specify your participant display name and the Shared Room ID or Group Title to delete.</li>
                      <li>Your request will be confirmed and all matching records permanently erased within <strong>30 days</strong>.</li>
                    </ol>
                  </div>
                </div>
              </div>
            </section>

            {/* 9. Security Standards */}
            <section id="security" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">9</span>
                <h2>Data Security Standards</h2>
              </div>
              <p>
                We prioritize industry-standard security safeguards to protect user privacy:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li><strong>Local Sandbox:</strong> SQLite storage is protected by the Android/iOS sandboxing security architecture, preventing unauthorized apps from accessing your database.</li>
                <li><strong>Secure Transit:</strong> All collaborative synchronizations with Supabase and diagnostic reports to Firebase utilize HTTPS with Transport Layer Security (TLS 1.2 / TLS 1.3) encryption.</li>
                <li><strong>No Plaintext Credential Storage:</strong> Sensitive keys or tokens are handled via <code className="rounded bg-night px-1 py-0.5 text-xs text-mint">expo-secure-store</code>.</li>
              </ul>
            </section>

            {/* 10. Children's Privacy */}
            <section id="children" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">10</span>
                <h2>Children&apos;s Privacy</h2>
              </div>
              <p>
                PaisaPilot is intended for general audiences, specifically students, salaried professionals, and individuals managing expenses. We do not knowingly collect personal identifiable information from children under the age of 13. If you believe a minor has submitted personal information, please reach out to us at <a href="mailto:shahidansari945256@gmail.com" className="text-mint underline">shahidansari945256@gmail.com</a>, and we will promptly remove the data.
              </p>
            </section>

            {/* 11. Changes to this Policy */}
            <section id="changes" className="scroll-mt-24 space-y-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">11</span>
                <h2>Changes to this Privacy Policy</h2>
              </div>
              <p>
                We may revise this Privacy Policy periodically as new app features are introduced or regulatory requirements evolve. Any modifications will be posted directly to this URL (<a href="/privacy-policy" className="text-mint underline">https://paisapilotapp.vercel.app/privacy-policy</a>), and the &quot;Last Updated&quot; date will be adjusted accordingly. Continued use of PaisaPilot following updates constitutes your acceptance of the revised terms.
              </p>
            </section>

            {/* 12. Contact Details */}
            <section id="contact" className="scroll-mt-24 space-y-6 pt-4">
              <div className="inline-flex items-center gap-2 font-display text-xl font-bold text-ink sm:text-2xl">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-mint/10 text-mint text-sm">12</span>
                <h2>Contact Information & Grievance Redressal</h2>
              </div>
              <p>
                If you have questions, feedback, grievance inquiries, or requests regarding this Privacy Policy or your data, please contact the developer directly:
              </p>

              <div className="overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-panel to-navy p-6 sm:p-8">
                <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-mint">Lead Developer</p>
                    <h3 className="font-display text-2xl font-extrabold text-ink">Shahid Ansari</h3>
                    <p className="text-sm text-fog">Creator & Maintainer of PaisaPilot</p>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:items-end">
                    <a
                      href="tel:8858369783"
                      className="inline-flex items-center gap-2.5 rounded-xl border border-line bg-night/80 px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-mint"
                    >
                      <Phone className="h-4 w-4 text-mint" />
                      <span>Mobile: 8858369783 (+91 8858369783)</span>
                    </a>
                    <a
                      href="mailto:shahidansari945256@gmail.com"
                      className="inline-flex items-center gap-2.5 rounded-xl border border-line bg-night/80 px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-mint"
                    >
                      <Mail className="h-4 w-4 text-mint" />
                      <span>shahidansari945256@gmail.com</span>
                    </a>
                    <a
                      href="https://wa.me/918858369783"
                      {...ext}
                      className="inline-flex items-center gap-2.5 rounded-xl border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success transition hover:bg-success/20"
                    >
                      <MessageSquareText className="h-4 w-4" />
                      <span>WhatsApp: +91 8858369783</span>
                    </a>
                  </div>
                </div>

                <div className="mt-8 border-t border-line/60 pt-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-fog">
                    <span>Repository: <a href={REPO} {...ext} className="text-mint hover:underline">github.com/shahidansari311/PaisaPilot</a></span>
                    <div className="flex items-center gap-4">
                      <a href="https://shahidansari.vercel.app/" {...ext} className="hover:text-ink">Portfolio</a>
                      <a href="https://www.linkedin.com/in/shahidansari-/" {...ext} className="hover:text-[#0077b5]">LinkedIn</a>
                      <a href="https://twitter.com/Shahid_310_" {...ext} className="hover:text-[#1DA1F2]">Twitter</a>
                    </div>
                  </div>
                </div>
              </div>
            </section>

          </main>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-line/60 bg-navy/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-6 py-10 text-sm text-fog md:flex-row">
          <div className="flex flex-col items-center gap-2 md:items-start">
            <span className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <img src="/icon.png" alt="" className="h-6 w-6 rounded-md" /> PaisaPilot
            </span>
            <span>© 2026 Shahid Ansari · Free & Open Source Personal Finance</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              onClick={onNavigateHome}
              className="font-medium text-fog transition hover:text-ink hover:underline"
            >
              Home
            </button>
            <a
              href="/privacy-policy"
              className="font-medium text-mint underline"
            >
              Privacy Policy
            </a>
            <a href="mailto:shahidansari945256@gmail.com" className="transition hover:text-ink">
              Contact
            </a>
            <a href={REPO} {...ext} className="transition hover:text-ink">
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
