import { UserError } from '../options.ts';
import { hex, md5, phpass } from './hash.ts';
import type { TextEngine } from './types.ts';

const url = (s: string) => {
  const t = s.trim();
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
  } catch {
    throw new UserError('Enter a full web address, such as https://example.com/page.');
  }
};
const ents: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const htmlSample = '<main><h1>Hello</h1><!-- note --><ul><li>One</li><li>Two</li></ul></main>';
const cssSample = 'a{color:#ff0000;margin:0px 0px 0px 0px}\n/* links */\na:hover{color:blue}';
const jsSample =
  'function greet(name){const message="Hello, "+name;console.log(message);return message}\ngreet("world");';

const bytes = (s: string) => new TextEncoder().encode(s);
export const b64encode = (s: string) => btoa(Array.from(bytes(s), (b) => String.fromCharCode(b)).join(''));
export const b64decode = (s: string) => {
  try {
    const bin = atob(s.trim().replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    throw new UserError('That is not Base64 text. If it holds a picture, use Base64 to image instead.');
  }
};

/** Leaves <pre>, <textarea>, <script> and <style> untouched, where spaces can matter. */
export function minifyHtml(s: string) {
  const kept: string[] = [];
  const t = s
    .replace(/<(pre|textarea|script|style)\b[\s\S]*?<\/\1>/gi, (m) => `\u0000${kept.push(m) - 1}\u0000`)
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ')
    .replace(
      / ?(<\/?(?:html|head|body|title|meta|link|main|header|footer|nav|section|article|aside|div|p|h[1-6]|ul|ol|li|table|thead|tbody|tr|td|th|form|fieldset|figure|figcaption|blockquote|hr|br|!doctype)\b[^>]*>) ?/gi,
      '$1',
    )
    .trim();
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[+i]);
}
const shrink = (from: string, to: string) => ({
  text: to,
  rows: [
    ['Before', `${bytes(from).length.toLocaleString('en')} bytes`],
    ['After', `${bytes(to).length.toLocaleString('en')} bytes`],
    ['Saved', `${Math.max(0, Math.round((1 - bytes(to).length / Math.max(1, bytes(from).length)) * 100))}%`],
  ] as [string, string][],
});
const indent = {
  id: 'size',
  label: 'Indent',
  type: 'select',
  default: '2',
  choices: [
    ['2', '2 spaces'],
    ['4', '4 spaces'],
  ] as [string, string][],
} as const;
const beautify = (kind: 'html' | 'css' | 'js', sample: string): TextEngine => ({
  mono: true,
  ext: kind,
  input: { sample },
  options: [{ ...indent }],
  run: async (s, v) => {
    const lib = await import('js-beautify');
    const b = lib.default ?? lib;
    return b[kind](s, { indent_size: Number(v.size), end_with_newline: true, max_preserve_newlines: 2 });
  },
});

export function vttToSrt(s: string) {
  const time = (t: string) => (t.split(':').length === 2 ? `00:${t}` : t).replace('.', ',');
  const cues = s
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map((b) => b.split('\n'))
    .flatMap((l) => {
      const i = l.findIndex((x) => x.includes('-->'));
      if (i < 0) return [];
      const m = l[i].match(/([\d:]+\.\d{3})\s*-->\s*([\d:]+\.\d{3})/);
      return m
        ? [
            `${time(m[1])} --> ${time(m[2])}\n${l
              .slice(i + 1)
              .join('\n')
              .replace(/<\/?(?:c|v|lang|ruby|rt)[^>]*>|<[\d:.]+>/g, '')}`,
          ]
        : [];
    });
  if (!cues.length)
    throw new UserError(
      'No subtitles found. A VTT file starts with WEBVTT and has lines such as 00:01.000 --> 00:04.000.',
    );
  return cues.map((c, i) => `${i + 1}\n${c}`).join('\n\n') + '\n';
}
export function srtToVtt(s: string) {
  if (!/\d,\d{3}\s*-->/.test(s))
    throw new UserError('No subtitles found. An SRT file has lines such as 00:00:01,000 --> 00:00:04,000.');
  return (
    'WEBVTT\n\n' +
    s
      .replace(/^\ufeff/, '')
      .replace(/\r/g, '')
      .trim()
      .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2') +
    '\n'
  );
}
export function hexToRgb(raw: string) {
  const h = raw.trim().replace(/^#/, '');
  if (!/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(h))
    throw new UserError(`“${raw.trim().slice(0, 20)}” is not a HEX colour. Try #1A9E8F.`);
  const f = h.length < 6 ? [...h].map((c) => c + c).join('') : h;
  const [r, g, b, a] = f.match(/../g)!.map((x) => parseInt(x, 16));
  return a === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(3)})`;
}
export function rgbToHex(raw: string) {
  const n = raw.match(/[\d.]+/g)?.map(Number) ?? [];
  if (n.length < 3 || n.slice(0, 3).some((x) => x > 255))
    throw new UserError('Enter three numbers from 0 to 255, such as 26, 158, 143.');
  const h = (x: number) => Math.round(x).toString(16).padStart(2, '0');
  return (
    '#' +
    n.slice(0, 3).map(h).join('') +
    (n[3] !== undefined && n[3] < 1 ? h(n[3] * 255) : '')
  ).toUpperCase();
}
const lines = (f: (s: string) => string) => (s: string) =>
  s
    .split('\n')
    .filter((l) => l.trim())
    .map(f)
    .join('\n');

export function unpackJs(s: string) {
  let code = s;
  // Dean Edwards packer: eval(function(p,a,c,k,e,d){...}('payload',base,count,'a|b|c'.split('|')...
  const m = code.match(
    /}\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'((?:[^'\\]|\\.)*)'\.split\('\|'\)/s,
  );
  if (m) {
    const radix = +m[2],
      dict = m[4].split('|');
    const enc = (c: number): string =>
      (c < radix ? '' : enc(Math.floor(c / radix))) +
      ((c %= radix) > 35 ? String.fromCharCode(c + 29) : c.toString(36));
    const map = new Map(dict.map((w, i) => [enc(i), w || enc(i)]));
    code = m[1].replace(/\\(['\\])/g, '$1').replace(/\b\w+\b/g, (w) => map.get(w) ?? w);
  }
  return code
    .replace(/\\x([0-7][0-9a-f])/gi, (all, h) => {
      const c = String.fromCharCode(parseInt(h, 16));
      return /[\x20-\x7e]/.test(c) && !/['"`\\]/.test(c) ? c : all;
    })
    .replace(/\\u00([0-7][0-9a-f])/gi, (all, h) => {
      const c = String.fromCharCode(parseInt(h, 16));
      return /[\x20-\x7e]/.test(c) && !/['"`\\]/.test(c) ? c : all;
    })
    .replace(/\b0x([0-9a-f]+)\b/gi, (_, h) => String(parseInt(h, 16)))
    .replace(/(?<=[\w$)\]])\[(['"])([A-Za-z_$][\w$]*)\1\]/g, '.$2')
    .replace(/!0(?![\d.])/g, 'true')
    .replace(/!1(?![\d.])/g, 'false');
}

export const web: Record<string, TextEngine> = {
  'url-parser': {
    mono: true,
    input: { sample: 'https://shop.example.com:8443/cups/blue?size=large&page=2#reviews' },
    run: (s) => {
      const u = url(s);
      return {
        rows: (
          [
            ['Protocol', u.protocol],
            ['Host', u.hostname],
            ['Port', u.port || 'default'],
            ['Path', u.pathname],
            ['User', u.username],
            ['Hash', u.hash],
            ...[...u.searchParams].map(([k, v]) => [`?${k}`, v]),
          ] as [string, string][]
        ).filter(([, v]) => v),
      };
    },
  },
  'utm-builder': {
    mono: true,
    input: false,
    options: [
      { id: 'url', label: 'Page address', type: 'text', default: 'https://example.com/sale' },
      {
        id: 'utm_source',
        label: 'Source',
        type: 'text',
        default: 'newsletter',
        hint: 'Where the visitor comes from',
      },
      { id: 'utm_medium', label: 'Medium', type: 'text', default: 'email', hint: 'The type of channel' },
      { id: 'utm_campaign', label: 'Campaign', type: 'text', default: 'spring_sale' },
      { id: 'utm_term', label: 'Term (optional)', type: 'text', default: '' },
      { id: 'utm_content', label: 'Content (optional)', type: 'text', default: '' },
    ],
    run: (_, v) => {
      const u = url(String(v.url));
      for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
        const x = String(v[k]).trim();
        if (x) u.searchParams.set(k, x);
      }
      return u.href;
    },
  },
  'uuid-generator': {
    mono: true,
    input: false,
    again: true,
    options: [
      {
        id: 'v',
        label: 'Version',
        type: 'select',
        default: '4',
        choices: [
          ['4', 'v4, fully random'],
          ['7', 'v7, sorts by time'],
        ],
      },
      { id: 'n', label: 'How many', type: 'number', default: 5, min: 1, max: 1000 },
      { id: 'up', label: 'Capital letters', type: 'checkbox', default: false },
    ],
    run: (_, v) =>
      Array.from({ length: Math.min(1000, Math.max(1, Number(v.n) || 1)) }, () => {
        let id: string;
        if (v.v === '7') {
          const b = crypto.getRandomValues(new Uint8Array(16));
          let t = Date.now();
          for (let i = 5; i >= 0; i--) {
            b[i] = t % 256;
            t = Math.floor(t / 256);
          }
          b[6] = (b[6] & 15) | 0x70;
          b[8] = (b[8] & 63) | 0x80;
          id = hex(b).replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
        } else id = crypto.randomUUID();
        return v.up ? id.toUpperCase() : id;
      }).join('\n'),
  },
  'wordpress-password-hash': {
    mono: true,
    input: false,
    again: true,
    options: [{ id: 'pw', label: 'New password', type: 'text', default: 'choose-a-long-password' }],
    run: (_, v) => {
      if (!v.pw) throw new UserError('Type a password first.');
      const h = phpass(String(v.pw));
      return {
        text: h,
        rows: [
          ['Where it goes', 'The user_pass column of the wp_users table'],
          ['What happens next', 'WordPress replaces it with a stronger hash when that user logs in'],
        ],
      };
    },
  },
  'htaccess-redirect-generator': {
    mono: true,
    ext: 'htaccess',
    input: false,
    options: [
      {
        id: 'kind',
        label: 'Redirect',
        type: 'select',
        default: 'page',
        choices: [
          ['page', 'One page to another'],
          ['domain', 'Old domain to new domain'],
          ['https', 'HTTP to HTTPS'],
          ['www', 'Add www'],
          ['nowww', 'Remove www'],
        ],
      },
      {
        id: 'code',
        label: 'Type',
        type: 'select',
        default: '301',
        choices: [
          ['301', 'Permanent (301)'],
          ['302', 'Temporary (302)'],
        ],
      },
      {
        id: 'from',
        label: 'From',
        type: 'text',
        default: '/old-page',
        showIf: (v) => v.kind === 'page' || v.kind === 'domain',
        hint: 'A path for one page, or a domain',
      },
      {
        id: 'to',
        label: 'To',
        type: 'text',
        default: 'https://example.com/new-page',
        showIf: (v) => v.kind === 'page' || v.kind === 'domain',
      },
    ],
    run: (_, v) => {
      const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const flags = `[L,R=${v.code}]`;
      const from = String(v.from).trim(),
        to = String(v.to).trim();
      const on = 'RewriteEngine On\n';
      switch (v.kind) {
        case 'https':
          return `${on}RewriteCond %{HTTPS} off\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} ${flags}`;
        case 'www':
          return `${on}RewriteCond %{HTTP_HOST} !^www\\. [NC]\nRewriteRule ^ https://www.%{HTTP_HOST}%{REQUEST_URI} ${flags}`;
        case 'nowww':
          return `${on}RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]\nRewriteRule ^ https://%1%{REQUEST_URI} ${flags}`;
        case 'domain':
          return `${on}RewriteCond %{HTTP_HOST} ^(www\\.)?${esc(url(from.replace(/^\/+/, '')).hostname.replace(/^www\./, ''))}$ [NC]\nRewriteRule ^ ${url(to).origin}%{REQUEST_URI} ${flags}`;
        default: {
          if (/[\s"]/.test(from + to)) throw new UserError('Addresses cannot contain spaces or quotes.');
          return `Redirect ${v.code} ${from.startsWith('/') ? from : '/' + from} ${to}`;
        }
      }
    },
  },
  'html-encode': {
    mono: true,
    input: { sample: '<a href="/tea?a=1&b=2">Tea & cake</a>' },
    options: [{ id: 'all', label: 'Also encode accents and symbols', type: 'checkbox', default: false }],
    run: (s, v) => {
      const t = s.replace(/[&<>"']/g, (c) => ents[c]);
      return v.all ? t.replace(/[^\x00-\x7f]/gu, (c) => `&#${c.codePointAt(0)};`) : t;
    },
  },
  'html-decode': {
    mono: true,
    input: { sample: '&lt;b&gt;Caf&eacute; &amp; bar&lt;/b&gt;' },
    run: (s) => {
      const t = new DOMParser()
        .parseFromString(`<!doctype html><body>`, 'text/html')
        .createElement('textarea');
      t.innerHTML = s.replace(/<\/textarea/gi, '&lt;/textarea');
      return t.value;
    },
  },
  'url-encode': {
    mono: true,
    input: { sample: 'tea & cake, 100% good' },
    options: [
      {
        id: 'mode',
        label: 'What are you encoding',
        type: 'select',
        default: 'part',
        choices: [
          ['part', 'One value inside a link'],
          ['full', 'A whole link'],
        ],
      },
    ],
    run: (s, v) => (v.mode === 'full' ? encodeURI(s) : encodeURIComponent(s)),
  },
  'url-decode': {
    mono: true,
    input: { sample: 'tea%20%26%20cake%2C%20100%25%20good' },
    options: [{ id: 'plus', label: 'Read + as a space', type: 'checkbox', default: true }],
    run: (s, v) => {
      try {
        return decodeURIComponent(v.plus ? s.replace(/\+/g, ' ') : s);
      } catch {
        throw new UserError('There is a % that is not followed by a valid code.');
      }
    },
  },
  'html-beautifier': beautify('html', htmlSample),
  'css-beautifier': beautify('css', cssSample),
  'javascript-beautifier': beautify('js', jsSample),
  'html-minifier': {
    mono: true,
    ext: 'html',
    input: { sample: `<main>\n  <h1>Hello</h1>\n  <!-- note -->\n  <p>Some <b>bold</b> text</p>\n</main>` },
    run: (s) => shrink(s, minifyHtml(s)),
  },
  'css-minifier': {
    mono: true,
    ext: 'css',
    input: { sample: cssSample },
    run: async (s) => {
      const c = await import('csso');
      try {
        return shrink(s, c.minify(s).css);
      } catch (e) {
        throw new UserError(`This CSS could not be read. ${(e as Error).message}`);
      }
    },
  },
  'javascript-minifier': {
    mono: true,
    ext: 'js',
    input: { sample: jsSample },
    run: async (s) => {
      const { minify } = await import('terser');
      try {
        return shrink(s, (await minify(s)).code ?? '');
      } catch (e) {
        const x = e as Error & { line?: number; col?: number };
        throw new UserError(
          `This JavaScript could not be read. ${x.message}${x.line ? ` at line ${x.line}, column ${x.col}` : ''}.`,
        );
      }
    },
  },
  'javascript-obfuscator': {
    mono: true,
    ext: 'js',
    input: { sample: jsSample },
    options: [
      {
        id: 'level',
        label: 'Strength',
        type: 'select',
        default: 'medium',
        choices: [
          ['light', 'Light, fastest'],
          ['medium', 'Medium'],
          ['strong', 'Strong, larger and slower'],
        ],
      },
    ],
    run: async (s, v) => {
      const m = await import('javascript-obfuscator');
      const o = (m as unknown as { default?: typeof m }).default ?? m;
      const strong = v.level === 'strong';
      try {
        return shrink(
          s,
          o
            .obfuscate(s, {
              compact: true,
              stringArray: v.level !== 'light',
              stringArrayThreshold: 1,
              stringArrayEncoding: strong ? ['base64'] : [],
              controlFlowFlattening: strong,
              deadCodeInjection: strong,
            })
            .getObfuscatedCode(),
        );
      } catch (e) {
        throw new UserError(`This JavaScript could not be read. ${(e as Error).message}`);
      }
    },
  },
  'javascript-deobfuscator': {
    mono: true,
    ext: 'js',
    input: {
      sample:
        "eval(function(p,a,c,k,e,d){}('0(\"1, 2!\")',3,3,'alert|Hello|world'.split('|'),0,{}))\nvar a=console['log'];a('\\x48\\x69',0x10)",
    },
    run: async (s) => {
      const lib = await import('js-beautify');
      return (lib.default ?? lib).js(unpackJs(s), { indent_size: 2 });
    },
  },
  'md5-generator': {
    mono: true,
    input: { sample: 'hello' },
    run: async (s) => {
      const b = bytes(s);
      const sha = async (n: string) => hex(await crypto.subtle.digest(n, b));
      return {
        rows: [
          ['MD5', hex(md5(b))],
          ['SHA-1', await sha('SHA-1')],
          ['SHA-256', await sha('SHA-256')],
          ['SHA-512', await sha('SHA-512')],
        ],
      };
    },
  },
  'base64-encode': {
    mono: true,
    input: { sample: 'Hello, नमस्ते' },
    options: [{ id: 'safe', label: 'Make it safe for links', type: 'checkbox', default: false }],
    run: (s, v) => {
      const r = b64encode(s);
      return v.safe ? r.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : r;
    },
  },
  'base64-decode': { mono: true, input: { sample: 'SGVsbG8sIOCkqOCkruCkuOCljeCkpOClhw==' }, run: b64decode },
  'hex-to-rgb': { mono: true, input: { sample: '#1A9E8F' }, run: lines(hexToRgb) },
  'rgb-to-hex': { mono: true, input: { sample: 'rgb(26, 158, 143)' }, run: lines(rgbToHex) },
  'vtt-to-srt': {
    mono: true,
    ext: 'srt',
    input: {
      sample: 'WEBVTT\n\n00:01.000 --> 00:04.000\nHello there.\n\n00:05.000 --> 00:07.500\nWelcome back.',
    },
    run: vttToSrt,
  },
  'srt-to-vtt': {
    mono: true,
    ext: 'vtt',
    input: {
      sample:
        '1\n00:00:01,000 --> 00:00:04,000\nHello there.\n\n2\n00:00:05,000 --> 00:00:07,500\nWelcome back.',
    },
    run: srtToVtt,
  },
};
