import type { Category, CategoryId, RunsOn, Runner, Tool } from './types';

export const categories: Category[] = [
  {
    id: 'pdf',
    name: 'PDF tools',
    short: 'PDF',
    icon: 'file-text',
    description: 'Merge, split, convert, edit, sign and protect PDF files.',
  },
  {
    id: 'image',
    name: 'Image tools',
    short: 'Images',
    icon: 'image',
    description: 'Resize, crop, rotate and convert pictures between common formats.',
  },
  {
    id: 'text',
    name: 'Text tools',
    short: 'Text',
    icon: 'type',
    description: 'Count, clean, sort and generate text.',
  },
  {
    id: 'web',
    name: 'Website tools',
    short: 'Website',
    icon: 'globe',
    description: 'Check pages, build links, and tidy or shrink HTML, CSS and JavaScript.',
  },
  {
    id: 'dev',
    name: 'Developer tools',
    short: 'Data',
    icon: 'braces',
    description: 'Read, validate and convert JSON, XML, CSV and TSV.',
  },
  {
    id: 'units',
    name: 'Unit converters',
    short: 'Units',
    icon: 'ruler',
    description: 'Convert measurements, currencies, numbers and numerals.',
  },
  {
    id: 'calculators',
    name: 'Calculators',
    short: 'Sums',
    icon: 'calculator',
    description: 'Work out loans, taxes, discounts, fees, ages and averages.',
  },
  {
    id: 'binary',
    name: 'Number and text codes',
    short: 'Codes',
    icon: 'binary',
    description: 'Move between text, binary, octal, decimal and hexadecimal.',
  },
  {
    id: 'everyday',
    name: 'Everyday tools',
    short: 'Everyday',
    icon: 'wand-sparkles',
    description: 'Colours, subtitles, hashes, Base64 and IP lookups.',
  },
];

type Extra = Partial<Pick<Tool, 'keywords' | 'accepts' | 'limit' | 'runsOn'>>;
type Row = [slug: string, name: string, icon: string, runner: Runner, description: string, extra?: Extra];

const group = (category: CategoryId, rows: Row[]): Tool[] =>
  rows.map(([slug, name, icon, runner, description, extra]) => ({
    slug,
    name,
    icon,
    runner,
    description,
    category,
    runsOn: 'browser' as RunsOn,
    ...extra,
  }));

const pdf = (extra: Extra = {}): Extra => ({ accepts: ['pdf'], ...extra });
const img = (extra: Extra = {}): Extra => ({ accepts: ['image'], ...extra });
const server = (extra: Extra = {}): Extra => ({ runsOn: 'server', ...extra });

const pdfTools = group('pdf', [
  [
    'merge-pdf',
    'Merge PDF',
    'combine',
    'files',
    'Combine several PDFs into one file, in the order you choose.',
    pdf({ keywords: 'join combine' }),
  ],
  [
    'split-pdf',
    'Split PDF',
    'scissors',
    'files',
    'Split a PDF into single pages, page ranges or equal parts.',
    pdf({ keywords: 'separate divide' }),
  ],
  [
    'remove-pages',
    'Remove PDF pages',
    'file-minus',
    'pages',
    'Pick the pages you do not want and save the PDF without them.',
    pdf({ keywords: 'delete pages' }),
  ],
  [
    'extract-pages',
    'Extract PDF pages',
    'file-output',
    'pages',
    'Pick pages from a PDF and save them as a new file.',
    pdf(),
  ],
  [
    'organize-pdf',
    'Organize PDF',
    'layout-grid',
    'pages',
    'Drag pages into a new order, rotate them, or delete them.',
    pdf({ keywords: 'reorder sort arrange' }),
  ],
  [
    'scan-to-pdf',
    'Scan to PDF',
    'scan-line',
    'custom',
    'Photograph pages with your camera or phone and save them as one PDF.',
    {
      keywords: 'camera document scanner phone mobile qr',
      limit:
        'Using your phone as the camera for a computer needs both on the same Wi-Fi, or the computer on the phone’s hotspot. Many office, school and café networks block it. You can then make the PDF on the phone instead.',
    },
  ],
  [
    'compress-pdf',
    'Compress PDF',
    'shrink',
    'files',
    'Make a PDF smaller by re-encoding its photos. Text stays sharp and selectable.',
    pdf({
      keywords: 'reduce size smaller',
      limit: 'A PDF that is mostly text has little to shrink, so it may come out almost the same size.',
    }),
  ],
  [
    'repair-pdf',
    'Repair PDF',
    'wrench',
    'files',
    'Rebuild a damaged PDF and recover the pages that can still be read.',
    server(
      pdf({ keywords: 'fix corrupt', limit: 'Data that is missing from the file cannot be brought back.' }),
    ),
  ],
  [
    'ocr-pdf',
    'OCR PDF',
    'scan-text',
    'files',
    'Turn a scanned PDF into one you can search, select and copy from.',
    server(
      pdf({
        keywords: 'text recognition searchable',
        limit: 'Accuracy depends on the scan. Faint or handwritten pages are often misread.',
      }),
    ),
  ],
  [
    'jpg-to-pdf',
    'JPG to PDF',
    'JPG>PDF',
    'files',
    'Turn JPG, PNG or WebP pictures into a single PDF.',
    img({ keywords: 'image photo png to pdf' }),
  ],
  [
    'heic-to-pdf',
    'HEIC to PDF',
    'HEIC>PDF',
    'files',
    'Put HEIC photos from an iPhone into a single PDF, one on each page.',
    {
      accepts: ['heic'],
      keywords: 'heif iphone photo picture',
      limit:
        'A Live Photo gives its still picture, without the moving part. Photos with more than 100 million pixels are not opened.',
    },
  ],
  [
    'word-to-pdf',
    'Word to PDF',
    'DOC>PDF',
    'files',
    'Convert DOC, DOCX or ODT documents to PDF.',
    server({ accepts: ['word'], keywords: 'docx' }),
  ],
  [
    'powerpoint-to-pdf',
    'PowerPoint to PDF',
    'PPT>PDF',
    'files',
    'Convert PPT, PPTX or ODP slides to PDF.',
    server({ accepts: ['powerpoint'], keywords: 'pptx slides' }),
  ],
  [
    'excel-to-pdf',
    'Excel to PDF',
    'XLS>PDF',
    'files',
    'Convert XLS, XLSX or ODS spreadsheets to PDF.',
    server({ accepts: ['excel'], keywords: 'xlsx spreadsheet' }),
  ],
  [
    'html-to-pdf',
    'HTML to PDF',
    'URL>PDF',
    'web',
    'Save a public web page as a PDF from its address.',
    server({ keywords: 'webpage url print', limit: 'Pages that need a login cannot be captured.' }),
  ],
  [
    'pdf-to-jpg',
    'PDF to JPG',
    'PDF>JPG',
    'files',
    'Save every PDF page as a JPG or PNG picture.',
    pdf({ keywords: 'image png' }),
  ],
  [
    'pdf-to-word',
    'PDF to Word',
    'PDF>DOC',
    'files',
    'Turn a PDF into a Word document you can edit, with its tables, pictures and columns.',
    pdf({
      keywords: 'docx editable',
      limit:
        'Lines can break in slightly different places, charts become pictures, and complex designs will not match exactly. Some joined Nepali and Hindi letters can be missing. Scans need OCR first.',
    }),
  ],
  [
    'pdf-to-powerpoint',
    'PDF to PowerPoint',
    'PDF>PPT',
    'files',
    'Turn each PDF page into a slide, as a picture or as editable text.',
    pdf({
      keywords: 'pptx slides',
      limit: 'Editable mode places the text only. Picture mode keeps the exact look but cannot be edited.',
    }),
  ],
  [
    'pdf-to-excel',
    'PDF to Excel',
    'PDF>XLS',
    'files',
    'Read the rows and columns of a PDF into an Excel workbook.',
    pdf({
      keywords: 'xlsx table extract',
      limit: 'Columns are worked out from spacing, so merged cells may need tidying.',
    }),
  ],
  [
    'pdf-to-pdfa',
    'PDF to PDF/A',
    'PDF>/A',
    'files',
    'Convert a PDF to the PDF/A-2b format used for long-term archiving.',
    server(pdf({ keywords: 'archive iso' })),
  ],
  [
    'rotate-pdf',
    'Rotate PDF',
    'rotate-cw',
    'pages',
    'Turn one page or every page of a PDF and save it that way.',
    pdf(),
  ],
  [
    'add-page-numbers',
    'Add page numbers',
    'list-ordered',
    'files',
    'Print page numbers on a PDF, where and how you want them.',
    pdf({ keywords: 'numbering' }),
  ],
  [
    'add-watermark',
    'Add watermark',
    'stamp',
    'files',
    'Stamp text or a picture across the pages of a PDF.',
    pdf({ keywords: 'logo confidential draft' }),
  ],
  [
    'crop-pdf',
    'Crop PDF',
    'crop',
    'editor',
    'Draw a box around the part of the page you want to keep.',
    pdf({
      keywords: 'trim margins',
      limit:
        'Cropping hides what is outside the box. It does not delete it, so use Redact PDF for private content.',
    }),
  ],
  [
    'edit-pdf',
    'Edit PDF',
    'pen-line',
    'editor',
    'Add text, pictures, shapes, highlights and drawings to a PDF.',
    pdf({
      keywords: 'annotate write draw',
      limit: 'It adds content on top of the page. It does not rewrite text that is already there.',
    }),
  ],
  [
    'pdf-forms',
    'PDF forms',
    'text-cursor-input',
    'editor',
    'Fill in the fields of a PDF form, or add new fields to any PDF.',
    pdf({ keywords: 'fill fillable field' }),
  ],
  [
    'unlock-pdf',
    'Unlock PDF',
    'lock-open',
    'files',
    'Remove the password from a PDF that you can already open.',
    pdf({
      keywords: 'remove password decrypt',
      limit: 'You need to know the password. This tool does not guess or break passwords.',
    }),
  ],
  [
    'protect-pdf',
    'Protect PDF',
    'lock',
    'files',
    'Lock a PDF with a password, using AES-256 encryption.',
    pdf({ keywords: 'encrypt password secure' }),
  ],
  [
    'sign-pdf',
    'Sign PDF',
    'signature',
    'editor',
    'Draw or type your signature and place it on a PDF.',
    pdf({
      keywords: 'esign signature',
      limit: 'This places a picture of your signature. It is not a certificate-based digital signature.',
    }),
  ],
  [
    'redact-pdf',
    'Redact PDF',
    'eraser',
    'editor',
    'Find and black out private words or areas, and remove them from the file for good.',
    pdf({
      keywords: 'hide censor black out find search words emails phone card numbers',
      limit:
        'Pages you redact become pictures, so their text can no longer be selected. The search does not see words inside pictures or scans.',
    }),
  ],
  [
    'compare-pdf',
    'Compare PDF',
    'git-compare',
    'compare',
    'See which words were added or removed between two PDFs.',
    pdf({
      keywords: 'difference diff versions',
      limit: 'It compares text. Changes to pictures or layout are not shown.',
    }),
  ],
  [
    'ai-summarizer',
    'AI summarizer',
    'sparkles',
    'ai',
    'Get a short, clear summary of a PDF or pasted text.',
    server(
      pdf({
        keywords: 'summary tldr',
        limit: 'AI can make mistakes, so check anything important against the document.',
      }),
    ),
  ],
  [
    'translate-pdf',
    'Translate PDF',
    'languages',
    'ai',
    'Translate the text of a PDF into another language.',
    server(
      pdf({
        keywords: 'language translation nepali hindi',
        limit: 'You get the translated text, not a copy of the original page layout.',
      }),
    ),
  ],
  [
    'pdf-to-markdown',
    'PDF to Markdown',
    'PDF>MD',
    'files',
    'Convert a PDF to Markdown with its headings, lists and paragraphs.',
    pdf({ keywords: 'md text' }),
  ],
]);

const imageTools = group('image', [
  [
    'image-converter',
    'Image converter',
    'images',
    'files',
    'Convert pictures to JPG, PNG, WebP, BMP, GIF or ICO.',
    img({ keywords: 'format change' }),
  ],
  [
    'heic-to-jpg',
    'HEIC to JPG',
    'HEIC>JPG',
    'files',
    'Turn HEIC photos from an iPhone into JPG pictures that open anywhere.',
    {
      accepts: ['heic'],
      keywords: 'heif iphone photo jpeg convert',
      limit:
        'A Live Photo gives its still picture, without the moving part. Photos with more than 100 million pixels are not opened.',
    },
  ],
  [
    'image-resizer',
    'Image resizer',
    'scaling',
    'files',
    'Change the size of a picture in pixels or percent.',
    img({ keywords: 'resize dimensions' }),
  ],
  [
    'image-cropper',
    'Image cropper',
    'crop',
    'crop',
    'Cut a picture down to the part you want, freely or at a fixed ratio.',
    img({ keywords: 'cut trim' }),
  ],
  [
    'image-enlarger',
    'Image enlarger',
    'expand',
    'files',
    'Make a picture 2 to 4 times bigger with smooth scaling.',
    img({
      keywords: 'upscale bigger',
      limit: 'It scales smoothly but cannot invent detail that was never in the picture.',
    }),
  ],
  [
    'image-compressor',
    'Image compressor',
    'shrink',
    'files',
    'Shrink the file size of a picture by lowering its quality a little.',
    img({ keywords: 'reduce size optimise' }),
  ],
  [
    'rotate-image',
    'Rotate image',
    'rotate-cw',
    'files',
    'Turn a picture by 90, 180 or any other number of degrees.',
    img(),
  ],
  [
    'flip-image',
    'Flip image',
    'flip-horizontal-2',
    'files',
    'Mirror a picture left to right or top to bottom.',
    img({ keywords: 'mirror' }),
  ],
  [
    'image-to-base64',
    'Image to Base64',
    'IMG>B64',
    'custom',
    'Turn a picture into a Base64 string or data URI.',
    img({ keywords: 'data uri' }),
  ],
  [
    'base64-to-image',
    'Base64 to image',
    'B64>IMG',
    'custom',
    'Turn a Base64 string back into a picture you can save.',
  ],
  ...(
    [
      ['jpg', 'png'],
      ['png', 'jpg'],
      ['webp', 'jpg'],
      ['webp', 'png'],
      ['jpg', 'webp'],
      ['png', 'webp'],
      ['jpg', 'bmp'],
      ['png', 'bmp'],
      ['jpg', 'gif'],
      ['png', 'gif'],
      ['jpg', 'ico'],
      ['png', 'ico'],
    ] as const
  ).map(([a, b]): Row => {
    const n = (s: string) => (s === 'webp' ? 'WebP' : s.toUpperCase());
    const why: Record<string, string> = {
      png: 'PNG keeps every pixel and supports transparency',
      jpg: 'JPG is small and opens everywhere',
      webp: 'WebP is usually smaller than JPG or PNG',
      bmp: 'BMP is an uncompressed format that older software reads',
      gif: 'GIF is limited to 256 colours',
      ico: 'ICO is the format used for favicons and Windows icons',
    };
    return [
      `${a}-to-${b}`,
      `${n(a)} to ${n(b)}`,
      `${n(a).toUpperCase()}>${n(b).toUpperCase()}`,
      'files',
      `Convert ${n(a)} pictures to ${n(b)}. ${why[b]}.`,
      img(),
    ];
  }),
  [
    'ico-to-png',
    'ICO to PNG',
    'ICO>PNG',
    'files',
    'Save the largest picture inside an ICO file as a PNG.',
    { accepts: ['ico'] },
  ],
  [
    'ico-converter',
    'ICO converter',
    'app-window',
    'files',
    'Make one ICO file with 16, 32, 48 and 256 pixel icons inside.',
    img({ keywords: 'favicon generator' }),
  ],
]);

const textTools = group('text', [
  [
    'word-counter',
    'Word counter',
    'letter-text',
    'text',
    'Count words, characters, sentences, paragraphs and reading time.',
    { keywords: 'character count' },
  ],
  [
    'case-converter',
    'Case converter',
    'case-sensitive',
    'text',
    'Change text to upper, lower, title, sentence, camel, snake or kebab case.',
    { keywords: 'uppercase lowercase' },
  ],
  [
    'text-to-slug',
    'Text to slug',
    'link',
    'text',
    'Turn a title into a clean web address.',
    { keywords: 'url permalink' },
  ],
  [
    'remove-line-breaks',
    'Remove line breaks',
    'wrap-text',
    'text',
    'Join broken lines into flowing paragraphs.',
    { keywords: 'newline' },
  ],
  [
    'text-sorter',
    'Text sorter',
    'arrow-down-a-z',
    'text',
    'Sort lines by letter, number or length, and drop duplicates.',
    { keywords: 'alphabetical order' },
  ],
  ['text-repeater', 'Text repeater', 'repeat', 'text', 'Repeat a word or line as many times as you need.'],
  [
    'comma-separator',
    'Comma separator',
    'separator-vertical',
    'text',
    'Turn a column into a comma-separated list, or a list into a column.',
    { keywords: 'delimiter list' },
  ],
  [
    'lorem-ipsum-generator',
    'Lorem ipsum generator',
    'pilcrow',
    'text',
    'Make placeholder paragraphs, sentences or words.',
    { keywords: 'dummy text' },
  ],
  [
    'random-word-generator',
    'Random word generator',
    'dices',
    'text',
    'Get random English words for games, names or practice.',
  ],
  [
    'privacy-policy-generator',
    'Privacy policy generator',
    'shield-check',
    'text',
    'Draft a starter privacy policy for a website.',
    { limit: 'This is a starting draft, not legal advice. Have it checked for your country.' },
  ],
  [
    'terms-and-conditions-generator',
    'Terms and conditions generator',
    'scroll-text',
    'text',
    'Draft starter terms and conditions for a website.',
    { limit: 'This is a starting draft, not legal advice. Have it checked for your country.' },
  ],
  [
    'disclaimer-generator',
    'Disclaimer generator',
    'triangle-alert',
    'text',
    'Draft a starter disclaimer for a website or blog.',
    { limit: 'This is a starting draft, not legal advice. Have it checked for your country.' },
  ],
]);

const webTools = group('web', [
  [
    'website-status-checker',
    'Website status checker',
    'activity',
    'web',
    'See whether a website is up, and which status code it returns.',
    server({ keywords: 'down online' }),
  ],
  [
    'website-seo-score-checker',
    'Website SEO score checker',
    'chart-line',
    'web',
    'Check a page for 15 on-page SEO basics and get a list of fixes.',
    server({
      keywords: 'audit meta',
      limit: 'It checks the page itself. It cannot see rankings, backlinks or traffic.',
    }),
  ],
  [
    'website-speed-checker',
    'Website speed checker',
    'gauge',
    'web',
    'Time how long a page takes to connect, respond and download.',
    server({
      keywords: 'performance load',
      limit: 'It times the HTML from our server. It does not measure Core Web Vitals.',
    }),
  ],
  [
    'ping-website',
    'Online ping website tool',
    'radar',
    'web',
    'Send five requests to a website and compare the response times.',
    server({ keywords: 'latency' }),
  ],
  [
    'page-size-checker',
    'Page size checker',
    'weight',
    'web',
    'See how large a page is, before and after compression.',
    server({ keywords: 'kb weight' }),
  ],
  [
    'get-source-code',
    'Get source code of webpage',
    'code-xml',
    'web',
    'Fetch the HTML source of any public page.',
    server({ keywords: 'view source' }),
  ],
  [
    'what-is-my-browser',
    'What is my browser',
    'app-window',
    'custom',
    'See your browser, version, system and language.',
  ],
  [
    'what-is-my-user-agent',
    'What is my user agent',
    'id-card',
    'custom',
    'See and copy the user agent string your browser sends.',
  ],
  [
    'what-is-my-screen-resolution',
    'What is my screen resolution',
    'monitor',
    'custom',
    'See your screen size, window size and pixel density.',
    { keywords: 'display' },
  ],
  [
    'qr-code-generator',
    'QR code generator',
    'qr-code',
    'custom',
    'Make a QR code for a link, text or Wi-Fi, as PNG or SVG.',
  ],
  [
    'qr-code-decoder',
    'QR code decoder',
    'scan-qr-code',
    'custom',
    'Read what a QR code says from a picture.',
    img({ keywords: 'scanner reader' }),
  ],
  [
    'open-multiple-urls',
    'Open multiple URLs',
    'external-link',
    'custom',
    'Open a list of links in new tabs with one click.',
    { limit: 'Your browser may ask you to allow pop-ups the first time.' },
  ],
  ['url-parser', 'URL parser', 'split', 'text', 'Break a web address into its parts and query values.'],
  [
    'utm-builder',
    'UTM builder',
    'tags',
    'text',
    'Add campaign tags to a link so analytics can track it.',
    { keywords: 'campaign tracking' },
  ],
  [
    'uuid-generator',
    'UUID generator',
    'fingerprint',
    'text',
    'Make random (v4) or time-ordered (v7) UUIDs.',
    { keywords: 'guid' },
  ],
  [
    'wordpress-password-hash',
    'WordPress password hash',
    'key-round',
    'text',
    'Make a password hash you can paste into the WordPress database.',
    { keywords: 'wp phpass reset admin' },
  ],
  [
    'htaccess-redirect-generator',
    '.htaccess redirect generator',
    'corner-down-right',
    'text',
    'Write Apache redirect rules for pages, HTTPS and www.',
    { keywords: '301 apache' },
  ],
  [
    'html-encode',
    'HTML encode',
    'HTML>&lt;',
    'text',
    'Turn special characters into safe HTML entities.',
    { keywords: 'escape entities' },
  ],
  [
    'html-decode',
    'HTML decode',
    '&lt;>HTML',
    'text',
    'Turn HTML entities back into normal characters.',
    { keywords: 'unescape' },
  ],
  ['url-encode', 'URL encode', 'URL>%20', 'text', 'Make text safe to use inside a web address.'],
  ['url-decode', 'URL decode', '%20>URL', 'text', 'Turn percent-encoded text back into something readable.'],
  [
    'html-beautifier',
    'HTML beautifier',
    'HTML>indent-increase',
    'text',
    'Indent messy HTML so it is easy to read.',
    { keywords: 'format pretty' },
  ],
  [
    'html-minifier',
    'HTML minifier',
    'HTML>minimize-2',
    'text',
    'Remove comments and spare spaces from HTML.',
    { keywords: 'compress' },
  ],
  [
    'css-beautifier',
    'CSS beautifier',
    'CSS>indent-increase',
    'text',
    'Indent messy CSS so it is easy to read.',
    { keywords: 'format pretty' },
  ],
  [
    'css-minifier',
    'CSS minifier',
    'CSS>minimize-2',
    'text',
    'Shrink CSS without changing how it works.',
    { keywords: 'compress' },
  ],
  [
    'javascript-beautifier',
    'JavaScript beautifier',
    'JS>indent-increase',
    'text',
    'Indent messy JavaScript so it is easy to read.',
    { keywords: 'js format pretty' },
  ],
  [
    'javascript-minifier',
    'JavaScript minifier',
    'JS>minimize-2',
    'text',
    'Shrink JavaScript with Terser.',
    { keywords: 'js compress uglify' },
  ],
  [
    'javascript-obfuscator',
    'JavaScript obfuscator',
    'JS>venetian-mask',
    'text',
    'Make JavaScript hard to read while it still runs.',
    {
      keywords: 'js protect',
      limit: 'Obfuscation slows readers down. It does not make secrets in your code safe.',
    },
  ],
  [
    'javascript-deobfuscator',
    'JavaScript deobfuscator',
    'JS>glasses',
    'text',
    'Unpack and tidy packed or escaped JavaScript.',
    {
      keywords: 'js unpack',
      limit: 'It handles packed code and escaped strings. Renamed variables cannot be recovered.',
    },
  ],
]);

const devTools = group('dev', [
  [
    'json-formatter',
    'JSON formatter',
    'braces',
    'text',
    'Indent JSON and optionally sort its keys.',
    { keywords: 'pretty print beautify' },
  ],
  [
    'json-validator',
    'JSON validator',
    'circle-check-big',
    'text',
    'Check JSON and find the line where it breaks.',
    { keywords: 'lint' },
  ],
  ['json-viewer', 'JSON viewer', 'list-tree', 'custom', 'Explore JSON as a tree you can fold.'],
  ['json-editor', 'JSON editor', 'square-pen', 'custom', 'Edit JSON values in a tree and copy the result.'],
  [
    'json-minify',
    'JSON minify',
    'JSON>minimize-2',
    'text',
    'Remove every spare space from JSON.',
    { keywords: 'compress' },
  ],
  ['json-to-csv', 'JSON to CSV', 'JSON>CSV', 'text', 'Turn a JSON list into a CSV table.'],
  ['json-to-tsv', 'JSON to TSV', 'JSON>TSV', 'text', 'Turn a JSON list into a tab-separated table.'],
  ['json-to-xml', 'JSON to XML', 'JSON>XML', 'text', 'Turn JSON into an XML document.'],
  ['json-to-text', 'JSON to text', 'JSON>TXT', 'text', 'Turn JSON into plain, readable lines.'],
  ['csv-to-json', 'CSV to JSON', 'CSV>JSON', 'text', 'Turn a CSV table into a JSON list.'],
  ['tsv-to-json', 'TSV to JSON', 'TSV>JSON', 'text', 'Turn a tab-separated table into a JSON list.'],
  ['xml-to-json', 'XML to JSON', 'XML>JSON', 'text', 'Turn an XML document into JSON.'],
]);

const unitTools = group('units', [
  [
    'length-converter',
    'Length converter',
    'ruler',
    'unit',
    'Convert metres, feet, inches, miles and other lengths.',
    { keywords: 'm cm mm km ft feet inch inches in mile yard' },
  ],
  [
    'area-converter',
    'Area converter',
    'square-dashed',
    'unit',
    'Convert square metres, acres, hectares, ropani, bigha and more.',
    { keywords: 'sqft sqm acre hectare ropani aana bigha kattha land' },
  ],
  [
    'weight-converter',
    'Weight converter',
    'weight',
    'unit',
    'Convert kilograms, pounds, ounces, tola and other weights.',
    { keywords: 'mass kg g lb lbs oz tola pound' },
  ],
  [
    'volume-converter',
    'Volume converter',
    'beaker',
    'unit',
    'Convert litres, gallons, cups, millilitres and more.',
    { keywords: 'litre liter ml gallon cup' },
  ],
  [
    'temperature-converter',
    'Temperature converter',
    'thermometer',
    'unit',
    'Convert Celsius, Fahrenheit, Kelvin and Rankine.',
    { keywords: 'c f celsius fahrenheit kelvin' },
  ],
  [
    'quantity-converter',
    'Quantity converter',
    'package',
    'unit',
    'Convert each, pairs, dozens, scores and gross.',
    { keywords: 'each dozen' },
  ],
  [
    'time-converter',
    'Time converter',
    'clock',
    'unit',
    'Convert seconds, minutes, hours, days, weeks and years.',
    { keywords: 'seconds minutes hours days' },
  ],
  [
    'digital-converter',
    'Digital storage converter',
    'hard-drive',
    'unit',
    'Convert bits, bytes, MB, GB, MiB, GiB and more.',
    { keywords: 'data mb gb tb megabyte gigabyte' },
  ],
  ['parts-per-converter', 'Parts-per converter', 'droplets', 'unit', 'Convert percent, ppm, ppb and ppt.'],
  [
    'speed-converter',
    'Speed converter',
    'gauge',
    'unit',
    'Convert km/h, mph, m/s, knots and more.',
    { keywords: 'kmh kph mph knots' },
  ],
  [
    'pace-converter',
    'Pace converter',
    'footprints',
    'unit',
    'Convert running pace between minutes per kilometre and per mile.',
  ],
  [
    'pressure-converter',
    'Pressure converter',
    'circle-gauge',
    'unit',
    'Convert bar, psi, pascal, atm and mmHg.',
    { keywords: 'bar psi pa' },
  ],
  ['current-converter', 'Current converter', 'zap', 'unit', 'Convert amperes, milliamperes and kiloamperes.'],
  ['voltage-converter', 'Voltage converter', 'plug-zap', 'unit', 'Convert volts, millivolts and kilovolts.'],
  [
    'power-converter',
    'Power converter',
    'power',
    'unit',
    'Convert watts, kilowatts, horsepower and BTU per hour.',
    { keywords: 'kw hp watt horsepower' },
  ],
  [
    'reactive-power-converter',
    'Reactive power converter',
    'waves',
    'unit',
    'Convert VAR, kVAR, MVAR and GVAR.',
  ],
  [
    'apparent-power-converter',
    'Apparent power converter',
    'activity',
    'unit',
    'Convert VA, kVA, MVA and GVA.',
  ],
  [
    'energy-converter',
    'Energy converter',
    'battery-charging',
    'unit',
    'Convert joules, calories, kilowatt-hours and BTU.',
    { keywords: 'kwh joule calorie btu' },
  ],
  [
    'reactive-energy-converter',
    'Reactive energy converter',
    'battery',
    'unit',
    'Convert VARh, kVARh, MVARh and GVARh.',
  ],
  [
    'volumetric-flow-rate-converter',
    'Volumetric flow rate converter',
    'waves-ladder',
    'unit',
    'Convert litres per second, m³/h, gallons per minute and more.',
    { keywords: 'gpm lpm' },
  ],
  [
    'illuminance-converter',
    'Illuminance converter',
    'lightbulb',
    'unit',
    'Convert lux, foot-candles and phot.',
  ],
  [
    'frequency-converter',
    'Frequency converter',
    'audio-waveform',
    'unit',
    'Convert hertz, kilohertz, gigahertz and rpm.',
    { keywords: 'hz mhz ghz' },
  ],
  [
    'angle-converter',
    'Angle converter',
    'triangle-right',
    'unit',
    'Convert degrees, radians, gradians and turns.',
    { keywords: 'degree radian' },
  ],
  [
    'torque-converter',
    'Torque converter',
    'nut',
    'unit',
    'Convert newton-metres, foot-pounds and kilogram-force metres.',
    { keywords: 'nm lbft' },
  ],
  [
    'charge-converter',
    'Charge converter',
    'battery-medium',
    'unit',
    'Convert coulombs, ampere-hours and milliampere-hours.',
  ],
  [
    'currency-converter',
    'Currency converter',
    'banknote',
    'custom',
    'Convert currencies at the latest daily reference rate.',
    server({
      keywords: 'exchange rate usd eur inr npr bdt',
      limit: 'These are daily reference rates. Banks and cards add their own margin.',
    }),
  ],
  [
    'number-to-words',
    'Number to word converter',
    '123>ABC',
    'text',
    'Write a number out in English words.',
    { keywords: 'cheque spell' },
  ],
  [
    'words-to-number',
    'Word to number converter',
    'ABC>123',
    'text',
    'Turn a number written in words back into digits.',
  ],
  [
    'number-to-roman',
    'Number to Roman numerals',
    '12>XII',
    'text',
    'Write a number from 1 to 3,999 in Roman numerals.',
  ],
  [
    'roman-to-number',
    'Roman numerals to number',
    'XII>12',
    'text',
    'Read a Roman numeral as a normal number.',
  ],
]);

const calcTools = group('calculators', [
  [
    'age-calculator',
    'Age calculator',
    'cake',
    'calc',
    'Work out an exact age in years, months and days.',
    { keywords: 'birthday date' },
  ],
  [
    'percentage-calculator',
    'Percentage calculator',
    'percent',
    'calc',
    'Find a percentage, a share, or the change between two numbers.',
  ],
  [
    'average-calculator',
    'Average calculator',
    'sigma',
    'calc',
    'Get the mean, median, mode, range and spread of a list.',
    { keywords: 'mean median mode' },
  ],
  [
    'loan-calculator',
    'Loan calculator',
    'landmark',
    'calc',
    'Work out monthly payments and total interest on a loan.',
    { keywords: 'emi mortgage' },
  ],
  [
    'discount-calculator',
    'Discount calculator',
    'badge-percent',
    'calc',
    'Find the sale price and how much you save.',
  ],
  [
    'margin-calculator',
    'Margin calculator',
    'trending-up',
    'calc',
    'Find profit, margin and markup from cost and price.',
    { keywords: 'profit markup' },
  ],
  [
    'sales-tax-calculator',
    'Sales tax calculator',
    'receipt',
    'calc',
    'Add sales tax to a price, or take it out.',
  ],
  [
    'gst-calculator',
    'GST calculator',
    'receipt-text',
    'calc',
    'Add or remove GST at any rate.',
    { keywords: 'vat' },
  ],
  [
    'confidence-interval-calculator',
    'Confidence interval calculator',
    'chart-spline',
    'calc',
    'Get the confidence interval for a sample mean.',
    { keywords: 'statistics' },
  ],
  [
    'probability-calculator',
    'Probability calculator',
    'dice-5',
    'calc',
    'Combine the chances of two independent events.',
  ],
  [
    'cpm-calculator',
    'CPM calculator',
    'megaphone',
    'calc',
    'Work out ad cost per thousand views, total cost or impressions.',
    { keywords: 'advertising' },
  ],
  [
    'paypal-fee-calculator',
    'PayPal fee calculator',
    'wallet',
    'calc',
    'See the fee on a payment and how much to ask for.',
    {
      limit:
        'It starts with PayPal’s US checkout rate. Rates differ by country, so change them to match your account.',
    },
  ],
  [
    'bkash-charge-calculator',
    'bKash charge calculator',
    'BKASH>smartphone',
    'calc',
    'Work out the bKash cash-out charge for any amount.',
    { limit: 'Rates change. Check the bKash app before you rely on the result.' },
  ],
  [
    'nagad-charge-calculator',
    'Nagad charge calculator',
    'NAGAD>smartphone',
    'calc',
    'Work out the Nagad cash-out charge for any amount.',
    { limit: 'Enter the rate shown in your Nagad app. The starting rate is only an example.' },
  ],
  [
    'rocket-charge-calculator',
    'Rocket charge calculator',
    'ROCKET>smartphone',
    'calc',
    'Work out the Rocket cash-out charge for any amount.',
    { limit: 'Enter the rate shown in your Rocket app. The starting rate is only an example.' },
  ],
]);

const codeName: Record<string, [string, string]> = {
  text: ['text', 'TXT'],
  ascii: ['ASCII', 'ASC'],
  binary: ['binary', '01'],
  octal: ['octal', 'OCT'],
  decimal: ['decimal', 'DEC'],
  hex: ['hex', 'HEX'],
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const codePairs: [string, string][] = [
  ['text', 'binary'],
  ['binary', 'text'],
  ['hex', 'binary'],
  ['binary', 'hex'],
  ['ascii', 'binary'],
  ['binary', 'ascii'],
  ['decimal', 'binary'],
  ['binary', 'decimal'],
  ['text', 'ascii'],
  ['ascii', 'text'],
  ['hex', 'decimal'],
  ['decimal', 'hex'],
  ['octal', 'binary'],
  ['binary', 'octal'],
  ['octal', 'decimal'],
  ['decimal', 'octal'],
  ['hex', 'octal'],
  ['octal', 'hex'],
  ['text', 'octal'],
  ['octal', 'text'],
  ['text', 'hex'],
  ['hex', 'text'],
  ['text', 'decimal'],
  ['decimal', 'text'],
];
const binaryTools = group(
  'binary',
  codePairs.map(([a, b]): Row => {
    const [an, ai] = codeName[a];
    const [bn, bi] = codeName[b];
    const from = a === 'text' ? 'normal text' : a === 'ascii' ? 'ASCII codes' : `${an} values`;
    const to = b === 'text' ? 'readable text' : b === 'ascii' ? 'ASCII codes' : `${bn} values`;
    return [
      `${a}-to-${b}`,
      `${cap(an)} to ${bn}`,
      `${ai}>${bi}`,
      'text',
      `Convert ${from} to ${to}, with the steps shown.`,
    ];
  }),
);

const everydayTools = group('everyday', [
  [
    'md5-generator',
    'MD5 and SHA generator',
    'hash',
    'text',
    'Get the MD5, SHA-1, SHA-256 and SHA-512 hash of any text.',
    {
      keywords: 'checksum',
      limit: 'MD5 and SHA-1 are fine for checksums. Do not use them to store passwords.',
    },
  ],
  ['base64-encode', 'Base64 encode', 'TXT>B64', 'text', 'Turn text into Base64, in any language.'],
  ['base64-decode', 'Base64 decode', 'B64>TXT', 'text', 'Turn Base64 back into text.'],
  [
    'color-converter',
    'Color converter',
    'palette',
    'custom',
    'Convert a colour between HEX, RGB, HSL, OKLCH and CMYK.',
    { keywords: 'colour picker' },
  ],
  ['hex-to-rgb', 'HEX to RGB', 'HEX>RGB', 'text', 'Convert a HEX colour code to RGB.'],
  ['rgb-to-hex', 'RGB to HEX', 'RGB>HEX', 'text', 'Convert an RGB colour to a HEX code.'],
  [
    'vtt-to-srt',
    'VTT to SRT',
    'VTT>SRT',
    'text',
    'Convert WebVTT subtitles to SRT.',
    { accepts: ['subtitle'] },
  ],
  [
    'srt-to-vtt',
    'SRT to VTT',
    'SRT>VTT',
    'text',
    'Convert SRT subtitles to WebVTT.',
    { accepts: ['subtitle'] },
  ],
  [
    'youtube-thumbnail-downloader',
    'YouTube thumbnail viewer',
    'square-play',
    'custom',
    'Open every thumbnail size of a YouTube video.',
    { keywords: 'download', limit: 'Thumbnails belong to their creators. Ask before you reuse one.' },
  ],
  [
    'what-is-my-ip',
    'What is my IP',
    'map-pin',
    'custom',
    'See the public IP address you are using now.',
    server(),
  ],
  [
    'ip-address-lookup',
    'IP address lookup',
    'network',
    'custom',
    'See which network owns an IP address, from the public registries.',
    server({
      keywords: 'whois rdap owner',
      limit: 'It shows the owner and country of the network. It does not locate a person.',
    }),
  ],
]);

export const tools: Tool[] = [
  ...pdfTools,
  ...imageTools,
  ...textTools,
  ...webTools,
  ...devTools,
  ...unitTools,
  ...calcTools,
  ...binaryTools,
  ...everydayTools,
];

const bySlug = new Map(tools.map((t) => [t.slug, t]));
export const getTool = (slug: string) => bySlug.get(slug);
export const getCategory = (id: string) => categories.find((c) => c.id === id);
export const toolsIn = (id: CategoryId) => tools.filter((t) => t.category === id);

export const popular = [
  'merge-pdf',
  'compress-pdf',
  'pdf-to-word',
  'edit-pdf',
  'image-resizer',
  'qr-code-generator',
  'word-counter',
  'json-formatter',
];

/** Tools a visitor most likely wants next. Same category first, sharing words in the name. */
export function related(tool: Tool, count = 6): Tool[] {
  const words = new Set(tool.slug.split('-').filter((w) => w !== 'to'));
  const score = (t: Tool) =>
    (t.category === tool.category ? 2 : 0) +
    t.slug.split('-').filter((w) => words.has(w)).length * 1.5 +
    (t.runner === tool.runner ? 0.5 : 0);
  return tools
    .filter((t) => t !== tool)
    .map((t) => [score(t), t] as const)
    .sort((a, b) => b[0] - a[0])
    .slice(0, count)
    .map(([, t]) => t);
}

/** Tools that take several files at once. A test checks this against the engines. */
export const takesMany = new Set([
  'merge-pdf',
  'compress-pdf',
  'jpg-to-pdf',
  'heic-to-pdf',
  'add-page-numbers',
  'add-watermark',
  'protect-pdf',
  'word-to-pdf',
  'powerpoint-to-pdf',
  'excel-to-pdf',
  ...tools.filter((t) => t.category === 'image' && t.runner === 'files').map((t) => t.slug),
]);
const then: Partial<Record<NonNullable<Tool['accepts']>[number], string[]>> = {
  pdf: ['compress-pdf', 'merge-pdf', 'add-page-numbers', 'protect-pdf', 'sign-pdf', 'pdf-to-word'],
  image: ['image-compressor', 'image-resizer', 'image-cropper', 'jpg-to-pdf', 'image-converter'],
};
/** What to offer after `slug` has made `count` files of one kind. */
export function nextTools(kind: keyof typeof then | null, count: number, slug: string): Tool[] {
  // A file with a password can't be opened by the other tools.
  if (!kind || slug === 'protect-pdf') return [];
  const back = slug.split('-to-').reverse().join('-to-');
  return (then[kind] ?? [])
    .filter((s) => s !== slug && s !== back && (count === 1 || takesMany.has(s)))
    .slice(0, 4)
    .map((s) => getTool(s)!);
}

/** Small ranked search over names, keywords and descriptions. */
export function search(query: string, limit = 12): Tool[] {
  const all = query.toLowerCase().split(/\s+/).filter(Boolean),
    useful = all.filter((w) => !['to', 'a', 'an', 'the', 'into', 'my', 'of', 'in', 'how'].includes(w));
  const terms = useful.length ? useful : all;
  if (!terms.length) return [];
  const scored: [number, Tool][] = [];
  for (const t of tools) {
    const name = t.name.toLowerCase();
    const extra = `${t.slug} ${t.keywords ?? ''} ${t.category}`.toLowerCase();
    let total = 0;
    for (const term of terms) {
      const s = name.startsWith(term)
        ? 10
        : name.includes(` ${term}`)
          ? 8
          : name.includes(term) && term.length > 1
            ? 5
            : extra.split(/[\s-]+/).includes(term)
              ? 4
              : extra.includes(term) && term.length > 2
                ? 2
                : t.description.toLowerCase().includes(term) && term.length > 2
                  ? 1
                  : 0;
      if (!s) {
        total = 0;
        break;
      }
      total += s;
    }
    if (total) scored.push([total - name.length / 100, t]);
  }
  return scored
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map(([, t]) => t);
}
