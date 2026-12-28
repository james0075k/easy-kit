import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { HeaderActions } from '@/components/HeaderActions';
import { Logo } from '@/components/Icon';
import { Light } from '@/components/Light';
import { MainFont } from '@/components/MainFont';
import { site } from '@/site.config';
import { categories } from '@/tools/registry';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name}: free online tools for files, text and code`,
    template: `%s | ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  icons: { icon: '/icon.svg' },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#dfebe6' },
    { media: '(prefers-color-scheme: dark)', color: '#06110e' },
  ],
};
// Runs before the first paint, so the page never flashes in the wrong theme.
const theme = `try{document.documentElement.dataset.theme=localStorage.getItem('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch(e){}`;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: theme }} />
      </head>
      <body>
        <MainFont />
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Light />
        <header className="wrap top glass">
          <Link className="brand" href="/">
            <Logo />
            {site.name}
          </Link>
          <nav aria-label="Main">
            <Link href="/category/pdf">PDF</Link>
            <Link href="/category/image">Images</Link>
            <Link href="/category/web">Website</Link>
            <Link href="/tools">All tools</Link>
          </nav>
          <HeaderActions />
        </header>
        <main id="main" className="wrap">
          {children}
        </main>
        <footer className="foot">
          <div className="wrap">
            <div>
              <Link className="brand" href="/" style={{ color: 'var(--ink)' }}>
                <Logo />
                {site.name}
              </Link>
              <p style={{ marginTop: '.6rem', maxWidth: '30ch' }}>{site.tagline}.</p>
            </div>
            <nav aria-label="Footer">
              <ul>
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link href={`/category/${c.id}`}>{c.name}</Link>
                  </li>
                ))}
                <li>
                  <Link href="/tools">All tools</Link>
                </li>
                <li>
                  <Link href="/about">About</Link>
                </li>
                <li>
                  <Link href="/privacy">Privacy</Link>
                </li>
                <li>
                  <Link href="/contact">Contact</Link>
                </li>
              </ul>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
