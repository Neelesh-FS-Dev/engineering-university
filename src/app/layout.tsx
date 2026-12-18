import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import './globals.css';
import { loadContent } from '@/lib/content';
import { ThemeToggle } from '@/components/ThemeToggle';
import { CommandPalette } from '@/components/CommandPalette';
import { OnlineBanner, ServiceWorkerRegistration } from '@/components/PwaSupport';

export const metadata: Metadata = {
  title: { default: 'Engineering University', template: '%s · Engineering University' },
  description: 'A personal full stack engineering curriculum: lessons, interview questions and scenarios.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
  appleWebApp: { capable: true, title: 'Eng Uni', statusBarStyle: 'default' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#fbfbfa' };

// Runs before first paint so a saved dark theme does not flash light.
const themeScript = `try{if(JSON.parse(localStorage.getItem('eu-theme'))==='dark'){document.documentElement.setAttribute('data-theme','dark')}var s=JSON.parse(localStorage.getItem('eu-font'));if(s){document.documentElement.style.setProperty('--reader-scale',String(s))}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { lessons, manifest } = loadContent();
  const byModule = manifest.modules.map((m) => ({
    module: m,
    lessons: lessons.filter((l) => l.module === m.slug),
  }));

  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <div className="app-shell">
          <aside className="sidebar" aria-label="Site navigation">
            <Link href="/" className="brand">Engineering University</Link>
            <nav aria-label="Main">
              <Link className="nav-link" href="/">Dashboard</Link>
              <Link className="nav-link" href="/roadmap">30-day roadmap</Link>
              <Link className="nav-link" href="/modules">All modules</Link>
              <Link className="nav-link" href="/scenarios">Scenarios</Link>
              <Link className="nav-link" href="/projects">Projects</Link>
              <Link className="nav-link" href="/interview">Interview questions</Link>
              <Link className="nav-link" href="/search">Search</Link>
              <Link className="nav-link" href="/review">Review flashcards</Link>
              <Link className="nav-link" href="/highlights">Highlights</Link>
              <Link className="nav-link" href="/labs">Labs</Link>
              <Link className="nav-link" href="/offline">Offline library</Link>
            </nav>
            <div style={{ margin: '12px 0' }}>
              <CommandPalette />
            </div>
            <div className="lesson-tree" style={{ marginTop: 20 }}>
              <div className="eyebrow" style={{ padding: '0 10px' }}>Lessons</div>
              {byModule.map(({ module, lessons: ls }) => (
                <details className="nav-group" key={module.slug} open={ls.length > 0}>
                  <summary>{module.title}</summary>
                  {ls.length === 0 ? (
                    <span className="meta" style={{ padding: '0 0 6px 22px', display: 'block', fontSize: '0.8rem', color: 'var(--muted)' }}>
                      Not written yet
                    </span>
                  ) : (
                    ls.map((l) => (
                      <Link className="nav-link" key={l.id} href={`/learn/${l.module}/${l.slug}`}>
                        {l.title}
                      </Link>
                    ))
                  )}
                </details>
              ))}
            </div>
            <div style={{ marginTop: 20 }}>
              <ThemeToggle />
            </div>
          </aside>
          <main id="main" className="main">
            <OnlineBanner />
            {children}
          </main>
        </div>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
