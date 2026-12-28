import { calcEngines } from '../engines/calc.ts';
import { defaults } from '../engines/options.ts';
import { textEngines } from '../engines/text/index.ts';
import { convertUnit, formatNumber, unitGroups } from '../engines/units.ts';
import type { Tool } from './types.ts';

export interface Faq {
  q: string;
  a: string;
}
export interface Example {
  title: string;
  head: string[];
  rows: string[][];
}
const an = (n: string) => (/^(?:[AEIO]|HTML|SRT|XML|MP|RGB)/i.test(n) ? 'an' : 'a');
const noun = (t: Tool) =>
  t.name.replace(/ (?:tool|checker|calculator|converter|generator)$/i, '').toLowerCase();

/** What happens to the visitor's data. This must match the code. */
export function privacy(t: Tool): string {
  if (t.slug === 'scan-to-pdf')
    return 'This runs in your browser, and your photos are never uploaded. If you use your phone, they go straight from the phone to this computer. Our server only introduces the two devices.';
  if (t.runsOn === 'browser')
    return t.slug === 'youtube-thumbnail-downloader'
      ? 'Your browser loads the pictures straight from YouTube. Nothing is sent to us.'
      : 'This runs in your browser. What you add here stays on your device and is never uploaded.';
  if (t.runner === 'ai')
    return 'Your PDF is read in your browser. Its text is sent to our server and on to Anthropic’s Claude to write the result. We do not store it.';
  if (t.runner === 'files')
    return 'This one needs our server. Your file is sent over an encrypted connection and deleted as soon as the result is ready.';
  if (t.runner === 'web')
    return 'Our server opens the address for you. We do not keep a list of what you check.';
  return t.slug === 'currency-converter'
    ? 'Rates come from our server. The amounts you type stay on your device.'
    : 'Our server answers this request and does not store it.';
}
export function steps(t: Tool): string[] {
  switch (t.runner) {
    case 'files':
      return [
        t.accepts?.some((a) => a === 'image' || a === 'heic')
          ? 'Choose your pictures, or drop them on the page.'
          : 'Choose your file, or drop it on the page.',
        'Set the options, if there are any. The starting values suit most files.',
        'Press the button, then download the result.',
      ];
    case 'pages':
      return [
        'Choose your PDF. Small previews of its pages appear.',
        t.slug === 'rotate-pdf'
          ? 'Turn single pages, or turn them all at once.'
          : t.slug === 'organize-pdf'
            ? 'Drag pages into order. Turn or delete any page you like.'
            : 'Click the pages, or type their numbers, such as 1-3, 5.',
        'Press the button, then download the new PDF.',
      ];
    case 'editor':
      return [
        'Choose your PDF. The first page opens on screen.',
        {
          'sign-pdf': 'Draw or type your signature, then drag it into place.',
          'redact-pdf':
            'Find words, emails, phone or card numbers, and untick what should stay. Or drag a box by hand.',
          'crop-pdf': 'Drag a box around the part you want to keep.',
          'pdf-forms': 'Fill in the fields, or add new ones to the page.',
        }[t.slug] ?? 'Choose a tool and add text, pictures, shapes or highlights.',
        'Save, then download the new PDF.',
      ];
    case 'compare':
      return [
        'Choose the older PDF, then the newer one.',
        'Press Compare PDFs.',
        'Read the result. Green words were added and red words were removed.',
      ];
    case 'text':
      return textEngines[t.slug].input === false
        ? ['Fill in the options.', 'The result updates as you type.', 'Copy it, or save it as a file.']
        : [
            'Type or paste your text on the left.',
            'Read the result on the right. It updates as you type.',
            'Copy it, or save it as a file.',
          ];
    case 'unit':
      return [
        'Type a number.',
        'Choose the unit you have and the unit you want.',
        'Read the answer. The table shows every other unit too.',
      ];
    case 'calc':
      return [
        'Fill in the numbers.',
        'Read the answer, which updates as you type.',
        'Change a value to compare another case.',
      ];
    case 'crop':
      return [
        'Choose your picture.',
        'Drag the box, or type an exact size.',
        'Press Crop picture and download it.',
      ];
    case 'web':
      return [
        'Type the address of a public page.',
        'Press the button and wait a few seconds.',
        t.slug === 'html-to-pdf' ? 'Download the PDF.' : 'Read the result.',
      ];
    case 'ai':
      return [
        'Choose a PDF, or paste text.',
        'Pick the length and language you want.',
        'Read the result as it is written, then copy or save it.',
      ];
    default:
      return (
        customSteps[t.slug] ?? [
          'Open the page.',
          'Your details appear straight away.',
          'Copy anything you need.',
        ]
      );
  }
}
const customSteps: Record<string, string[]> = {
  'scan-to-pdf': [
    'Open the camera, or choose photos you already have. On a computer, you can use your phone as the camera.',
    'Take one picture for each page.',
    'Press Save as PDF.',
  ],
  'image-to-base64': ['Choose a picture.', 'Choose if you want the “data:” part.', 'Copy the text.'],
  'base64-to-image': ['Paste the Base64 text.', 'Check the preview.', 'Save the picture.'],
  'qr-code-generator': [
    'Choose a link, text or Wi-Fi login.',
    'Type the details and pick a colour.',
    'Download the code as PNG or SVG.',
  ],
  'qr-code-decoder': [
    'Choose a picture that shows a QR code.',
    'Read the text inside it.',
    'Copy it, or open the link.',
  ],
  'open-multiple-urls': [
    'Paste your links, one per line.',
    'Press Open.',
    'Allow pop-ups if your browser asks.',
  ],
  'json-viewer': [
    'Paste your JSON.',
    'Fold and unfold the parts of the tree.',
    'Fix any error that is shown.',
  ],
  'json-editor': ['Paste your JSON.', 'Change values in the tree.', 'Copy the updated JSON.'],
  'currency-converter': [
    'Type an amount.',
    'Choose the two currencies.',
    'Read the result and the date of the rate.',
  ],
  'color-converter': [
    'Pick a colour, or type one in any format.',
    'Read it in every other format.',
    'Copy the one you need.',
  ],
  'youtube-thumbnail-downloader': [
    'Paste the link of a YouTube video.',
    'Look at the sizes.',
    'Open one and save it.',
  ],
  'ip-address-lookup': ['Type an IP address.', 'Press Look up.', 'Read who owns the network.'],
};
/** A worked example or lookup table, made by the same code that powers the tool. */
export function example(t: Tool): Example | null {
  if (t.runner === 'unit') {
    const g = unitGroups[t.slug],
      f = g.units.find((u) => u[0] === g.from)!,
      to = g.units.find((u) => u[0] === g.to)!,
      set =
        t.slug === 'temperature-converter'
          ? [-40, 0, 20, 37, 100, 180]
          : t.slug === 'pace-converter'
            ? [4, 4.5, 5, 5.5, 6, 7]
            : [1, 2, 5, 10, 50, 100];
    return {
      title: `${f[1]} to ${to[1].toLowerCase()}`,
      head: [`${f[1]} (${f[0]})`, `${to[1]} (${to[0]})`],
      rows: set.map((n) => [formatNumber(n), formatNumber(convertUnit(n, f, to))]),
    };
  }
  if (t.runner === 'calc') {
    const e = calcEngines[t.slug],
      v = defaults(e.options);
    if (v.on) v.on = '2026-01-01';
    const said = e.options
      .filter((o) => (o.showIf?.(v) ?? true) && o.type !== 'checkbox')
      .map(
        (o) =>
          `${o.label}: ${o.type === 'select' ? o.choices.find((c) => c[0] === v[o.id])?.[1] : v[o.id]}${'unit' in o && o.unit ? ` ${o.unit}` : ''}`,
      );
    return { title: 'Worked example', head: ['With these values', said.join('. ')], rows: e.run(v) };
  }
  if (t.category === 'binary') {
    const e = textEngines[t.slug],
      [, to] = t.slug.split('-to-'),
      from = t.slug.split('-to-')[0],
      list =
        from === 'text'
          ? ['A', 'Hi', '42', 'é']
          : to === 'text' || to === 'ascii' || from === 'ascii'
            ? ['A', 'Hi', '42'].map((s) => String(textEngines[`text-to-${from}`].run(s, {})))
            : [1, 8, 10, 64, 255, 1024].map((n) =>
                n.toString({ binary: 2, octal: 8, decimal: 10, hex: 16 }[from]).toUpperCase(),
              );
    return {
      title: 'Examples',
      head: t.name.split(' to ').map((s) => s[0].toUpperCase() + s.slice(1)),
      rows: list.map((s) => [s, String(e.run(s, {}))]),
    };
  }
  if (['number-to-words', 'number-to-roman'].includes(t.slug))
    return {
      title: 'Examples',
      head: ['Number', 'Result'],
      rows: ['4', '19', '90', '444', '2026'].map((n) => [n, String(textEngines[t.slug].run(n, {}))]),
    };
  return null;
}
const special: Record<string, Faq[]> = {
  'heic-to-jpg': [
    {
      q: 'Will the photo look the same?',
      a: 'Very nearly. It keeps its full size and is turned the right way up. JPG stores fewer colours than an iPhone can record, so very bright reds and greens may look slightly calmer. HDR brightness is not kept.',
    },
    {
      q: 'What happens to the location in my photos?',
      a: 'It is removed unless you untick “Remove location data”. The time zone goes with it. The date, camera model and exposure settings are kept. Serial numbers, owner names and other hidden details are never copied.',
    },
  ],
  'heic-to-pdf': [
    {
      q: 'What happens to the location in my photos?',
      a: 'It is removed unless you untick “Remove location data”. The time zone goes with it. The date, camera model and exposure settings are kept. Serial numbers, owner names and other hidden details are never copied.',
    },
  ],
  'compress-pdf': [
    {
      q: 'Will the text get blurry?',
      a: 'No. Only photos inside the PDF are re-encoded. Text and drawings are not touched, so they stay sharp at any zoom.',
    },
  ],
  'merge-pdf': [
    {
      q: 'How many PDFs can I merge?',
      a: 'There is no fixed limit. Your device does the work, so its memory is the limit. Most phones manage a few hundred pages.',
    },
  ],
  'protect-pdf': [
    {
      q: 'How strong is the lock?',
      a: 'It uses AES-256, the strongest encryption in the PDF standard. The strength also depends on your password, so choose a long one.',
    },
  ],
  'redact-pdf': [
    {
      q: 'Does the search find everything?',
      a: 'It finds text on the page, form answers, comments and link addresses, in capitals or not. It cannot see words inside pictures or scans, and it can miss a word that is spelled differently. It warns you about scanned pages. Always look through the pages yourself before you share the file.',
    },
    {
      q: 'Can someone remove the black boxes?',
      a: 'No. Each page you redact is redrawn as a picture with the boxes burned in, and the old page is not kept in the new file.',
    },
  ],
  'pdf-to-pdfa': [
    {
      q: 'What is PDF/A?',
      a: 'PDF/A is a version of PDF made for archives. It stores fonts and colours inside the file, so it looks the same in the future. Courts, libraries and governments often ask for it.',
    },
  ],
  'md5-generator': [
    {
      q: 'Is MD5 safe?',
      a: 'Not for security. Two different files can be made with the same MD5. It is still useful to check that a download is complete. Use SHA-256 when it matters.',
    },
  ],
  'digital-converter': [
    {
      q: 'Is 1 GB equal to 1000 MB or 1024 MB?',
      a: '1 GB is 1000 MB. The unit made of 1024 parts is the gibibyte: 1 GiB is 1024 MiB. Windows shows GiB but labels it GB, which is why a 500 GB drive looks like 465 GB.',
    },
  ],
  'temperature-converter': [
    {
      q: 'How do I convert Celsius to Fahrenheit?',
      a: 'Multiply by 1.8 and add 32. For example, 20 °C is 68 °F.',
    },
  ],
  'area-converter': [
    {
      q: 'How big is one ropani?',
      a: 'One ropani is 5,476 square feet, or about 508.74 square metres. It holds 16 aana. One bigha is 72,900 square feet and holds 20 kattha.',
    },
  ],
  'uuid-generator': [
    {
      q: 'Should I use v4 or v7?',
      a: 'Use v7 for database keys, because new ones sort after old ones and that keeps indexes fast. Use v4 when the time of creation should stay hidden.',
    },
  ],
  'what-is-my-ip': [
    {
      q: 'Can someone find my home with my IP address?',
      a: 'Not directly. It shows your internet provider and often a rough area. Only the provider can link it to a customer.',
    },
  ],
};
export function faqs(t: Tool): Faq[] {
  const out: Faq[] = [...(special[t.slug] ?? [])];
  if (t.runner === 'unit') {
    const e = example(t)!,
      g = unitGroups[t.slug];
    out.push({
      q: `How many ${g.to} are in 1 ${g.from}?`,
      a: `1 ${g.from} equals ${formatNumber(
        convertUnit(
          1,
          g.units.find((u) => u[0] === g.from)!,
          g.units.find((u) => u[0] === g.to)!,
        ),
      )} ${g.to}.`,
    });
    if (e.rows[3] && t.slug !== 'temperature-converter')
      out.push({
        q: `What is ${e.rows[3][0]} ${g.from} in ${g.to}?`,
        a: `${e.rows[3][0]} ${g.from} equals ${e.rows[3][1]} ${g.to}.`,
      });
  }
  if (t.runner === 'calc') out.push({ q: 'How is this worked out?', a: calcEngines[t.slug].formula });
  if (t.limit)
    out.push({
      q: `What can ${an(t.name)} ${noun(t)} tool not do?`.replace(
        /^What can an? .* tool not do\?$/,
        'Is there anything it cannot do?',
      ),
      a: t.limit,
    });
  out.push({
    q: ['files', 'pages', 'editor', 'crop', 'compare', 'ai'].includes(t.runner)
      ? 'Is my file private?'
      : 'Is what I type private?',
    a: privacy(t),
  });
  out.push({ q: 'Is it free?', a: `Yes. ${t.name} is free and does not need an account.` });
  return out;
}
