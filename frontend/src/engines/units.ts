/** Each unit is a factor to the first (base) unit, or a pair of functions when a factor is not enough. */
export type Unit = [
  id: string,
  name: string,
  factor: number | { to: (n: number) => number; from: (n: number) => number },
];
export interface UnitGroup {
  units: Unit[];
  from: string;
  to: string;
}

const si = (base: string, name: string, prefixes: [string, string, number][]): Unit[] =>
  prefixes.map(([p, n, f]) => [p + base, n ? n + name.toLowerCase() : name, f]);
const kMG: [string, string, number][] = [
  ['', '', 1],
  ['m', 'Milli', 1e-3],
  ['k', 'Kilo', 1e3],
  ['M', 'Mega', 1e6],
  ['G', 'Giga', 1e9],
];
const IN = 0.0254,
  FT = 0.3048,
  LB = 0.45359237,
  GAL = 3.785411784,
  GALUK = 4.54609,
  G0 = 9.80665;

export const unitGroups: Record<string, UnitGroup> = {
  'length-converter': {
    from: 'm',
    to: 'ft',
    units: [
      ['m', 'Metres', 1],
      ['km', 'Kilometres', 1000],
      ['cm', 'Centimetres', 0.01],
      ['mm', 'Millimetres', 1e-3],
      ['µm', 'Micrometres', 1e-6],
      ['nm', 'Nanometres', 1e-9],
      ['in', 'Inches', IN],
      ['ft', 'Feet', FT],
      ['yd', 'Yards', 0.9144],
      ['mi', 'Miles', 1609.344],
      ['nmi', 'Nautical miles', 1852],
      ['ly', 'Light years', 9.4607304725808e15],
    ],
  },
  'area-converter': {
    from: 'm²',
    to: 'ft²',
    units: [
      ['m²', 'Square metres', 1],
      ['km²', 'Square kilometres', 1e6],
      ['cm²', 'Square centimetres', 1e-4],
      ['ha', 'Hectares', 1e4],
      ['ac', 'Acres', 4046.8564224],
      ['ft²', 'Square feet', FT * FT],
      ['in²', 'Square inches', IN * IN],
      ['yd²', 'Square yards', 0.83612736],
      ['mi²', 'Square miles', 2589988.110336],
      ['ropani', 'Ropani (Nepal)', 5476 * FT * FT],
      ['aana', 'Aana (Nepal)', 342.25 * FT * FT],
      ['bigha', 'Bigha (Nepal)', 72900 * FT * FT],
      ['kattha', 'Kattha (Nepal)', 3645 * FT * FT],
      ['dhur', 'Dhur (Nepal)', 182.25 * FT * FT],
    ],
  },
  'weight-converter': {
    from: 'kg',
    to: 'lb',
    units: [
      ['kg', 'Kilograms', 1],
      ['g', 'Grams', 1e-3],
      ['mg', 'Milligrams', 1e-6],
      ['t', 'Tonnes', 1000],
      ['lb', 'Pounds', LB],
      ['oz', 'Ounces', LB / 16],
      ['st', 'Stone', LB * 14],
      ['ton (US)', 'US tons', LB * 2000],
      ['ton (UK)', 'UK tons', LB * 2240],
      ['ct', 'Carats', 2e-4],
      ['tola', 'Tola', 0.0116638038],
    ],
  },
  'volume-converter': {
    from: 'L',
    to: 'gal (US)',
    units: [
      ['L', 'Litres', 1],
      ['mL', 'Millilitres', 1e-3],
      ['m³', 'Cubic metres', 1000],
      ['cm³', 'Cubic centimetres', 1e-3],
      ['gal (US)', 'US gallons', GAL],
      ['qt (US)', 'US quarts', GAL / 4],
      ['pt (US)', 'US pints', GAL / 8],
      ['cup (US)', 'US cups', GAL / 16],
      ['fl oz (US)', 'US fluid ounces', GAL / 128],
      ['tbsp (US)', 'US tablespoons', GAL / 256],
      ['tsp (US)', 'US teaspoons', GAL / 768],
      ['gal (UK)', 'UK gallons', GALUK],
      ['pt (UK)', 'UK pints', GALUK / 8],
      ['ft³', 'Cubic feet', 28.316846592],
      ['in³', 'Cubic inches', 0.016387064],
    ],
  },
  'temperature-converter': {
    from: '°C',
    to: '°F',
    units: [
      ['°C', 'Celsius', 1],
      ['°F', 'Fahrenheit', { to: (f) => ((f - 32) * 5) / 9, from: (c) => (c * 9) / 5 + 32 }],
      ['K', 'Kelvin', { to: (k) => k - 273.15, from: (c) => c + 273.15 }],
      ['°R', 'Rankine', { to: (r) => ((r - 491.67) * 5) / 9, from: (c) => ((c + 273.15) * 9) / 5 }],
    ],
  },
  'quantity-converter': {
    from: 'dozen',
    to: 'each',
    units: [
      ['each', 'Each', 1],
      ['pair', 'Pairs', 2],
      ['half dozen', 'Half dozens', 6],
      ['dozen', 'Dozens', 12],
      ['score', 'Scores', 20],
      ['gross', 'Gross', 144],
      ['ream', 'Reams (paper)', 500],
      ['great gross', 'Great gross', 1728],
    ],
  },
  'time-converter': {
    from: 'h',
    to: 'min',
    units: [
      ['s', 'Seconds', 1],
      ['ms', 'Milliseconds', 1e-3],
      ['µs', 'Microseconds', 1e-6],
      ['min', 'Minutes', 60],
      ['h', 'Hours', 3600],
      ['d', 'Days', 86400],
      ['wk', 'Weeks', 604800],
      ['mo', 'Months (average)', 2629746],
      ['yr', 'Years (average)', 31556952],
      ['decade', 'Decades', 315569520],
    ],
  },
  'digital-converter': {
    from: 'GB',
    to: 'MB',
    units: [
      ['B', 'Bytes', 1],
      ['bit', 'Bits', 1 / 8],
      ['kB', 'Kilobytes', 1e3],
      ['MB', 'Megabytes', 1e6],
      ['GB', 'Gigabytes', 1e9],
      ['TB', 'Terabytes', 1e12],
      ['PB', 'Petabytes', 1e15],
      ['KiB', 'Kibibytes', 1024],
      ['MiB', 'Mebibytes', 1024 ** 2],
      ['GiB', 'Gibibytes', 1024 ** 3],
      ['TiB', 'Tebibytes', 1024 ** 4],
      ['Mbit', 'Megabits', 125000],
      ['Gbit', 'Gigabits', 1.25e8],
    ],
  },
  'parts-per-converter': {
    from: '%',
    to: 'ppm',
    units: [
      ['1', 'Fraction', 1],
      ['%', 'Percent', 0.01],
      ['‰', 'Per mille', 1e-3],
      ['ppm', 'Parts per million', 1e-6],
      ['ppb', 'Parts per billion', 1e-9],
      ['ppt', 'Parts per trillion', 1e-12],
    ],
  },
  'speed-converter': {
    from: 'km/h',
    to: 'mph',
    units: [
      ['m/s', 'Metres per second', 1],
      ['km/h', 'Kilometres per hour', 1 / 3.6],
      ['mph', 'Miles per hour', 0.44704],
      ['kn', 'Knots', 1852 / 3600],
      ['ft/s', 'Feet per second', FT],
      ['Mach', 'Mach (at 15 °C)', 340.294],
    ],
  },
  'pace-converter': {
    from: 'min/km',
    to: 'min/mi',
    units: [
      ['min/km', 'Minutes per kilometre', 1],
      ['min/mi', 'Minutes per mile', 1 / 1.609344],
      ['s/km', 'Seconds per kilometre', 1 / 60],
      ['s/100m', 'Seconds per 100 metres', 1 / 6],
      ['km/h', 'Kilometres per hour', { to: (s) => 60 / s, from: (p) => 60 / p }],
      ['mph', 'Miles per hour', { to: (s) => 60 / (s * 1.609344), from: (p) => 60 / (p * 1.609344) }],
    ],
  },
  'pressure-converter': {
    from: 'bar',
    to: 'psi',
    units: [
      ['Pa', 'Pascals', 1],
      ['hPa', 'Hectopascals', 100],
      ['kPa', 'Kilopascals', 1e3],
      ['MPa', 'Megapascals', 1e6],
      ['bar', 'Bar', 1e5],
      ['psi', 'Pounds per square inch', 6894.757293168],
      ['atm', 'Atmospheres', 101325],
      ['mmHg', 'Millimetres of mercury', 133.322387415],
      ['Torr', 'Torr', 101325 / 760],
    ],
  },
  'current-converter': {
    from: 'A',
    to: 'mA',
    units: [
      ...si('A', 'Amperes', [
        ['', '', 1],
        ['µ', 'Micro', 1e-6],
        ['m', 'Milli', 1e-3],
        ['k', 'Kilo', 1e3],
      ]),
    ],
  },
  'voltage-converter': {
    from: 'V',
    to: 'mV',
    units: [
      ...si('V', 'Volts', [
        ['', '', 1],
        ['µ', 'Micro', 1e-6],
        ['m', 'Milli', 1e-3],
        ['k', 'Kilo', 1e3],
        ['M', 'Mega', 1e6],
      ]),
    ],
  },
  'power-converter': {
    from: 'kW',
    to: 'hp',
    units: [
      ...si('W', 'Watts', kMG),
      ['hp', 'Horsepower', 745.6998715822702],
      ['PS', 'Metric horsepower', 735.49875],
      ['BTU/h', 'BTU per hour', 0.29307107017222],
    ],
  },
  'reactive-power-converter': { from: 'kVAR', to: 'VAR', units: si('VAR', 'Volt-amperes reactive', kMG) },
  'apparent-power-converter': { from: 'kVA', to: 'VA', units: si('VA', 'Volt-amperes', kMG) },
  'energy-converter': {
    from: 'kWh',
    to: 'kJ',
    units: [
      ...si('J', 'Joules', [
        ['', '', 1],
        ['k', 'Kilo', 1e3],
        ['M', 'Mega', 1e6],
      ]),
      ['Wh', 'Watt-hours', 3600],
      ['kWh', 'Kilowatt-hours', 3.6e6],
      ['cal', 'Calories', 4.184],
      ['kcal', 'Kilocalories (food)', 4184],
      ['BTU', 'British thermal units', 1055.05585262],
      ['ft·lb', 'Foot-pounds', 1.3558179483314],
      ['eV', 'Electronvolts', 1.602176634e-19],
    ],
  },
  'reactive-energy-converter': {
    from: 'kVARh',
    to: 'VARh',
    units: si('VARh', 'Volt-ampere reactive hours', kMG),
  },
  'volumetric-flow-rate-converter': {
    from: 'L/min',
    to: 'gal/min',
    units: [
      ['m³/s', 'Cubic metres per second', 1],
      ['m³/h', 'Cubic metres per hour', 1 / 3600],
      ['L/s', 'Litres per second', 1e-3],
      ['L/min', 'Litres per minute', 1e-3 / 60],
      ['L/h', 'Litres per hour', 1e-3 / 3600],
      ['gal/min', 'US gallons per minute', GAL / 1000 / 60],
      ['gal/h', 'US gallons per hour', GAL / 1000 / 3600],
      ['ft³/s', 'Cubic feet per second', 0.028316846592],
      ['ft³/min', 'Cubic feet per minute', 0.028316846592 / 60],
    ],
  },
  'illuminance-converter': {
    from: 'lx',
    to: 'fc',
    units: [
      ['lx', 'Lux', 1],
      ['klx', 'Kilolux', 1e3],
      ['fc', 'Foot-candles', 1 / (FT * FT)],
      ['ph', 'Phot', 1e4],
    ],
  },
  'frequency-converter': {
    from: 'MHz',
    to: 'kHz',
    units: [
      ...si('Hz', 'Hertz', [...kMG, ['T', 'Tera', 1e12]]),
      ['rpm', 'Revolutions per minute', 1 / 60],
      ['rad/s', 'Radians per second', 1 / (2 * Math.PI)],
    ],
  },
  'angle-converter': {
    from: '°',
    to: 'rad',
    units: [
      ['°', 'Degrees', 1],
      ['rad', 'Radians', 180 / Math.PI],
      ['gon', 'Gradians', 0.9],
      ['turn', 'Turns', 360],
      ['′', 'Arcminutes', 1 / 60],
      ['″', 'Arcseconds', 1 / 3600],
    ],
  },
  'torque-converter': {
    from: 'N·m',
    to: 'lb·ft',
    units: [
      ['N·m', 'Newton-metres', 1],
      ['kN·m', 'Kilonewton-metres', 1e3],
      ['lb·ft', 'Pound-feet', 1.3558179483314],
      ['lb·in', 'Pound-inches', 1.3558179483314 / 12],
      ['kgf·m', 'Kilogram-force metres', G0],
      ['kgf·cm', 'Kilogram-force centimetres', G0 / 100],
    ],
  },
  'charge-converter': {
    from: 'mAh',
    to: 'C',
    units: [
      ['C', 'Coulombs', 1],
      ['mC', 'Millicoulombs', 1e-3],
      ['µC', 'Microcoulombs', 1e-6],
      ['Ah', 'Ampere-hours', 3600],
      ['mAh', 'Milliampere-hours', 3.6],
    ],
  },
};

export function convertUnit(value: number, from: Unit, to: Unit): number {
  const base = typeof from[2] === 'number' ? value * from[2] : from[2].to(value);
  return typeof to[2] === 'number' ? base / to[2] : to[2].from(base);
}
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '–';
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-6)
    return n
      .toExponential(6)
      .replace(/\.?0+e/, 'e')
      .replace('e+', 'e');
  return new Intl.NumberFormat('en', { maximumSignificantDigits: 10, maximumFractionDigits: 10 }).format(n);
}
