/** Rename the whole site from this one file. */
export const site = {
  name: 'Clearkit',
  tagline: 'Every small job, done in one clear place',
  description:
    'Free online tools for PDFs, images, text, code, websites, units and everyday sums. Most run inside your browser, so your files stay on your device.',
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  apiUrl: (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, ''),
  /** Shown on the contact page and in the privacy policy. Leave empty to hide it. */
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? '',
} as const;
