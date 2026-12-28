import { UserError, type Option, type Values } from './options.ts';
export interface CalcEngine {
  options: Option[];
  run: (v: Values) => [label: string, value: string][];
  formula: string;
}

const n = (v: Values, k: string, label = 'every field') => {
  const x = Number(v[k]);
  if (v[k] === '' || !Number.isFinite(x)) throw new UserError(`Enter a number for ${label}.`);
  return x;
};
export const money = (x: number) =>
  x.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (x: number) => (Number.isFinite(x) ? x.toLocaleString('en', { maximumFractionDigits: 6 }) : '–');
const numF = (id: string, label: string, def: number, unit?: string, more: object = {}): Option =>
  ({ id, label, type: 'number', default: def, unit, step: 0.01, ...more }) as Option;

export function age(from: string, to: string) {
  const a = new Date(`${from}T00:00:00Z`),
    b = new Date(`${to}T00:00:00Z`);
  if (isNaN(+a) || isNaN(+b)) throw new UserError('Pick both dates.');
  if (b < a) throw new UserError('The birth date is after the other date.');
  let y = b.getUTCFullYear() - a.getUTCFullYear(),
    m = b.getUTCMonth() - a.getUTCMonth(),
    d = b.getUTCDate() - a.getUTCDate();
  if (d < 0) {
    m--;
    d += new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 0)).getUTCDate();
    if (d < 0) d = 0;
  }
  if (m < 0) {
    y--;
    m += 12;
  }
  return { y, m, d, days: Math.round((+b - +a) / 864e5) };
}
export function loan(p: number, rate: number, months: number) {
  const r = rate / 1200;
  const pay = r ? (p * r) / (1 - (1 + r) ** -months) : p / months;
  return { pay, total: pay * months, interest: pay * months - p };
}
const tax = (word: string, rate: number): CalcEngine => ({
  options: [
    numF('price', 'Amount', 1000),
    numF('rate', `${word} rate`, rate, '%'),
    {
      id: 'mode',
      label: 'What to do',
      type: 'select',
      default: 'add',
      choices: [
        ['add', `Add ${word} to the amount`],
        ['remove', `Take ${word} out of the amount`],
      ],
    },
  ],
  formula: `Adding: amount × rate ÷ 100. Taking out: amount − amount ÷ (1 + rate ÷ 100).`,
  run: (v) => {
    const p = n(v, 'price', 'the amount'),
      r = n(v, 'rate', 'the rate') / 100;
    const net = v.mode === 'add' ? p : p / (1 + r);
    return [
      [
        v.mode === 'add' ? 'Total to pay' : `Price without ${word}`,
        money(v.mode === 'add' ? p * (1 + r) : net),
      ],
      [word, money(net * r)],
      [v.mode === 'add' ? 'Price before' : 'Total paid', money(p)],
    ];
  },
});
const wallet = (rate: number, choices: [string, string][] | null, hint: string): CalcEngine => ({
  options: [
    numF('amount', 'Amount', 1000, 'Tk'),
    ...(choices
      ? [{ id: 'plan', label: 'Cash out from', type: 'select', default: choices[0][0], choices } as Option]
      : []),
    {
      id: 'rate',
      label: 'Charge per 1,000',
      type: 'number',
      default: rate,
      unit: 'Tk',
      step: 0.01,
      hint,
      ...(choices ? { showIf: (v: Values) => v.plan === 'custom' } : {}),
    },
  ],
  formula:
    'Charge = amount × charge per 1,000 ÷ 1,000. To receive the full amount in cash, your balance must cover the amount plus the charge.',
  run: (v) => {
    const a = n(v, 'amount', 'the amount');
    const r = choices && v.plan !== 'custom' ? Number(v.plan) : n(v, 'rate', 'the charge');
    return [
      ['Charge', `Tk ${money((a * r) / 1000)}`],
      ['Balance you need', `Tk ${money(a + (a * r) / 1000)}`],
      ['Cash if you spend exactly this', `Tk ${money(a / (1 + r / 1000))}`],
    ];
  },
});

export const calcEngines: Record<string, CalcEngine> = {
  'age-calculator': {
    options: [
      { id: 'born', label: 'Date of birth', type: 'date', default: '2000-01-15' },
      { id: 'on', label: 'Age on', type: 'date', default: 'today' },
    ],
    formula: 'Whole years first, then whole months, then the days left over.',
    run: (v) => {
      const a = age(String(v.born), String(v.on));
      const next = new Date(`${v.on}T00:00:00Z`);
      const b = new Date(`${v.born}T00:00:00Z`);
      let bd = Date.UTC(next.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
      if (bd < +next) bd = Date.UTC(next.getUTCFullYear() + 1, b.getUTCMonth(), b.getUTCDate());
      const left = Math.round((bd - +next) / 864e5);
      return [
        ['Age', `${a.y} years, ${a.m} months, ${a.d} days`],
        ['Total days', num(a.days)],
        ['Total weeks', num(Math.floor(a.days / 7))],
        ['Next birthday', left ? `in ${left} days` : 'today'],
      ];
    },
  },
  'percentage-calculator': {
    options: [
      {
        id: 'mode',
        label: 'Question',
        type: 'select',
        default: 'of',
        choices: [
          ['of', 'What is A% of B?'],
          ['is', 'A is what percent of B?'],
          ['change', 'What is the change from A to B?'],
        ],
      },
      numF('a', 'A', 15),
      numF('b', 'B', 240),
    ],
    formula: 'A% of B = A ÷ 100 × B. Share = A ÷ B × 100. Change = (B − A) ÷ A × 100.',
    run: (v) => {
      const a = n(v, 'a', 'A'),
        b = n(v, 'b', 'B');
      if (v.mode === 'of')
        return [
          ['Answer', num((a / 100) * b)],
          ['In words', `${num(a)}% of ${num(b)}`],
        ];
      if (v.mode === 'is') {
        if (!b) throw new UserError('B cannot be zero.');
        return [
          ['Answer', `${num((a / b) * 100)}%`],
          ['In words', `${num(a)} out of ${num(b)}`],
        ];
      }
      if (!a) throw new UserError('A cannot be zero.');
      return [
        ['Answer', `${num(Math.abs(((b - a) / a) * 100))}% ${b >= a ? 'increase' : 'decrease'}`],
        ['Difference', num(b - a)],
      ];
    },
  },
  'average-calculator': {
    options: [
      {
        id: 'list',
        label: 'Numbers',
        type: 'textarea',
        default: '4, 8, 15, 16, 23, 42',
        hint: 'Separate them with commas, spaces or new lines',
      },
    ],
    formula:
      'Mean = sum ÷ count. Median = the middle value. Standard deviation here is for a sample (n − 1).',
    run: (v) => {
      const x = String(v.list)
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map(Number);
      if (!x.length || x.some((y) => !Number.isFinite(y)))
        throw new UserError('Use numbers only, separated by commas or spaces.');
      const s = [...x].sort((a, b) => a - b),
        sum = x.reduce((a, b) => a + b, 0),
        mean = sum / x.length,
        mid = x.length >> 1;
      const counts = new Map<number, number>();
      for (const y of x) counts.set(y, (counts.get(y) ?? 0) + 1);
      const max = Math.max(...counts.values());
      return [
        ['Mean (average)', num(mean)],
        ['Median', num(x.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2)],
        [
          'Mode',
          max > 1
            ? [...counts]
                .filter(([, c]) => c === max)
                .map(([k]) => num(k))
                .join(', ')
            : 'none',
        ],
        ['Sum', num(sum)],
        ['Count', num(x.length)],
        ['Range', num(s[s.length - 1] - s[0])],
        [
          'Standard deviation',
          x.length > 1 ? num(Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (x.length - 1))) : '–',
        ],
      ];
    },
  },
  'loan-calculator': {
    options: [
      numF('p', 'Loan amount', 500000),
      numF('r', 'Interest per year', 11, '%'),
      numF('y', 'Length', 5, 'years'),
    ],
    formula: 'Payment = P × r ÷ (1 − (1 + r)^−n), where r is the monthly rate and n the number of months.',
    run: (v) => {
      const p = n(v, 'p', 'the loan amount'),
        m = Math.round(n(v, 'y', 'the length') * 12);
      if (p <= 0 || m < 1) throw new UserError('The amount and the length must be more than zero.');
      const l = loan(p, n(v, 'r', 'the interest'), m);
      return [
        ['Monthly payment', money(l.pay)],
        ['Total interest', money(l.interest)],
        ['Total to repay', money(l.total)],
        ['Payments', String(m)],
      ];
    },
  },
  'discount-calculator': {
    options: [
      numF('p', 'Price', 80),
      numF('d', 'Discount', 25, '%'),
      numF('x', 'Extra discount', 0, '%', { hint: 'Taken off after the first one' }),
    ],
    formula: 'Sale price = price × (1 − discount ÷ 100), repeated for the extra discount.',
    run: (v) => {
      const p = n(v, 'p', 'the price'),
        f = p * (1 - n(v, 'd', 'the discount') / 100) * (1 - (Number(v.x) || 0) / 100);
      return [
        ['Sale price', money(f)],
        ['You save', money(p - f)],
        ['Total discount', p ? `${num((1 - f / p) * 100)}%` : '–'],
      ];
    },
  },
  'margin-calculator': {
    options: [numF('c', 'Cost', 60), numF('p', 'Selling price', 100)],
    formula: 'Margin = profit ÷ price × 100. Markup = profit ÷ cost × 100.',
    run: (v) => {
      const c = n(v, 'c', 'the cost'),
        p = n(v, 'p', 'the price');
      return [
        ['Margin', p ? `${num(((p - c) / p) * 100)}%` : '–'],
        ['Markup', c ? `${num(((p - c) / c) * 100)}%` : '–'],
        ['Profit', money(p - c)],
      ];
    },
  },
  'sales-tax-calculator': tax('Tax', 8.25),
  'gst-calculator': tax('GST', 18),
  'confidence-interval-calculator': {
    options: [
      numF('m', 'Sample mean', 50),
      numF('s', 'Standard deviation', 10),
      numF('n', 'Sample size', 100, undefined, { step: 1, min: 2 }),
      {
        id: 'z',
        label: 'Confidence',
        type: 'select',
        default: '1.959964',
        choices: [
          ['1.644854', '90%'],
          ['1.959964', '95%'],
          ['2.575829', '99%'],
        ],
      },
    ],
    formula: 'Mean ± z × s ÷ √n. This uses the normal distribution, which suits samples of about 30 or more.',
    run: (v) => {
      const m = n(v, 'm', 'the mean'),
        s = n(v, 's', 'the deviation'),
        k = n(v, 'n', 'the size');
      if (k < 2) throw new UserError('The sample size must be at least 2.');
      const e = (Number(v.z) * s) / Math.sqrt(k);
      return [
        ['Interval', `${num(+(m - e).toFixed(4))} to ${num(+(m + e).toFixed(4))}`],
        ['Margin of error', `± ${num(+e.toFixed(4))}`],
        ['Standard error', num(+(s / Math.sqrt(k)).toFixed(4))],
      ];
    },
  },
  'probability-calculator': {
    options: [
      numF('a', 'Chance of A', 50, '%', { min: 0, max: 100 }),
      numF('b', 'Chance of B', 20, '%', { min: 0, max: 100 }),
    ],
    formula: 'Both = A × B. Either = A + B − A × B. This assumes that A and B do not affect each other.',
    run: (v) => {
      const a = n(v, 'a', 'A') / 100,
        b = n(v, 'b', 'B') / 100;
      if (a < 0 || a > 1 || b < 0 || b > 1) throw new UserError('Chances must be between 0% and 100%.');
      const p = (x: number) => `${num(+(x * 100).toFixed(4))}%`;
      return [
        ['Both happen', p(a * b)],
        ['At least one happens', p(a + b - a * b)],
        ['Exactly one happens', p(a + b - 2 * a * b)],
        ['Neither happens', p((1 - a) * (1 - b))],
      ];
    },
  },
  'cpm-calculator': {
    options: [
      {
        id: 'mode',
        label: 'Find',
        type: 'select',
        default: 'cpm',
        choices: [
          ['cpm', 'CPM'],
          ['cost', 'Total cost'],
          ['views', 'Impressions'],
        ],
      },
      numF('cost', 'Total cost', 250, undefined, { showIf: (v: Values) => v.mode !== 'cost' }),
      numF('views', 'Impressions', 100000, undefined, { step: 1, showIf: (v: Values) => v.mode !== 'views' }),
      numF('cpm', 'CPM', 2.5, undefined, { showIf: (v: Values) => v.mode !== 'cpm' }),
    ],
    formula: 'CPM = cost ÷ impressions × 1,000.',
    run: (v) => {
      const zero = (x: number, l: string) => {
        if (!x) throw new UserError(`${l} cannot be zero.`);
        return x;
      };
      if (v.mode === 'cost')
        return [['Total cost', money((n(v, 'cpm', 'the CPM') * n(v, 'views', 'impressions')) / 1000)]];
      if (v.mode === 'views')
        return [
          [
            'Impressions',
            num(Math.round((n(v, 'cost', 'the cost') / zero(n(v, 'cpm', 'the CPM'), 'CPM')) * 1000)),
          ],
        ];
      return [
        ['CPM', money((n(v, 'cost', 'the cost') / zero(n(v, 'views', 'impressions'), 'Impressions')) * 1000)],
      ];
    },
  },
  'paypal-fee-calculator': {
    options: [
      numF('a', 'Payment', 100, 'USD'),
      numF('r', 'Fee rate', 3.49, '%', { hint: 'US PayPal Checkout rate, November 2026' }),
      numF('f', 'Fixed fee', 0.49, 'USD'),
      { id: 'intl', label: 'Buyer is in another country (+1.5%)', type: 'checkbox', default: false },
    ],
    formula:
      'Fee = payment × rate + fixed fee. To receive the full amount: (payment + fixed fee) ÷ (1 − rate).',
    run: (v) => {
      const a = n(v, 'a', 'the payment'),
        r = (n(v, 'r', 'the rate') + (v.intl ? 1.5 : 0)) / 100,
        f = n(v, 'f', 'the fixed fee');
      const fee = a * r + f;
      return [
        ['Fee', `$${money(fee)}`],
        ['You receive', `$${money(a - fee)}`],
        ['Ask for this to receive the full amount', `$${money((a + f) / (1 - r))}`],
      ];
    },
  },
  'bkash-charge-calculator': wallet(
    18.5,
    [
      ['18.5', 'Any agent (Tk 18.50 per 1,000)'],
      ['13.95', 'Priyo agent (Tk 13.95 per 1,000)'],
      ['custom', 'Another rate'],
    ],
    'From your bKash app',
  ),
  'nagad-charge-calculator': wallet(12.5, null, 'Change this to the rate in your Nagad app'),
  'rocket-charge-calculator': wallet(16.7, null, 'Change this to the rate in your Rocket app'),
};
