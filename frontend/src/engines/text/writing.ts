import type { TextEngine } from './types.ts';
import { UserError } from '../options.ts';

export const words = (s: string) => s.match(/[\p{L}\p{M}\p{N}]+(?:['’_-][\p{L}\p{M}\p{N}]+)*/gu) ?? [];
const splitCase = (s: string) =>
  words(s.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').replace(/[_-]+/g, ' '));
const title = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
const random = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const pick = <T>(a: T[]) => a[random(a.length)];

const caseFns: Record<string, (s: string) => string> = {
  upper: (s) => s.toUpperCase(),
  lower: (s) => s.toLowerCase(),
  title: (s) => s.replace(/[\p{L}\p{M}]+(?:['’][\p{L}]+)*/gu, title),
  sentence: (s) =>
    s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
  camel: (s) =>
    splitCase(s)
      .map((w, i) => (i ? title(w) : w.toLowerCase()))
      .join(''),
  pascal: (s) => splitCase(s).map(title).join(''),
  snake: (s) => splitCase(s).join('_').toLowerCase(),
  kebab: (s) => splitCase(s).join('-').toLowerCase(),
  invert: (s) => [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join(''),
};
/** Applies per line, so a pasted list stays a list. */
export const changeCase = (s: string, mode: string) =>
  ['camel', 'pascal', 'snake', 'kebab'].includes(mode)
    ? s.split('\n').map(caseFns[mode]).join('\n')
    : caseFns[mode](s);

export const slugify = (s: string, sep = '-') =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, sep)
    .replace(new RegExp(`^\\${sep}+|\\${sep}+$`, 'g'), '');

const latin =
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(
    ' ',
  );
const english =
  'anchor apple autumn basket beacon bridge bright butter candle canyon carpet castle circle cloud copper cotton cradle crisp dance desert drift eager early earth ember engine evening fabric falcon feather field flame forest fountain garden gentle ginger glacier golden granite harbor harvest hazel hidden hollow honest honey horizon island ivory jacket journey jungle kettle kindle ladder lantern laughter lemon letter library lively lunar maple marble meadow melody mirror morning mountain narrow nectar needle noble north ocean olive orbit orchard paper pebble pepper pilot planet pocket prairie quartz quiet rabbit rainbow raven ribbon river rocket saddle sailor salt shadow shelter silver simple sketch slate sparrow spice spring steady stone summer sunset swift table temple thunder timber travel tunnel valley velvet village violet walnut water whisper willow window winter wisdom wonder yellow zephyr'.split(
    ' ',
  );

const sentence = () => {
  const n = 7 + random(9);
  const s = Array.from({ length: n }, () => pick(latin));
  if (n > 9) s[4] += ',';
  return title(s[0]) + ' ' + s.slice(1).join(' ') + '.';
};

const site = [
  { id: 'name', label: 'Website name', type: 'text', default: 'My Website' },
  { id: 'url', label: 'Website address', type: 'text', default: 'https://example.com' },
  { id: 'email', label: 'Contact email', type: 'text', default: 'hello@example.com' },
] as const;
const today = () =>
  new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const sections = (heading: string, parts: (false | [string, string])[]) =>
  `${heading}\nLast updated: ${today()}\n\n` +
  parts
    .filter((p) => !!p)
    .map(([h, b], i) => `${i + 1}. ${h}\n${b}`)
    .join('\n\n') +
  '\n';

export const writing: Record<string, TextEngine> = {
  'word-counter': {
    input: {
      placeholder: 'Type or paste your text',
      sample: 'Clear glass lets the light through. Clear writing does the same for ideas.',
    },
    run: (s) => {
      const w = words(s);
      const mins = (n: number) =>
        n < 1 / 60
          ? '0 sec'
          : n < 1
            ? `${Math.round(n * 60)} sec`
            : `${Math.floor(n)} min ${Math.round((n % 1) * 60)} sec`;
      const counts = new Map<string, number>();
      for (const x of w) {
        const k = x.toLowerCase();
        if (k.length > 3) counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      const top = [...counts]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .filter(([, n]) => n > 1);
      return {
        rows: [
          ['Words', w.length.toLocaleString('en')],
          ['Characters', [...s].length.toLocaleString('en')],
          ['Characters without spaces', [...s.replace(/\s/g, '')].length.toLocaleString('en')],
          [
            'Sentences',
            (s.match(/[^.!?।\n]+(?:[.!?।]+|\n|$)/g) ?? [])
              .filter((x) => /[\p{L}\p{N}]/u.test(x))
              .length.toLocaleString('en'),
          ],
          [
            'Paragraphs',
            s
              .split(/\n\s*\n/)
              .filter((p) => p.trim())
              .length.toLocaleString('en'),
          ],
          ['Reading time', mins(w.length / 238)],
          ['Speaking time', mins(w.length / 150)],
          ...(top.length
            ? [['Used most', top.map(([k, n]) => `${k} (${n})`).join(', ')] as [string, string]]
            : []),
        ],
      };
    },
  },
  'case-converter': {
    input: { sample: 'the quick brown fox. it jumps over the lazy dog.' },
    options: [
      {
        id: 'mode',
        label: 'Change to',
        type: 'select',
        default: 'title',
        choices: [
          ['upper', 'UPPER CASE'],
          ['lower', 'lower case'],
          ['title', 'Title Case'],
          ['sentence', 'Sentence case'],
          ['camel', 'camelCase'],
          ['pascal', 'PascalCase'],
          ['snake', 'snake_case'],
          ['kebab', 'kebab-case'],
          ['invert', 'iNVERT cASE'],
        ],
      },
    ],
    run: (s, v) => changeCase(s, String(v.mode)),
  },
  'text-to-slug': {
    input: { sample: 'Crème Brûlée & Coffee: 10 Best Cafés' },
    options: [
      {
        id: 'sep',
        label: 'Join words with',
        type: 'select',
        default: '-',
        choices: [
          ['-', 'Hyphen (-)'],
          ['_', 'Underscore (_)'],
        ],
      },
    ],
    run: (s, v) =>
      s
        .split('\n')
        .map((l) => slugify(l, String(v.sep)))
        .join('\n'),
  },
  'remove-line-breaks': {
    input: { sample: 'This sentence was\ncut into short\nlines by an email.\n\nThis is a new paragraph.' },
    options: [
      { id: 'keep', label: 'Keep paragraph breaks', type: 'checkbox', default: true },
      { id: 'hyphen', label: 'Rejoin words split by a hyphen', type: 'checkbox', default: true },
    ],
    run: (s, v) => {
      let t = s.replace(/\r\n?/g, '\n');
      if (v.hyphen) t = t.replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2');
      const join = (p: string) => p.replace(/\s*\n\s*/g, ' ').trim();
      return v.keep
        ? t
            .split(/\n\s*\n/)
            .map(join)
            .filter(Boolean)
            .join('\n\n')
        : join(t);
    },
  },
  'text-sorter': {
    input: { sample: 'pear\nApple\nbanana 10\nbanana 2\napple' },
    options: [
      {
        id: 'by',
        label: 'Sort by',
        type: 'select',
        default: 'az',
        choices: [
          ['az', 'A to Z'],
          ['za', 'Z to A'],
          ['num', 'Number, low to high'],
          ['numd', 'Number, high to low'],
          ['len', 'Length, short to long'],
          ['rev', 'Reverse the order'],
          ['mix', 'Shuffle'],
        ],
      },
      { id: 'uniq', label: 'Remove duplicates', type: 'checkbox', default: false },
      { id: 'blank', label: 'Remove blank lines', type: 'checkbox', default: true },
    ],
    run: (s, v) => {
      let l = s.split(/\r?\n/);
      if (v.blank) l = l.filter((x) => x.trim());
      if (v.uniq) l = [...new Set(l)];
      const num = (x: string) => parseFloat(x.match(/-?\d+(\.\d+)?/)?.[0] ?? 'Infinity');
      const cmp = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
      switch (v.by) {
        case 'az':
          l.sort(cmp);
          break;
        case 'za':
          l.sort((a, b) => cmp(b, a));
          break;
        case 'num':
          l.sort((a, b) => num(a) - num(b) || 0);
          break;
        case 'numd':
          l.sort((a, b) => num(b) - num(a) || 0);
          break;
        case 'len':
          l.sort((a, b) => a.length - b.length);
          break;
        case 'rev':
          l.reverse();
          break;
        case 'mix':
          for (let i = l.length - 1; i > 0; i--) {
            const j = random(i + 1);
            [l[i], l[j]] = [l[j], l[i]];
          }
      }
      return l.join('\n');
    },
  },
  'text-repeater': {
    input: { sample: 'Hello!' },
    options: [
      { id: 'n', label: 'Times', type: 'number', default: 10, min: 1, max: 10000 },
      {
        id: 'sep',
        label: 'Between each',
        type: 'select',
        default: '\n',
        choices: [
          ['\n', 'New line'],
          [' ', 'Space'],
          [', ', 'Comma'],
          ['', 'Nothing'],
        ],
      },
    ],
    run: (s, v) => {
      const n = Math.min(10000, Math.max(1, Math.floor(Number(v.n) || 1)));
      if (s.length * n > 5_000_000)
        throw new UserError('That would be more than 5 million characters. Lower the number of times.');
      return Array(n).fill(s).join(String(v.sep));
    },
  },
  'comma-separator': {
    input: { sample: 'red\ngreen\nblue' },
    options: [
      {
        id: 'dir',
        label: 'Direction',
        type: 'select',
        default: 'join',
        choices: [
          ['join', 'Column to list'],
          ['split', 'List to column'],
        ],
      },
      { id: 'sep', label: 'Separator', type: 'text', default: ',' },
      {
        id: 'quote',
        label: 'Wrap each item in',
        type: 'select',
        default: '',
        choices: [
          ['', 'Nothing'],
          ["'", 'Single quotes'],
          ['"', 'Double quotes'],
        ],
        showIf: (v) => v.dir === 'join',
      },
      {
        id: 'space',
        label: 'Space after separator',
        type: 'checkbox',
        default: true,
        showIf: (v) => v.dir === 'join',
      },
    ],
    run: (s, v) => {
      const sep = String(v.sep) || ',';
      if (v.dir === 'split')
        return s
          .split(sep)
          .map((x) => x.trim())
          .filter(Boolean)
          .join('\n');
      return s
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => `${v.quote}${x}${v.quote}`)
        .join(sep + (v.space ? ' ' : ''));
    },
  },
  'lorem-ipsum-generator': {
    input: false,
    again: true,
    options: [
      {
        id: 'unit',
        label: 'Make',
        type: 'select',
        default: 'p',
        choices: [
          ['p', 'Paragraphs'],
          ['s', 'Sentences'],
          ['w', 'Words'],
        ],
      },
      { id: 'n', label: 'How many', type: 'number', default: 3, min: 1, max: 500 },
      { id: 'classic', label: 'Start with “Lorem ipsum dolor sit amet”', type: 'checkbox', default: true },
    ],
    run: (_, v) => {
      const n = Math.min(500, Math.max(1, Math.floor(Number(v.n) || 1)));
      const start = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
      if (v.unit === 'w')
        return Array.from({ length: n }, (_, i) =>
          v.classic && i < latin.length ? latin[i] : pick(latin),
        ).join(' ');
      const make =
        v.unit === 's' ? sentence : () => Array.from({ length: 4 + random(3) }, sentence).join(' ');
      const out = Array.from({ length: n }, make);
      if (v.classic) out[0] = v.unit === 's' ? start : `${start} ${out[0]}`;
      return out.join(v.unit === 's' ? ' ' : '\n\n');
    },
  },
  'random-word-generator': {
    input: false,
    again: true,
    options: [
      { id: 'n', label: 'How many words', type: 'number', default: 8, min: 1, max: 100 },
      { id: 'letter', label: 'Starting with (optional)', type: 'text', default: '' },
    ],
    run: (_, v) => {
      const pool = english.filter((w) => w.startsWith(String(v.letter).trim().toLowerCase()));
      if (!pool.length) throw new UserError('No words start with that. Try another letter.');
      const bag = [...pool];
      return Array.from(
        { length: Math.min(bag.length, Math.max(1, Number(v.n) || 1)) },
        () => bag.splice(random(bag.length), 1)[0],
      ).join('\n');
    },
  },
  'privacy-policy-generator': {
    input: false,
    ext: 'txt',
    options: [
      ...site,
      { id: 'analytics', label: 'I use analytics', type: 'checkbox', default: true },
      { id: 'ads', label: 'I show ads', type: 'checkbox', default: false },
      { id: 'accounts', label: 'People can make an account', type: 'checkbox', default: false },
      { id: 'payments', label: 'I take payments', type: 'checkbox', default: false },
    ],
    run: (_, v) =>
      sections(`Privacy Policy for ${v.name}`, [
        [
          'Who we are',
          `${v.name} ("we", "us") runs the website at ${v.url}. This policy explains what information we collect and what we do with it.`,
        ],
        [
          'Information we collect',
          `When you visit, our servers record basic technical details such as your IP address, browser type, the pages you open and the time of your visit. If you contact us, we keep your message and email address so that we can reply.${v.accounts ? ' If you create an account, we keep the name, email address and password hash that you give us.' : ''}`,
        ],
        [
          'How we use it',
          'We use this information to run and protect the website, answer messages, and understand which pages are useful. We do not sell your personal information.',
        ],
        !!v.analytics && [
          'Analytics',
          'We use an analytics service to count visits and see how pages are used. It may set cookies or collect device information. You can block this in your browser settings.',
        ],
        !!v.ads && [
          'Advertising',
          'Third-party advertising partners may use cookies to show ads based on your visits to this and other websites. You can turn off personalised ads in your browser or ad account settings.',
        ],
        !!v.payments && [
          'Payments',
          'Payments are handled by a payment provider. We receive a record of the payment but never see or store your full card number.',
        ],
        [
          'How long we keep it',
          'We keep information only for as long as we need it for the purposes above, or for as long as the law requires.',
        ],
        [
          'Your rights',
          `Depending on where you live, you may ask to see, correct, export or delete the information we hold about you. Write to ${v.email} and we will answer.`,
        ],
        [
          'Children',
          'This website is not aimed at children under 13, and we do not knowingly collect their information.',
        ],
        [
          'Changes',
          'If we change this policy, we will post the new version here and update the date at the top.',
        ],
        ['Contact', `Questions about this policy: ${v.email}`],
      ]),
  },
  'terms-and-conditions-generator': {
    input: false,
    ext: 'txt',
    options: [
      ...site,
      { id: 'country', label: 'Governing law (country)', type: 'text', default: 'Nepal' },
      { id: 'accounts', label: 'People can make an account', type: 'checkbox', default: false },
      { id: 'sales', label: 'I sell products or services', type: 'checkbox', default: false },
    ],
    run: (_, v) =>
      sections(`Terms and Conditions for ${v.name}`, [
        [
          'Agreement',
          `By using ${v.url} you agree to these terms. If you do not agree, please do not use the website.`,
        ],
        [
          'Using the website',
          'You may use the website for lawful purposes only. You may not try to break, overload or gain unauthorised access to it, or use it to harm other people.',
        ],
        !!v.accounts && [
          'Accounts',
          'You are responsible for keeping your login details safe and for what happens under your account. We may close accounts that break these terms.',
        ],
        !!v.sales && [
          'Orders and payment',
          'Prices are shown before you pay. We may refuse or cancel an order, and will refund you if we do. Refund rules are shown at checkout.',
        ],
        [
          'Our content',
          `Unless stated otherwise, the text, design and logos on this website belong to ${v.name}. You may not copy or resell them without permission.`,
        ],
        [
          'Links to other websites',
          'We may link to other websites. We do not control them and are not responsible for what they contain.',
        ],
        [
          'No warranty',
          'The website is provided "as is". We work to keep it accurate and available but do not promise that it will always be free of errors or interruptions.',
        ],
        [
          'Limit of liability',
          'As far as the law allows, we are not liable for indirect losses that come from using the website.',
        ],
        ['Changes', 'We may update these terms. The date at the top shows when they last changed.'],
        ['Governing law', `These terms are governed by the laws of ${v.country}.`],
        ['Contact', `Questions about these terms: ${v.email}`],
      ]),
  },
  'disclaimer-generator': {
    input: false,
    ext: 'txt',
    options: [
      ...site,
      {
        id: 'kind',
        label: 'Main topic',
        type: 'select',
        default: 'general',
        choices: [
          ['general', 'General information'],
          ['health', 'Health'],
          ['money', 'Money and investing'],
          ['law', 'Law'],
        ],
      },
      { id: 'affiliate', label: 'I use affiliate links', type: 'checkbox', default: false },
    ],
    run: (_, v) => {
      const pro: Record<string, string> = {
        health:
          'Nothing on this website is medical advice. Always ask a doctor or other qualified health professional about a medical condition.',
        money:
          'Nothing on this website is financial advice. Investments can lose value. Speak to a licensed adviser before you make a decision.',
        law: 'Nothing on this website is legal advice, and using it does not create a lawyer-client relationship.',
        general: 'Do not rely on this website as a substitute for professional advice.',
      };
      return sections(`Disclaimer for ${v.name}`, [
        [
          'General information',
          `The information on ${v.url} is published in good faith and for general information only. We do not promise that it is complete, reliable or up to date.`,
        ],
        ['Professional advice', pro[String(v.kind)]],
        [
          'External links',
          'This website may link to others that we do not control. We are not responsible for their content.',
        ],
        !!v.affiliate && [
          'Affiliate links',
          'Some links are affiliate links. If you buy through them we may earn a commission, at no extra cost to you.',
        ],
        ['Contact', `Questions: ${v.email}`],
      ]);
    },
  },
};
