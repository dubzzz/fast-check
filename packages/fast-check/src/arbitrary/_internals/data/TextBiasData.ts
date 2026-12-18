/**
 * Special text content injected by the biased branch of string-based arbitraries.
 *
 * Every entry is only used when the unit of the string can produce it (tokenization) and when its number of units fits
 * into [minLength, maxGeneratedLength]. Shares are ABSOLUTE probabilities inside the biased branch: when an entry is not
 * usable, its share goes back to the "legacy" biased content (biased units), it is never given to another entry.
 *
 * Tokenization relies on canShrinkWithoutContext of the unit: it tells what a unit can produce only for units known to
 * be exact (built-in units, constantFrom, mapToConstant, internal units of fast-check...). Other units (eg. a map with a
 * lenient unmapper such as `nat(9).map(String, Number)`, accepting ' 1' or '1.0') get {@link textBiasDataForNonExactUnits}.
 *
 * Two weightings are provided:
 * - 'iid': for independent mode selectors, a class owning a share q of the biased branch shows up within the first 100
 *   runs of a top-level string with probability ~ 1 - exp(-34.75 q) (34.75 = expected number of biased draws over runs
 *   0..99: 9 runs at 1/2, 90 runs at 1/3, 1 run at 1/4). So 0.066 ~ 90%, 0.046 ~ 80%, 0.027 ~ 60%.
 * - 'stratified': for selectors spread across the runs of a block of 100 runs, a class owning q gets about 34.75 q draws
 *   per block whatever the seed, shares are expressed in "draws per block" (OnePerBlock).
 */

/** Weighting of the shares of the biased branch */
export type TextBiasWeighting = 'iid' | 'stratified';

/** Share giving one biased draw per block of 100 runs (on average) to a top-level string */
const OnePerBlock = 1 / 34.75;

/** Entries sharing the same share of the biased branch (split equally between them) */
export type TextBiasTier = {
  /** Share of the biased branch for the whole tier */
  share: Readonly<Record<TextBiasWeighting, number>>;
  /** The strings of the tier (expressed as JavaScript strings, split into units at runtime) */
  entries: readonly string[];
};

/** A family of special strings having the same reason to be dangerous */
export type TextBiasFamily = {
  /** Name of the family (documentation and tests) */
  name: string;
  /**
   * How the entries are used:
   * - 'atom': the generated value is exactly the entry
   * - 'token': the entry is spliced at a random place into random content (once, sometimes twice in a row)
   */
  kind: 'atom' | 'token';
  tiers: readonly TextBiasTier[];
};

/**
 * Shapes are built around random units:
 * - 'blank': only whitespaces (1, 2, 3 or as many as possible)
 * - 'padded': random content with leading and/or trailing whitespaces
 * - 'repeatedUnit': the same unit repeated (3 times or more when possible)
 * - 'repeatedChunk': a chunk of 2 or 3 random units repeated at least twice
 * - 'maxLength': random content using the maximal number of units
 */
export type TextBiasShape = 'blank' | 'padded' | 'repeatedUnit' | 'repeatedChunk' | 'maxLength';

/** Data driving the biased branch of string-based arbitraries */
export type TextBiasData = {
  families: readonly TextBiasFamily[];
  shapes: Readonly<Record<TextBiasShape, Readonly<Record<TextBiasWeighting, number>>>>;
  /** Units used by the shapes 'blank' and 'padded' (the first one being the most frequent) */
  whitespaces: readonly string[];
};

function share(iid: number, stratifiedInDrawsPerBlock: number): Record<TextBiasWeighting, number> {
  return { iid, stratified: stratifiedInDrawsPerBlock * OnePerBlock };
}

/** Property names colliding with built-in members (Object.prototype, Function.prototype, Array.prototype...) */
const propertyNames: TextBiasFamily = {
  name: 'property names',
  kind: 'atom',
  tiers: [
    // Prototype pollution, prototype replacement on assignment, own key not seen by `in` checks...
    { share: share(0.075, 1.25), entries: ['__proto__'] },
    // Present on every object (`in` operator, `obj[key] || default`, counters, caches built on {})
    { share: share(0.09, 2.55), entries: ['constructor', 'toString', 'length'] },
    // Thenables (await), JSON.stringify hooks, primitive conversion, own-property checks, read-only function name
    {
      share: share(0.03, 1.5),
      entries: ['prototype', 'valueOf', 'then', 'toJSON', 'hasOwnProperty', 'name'],
    },
    // Remaining own properties of Object.prototype and Function.prototype, plus very common keys
    {
      share: share(0.016, 0.8),
      entries: [
        '__defineGetter__',
        '__defineSetter__',
        '__lookupGetter__',
        '__lookupSetter__',
        'isPrototypeOf',
        'propertyIsEnumerable',
        'toLocaleString',
        'arguments',
        'caller',
        'apply',
        'bind',
        'call',
        'id',
        'key',
        'size',
        'ref',
      ],
    },
    // Own properties of Array.prototype (as of ES2023)
    {
      share: share(0.011, 0.72),
      entries: [
        'at',
        'concat',
        'copyWithin',
        'fill',
        'find',
        'findIndex',
        'findLast',
        'findLastIndex',
        'lastIndexOf',
        'pop',
        'push',
        'reverse',
        'shift',
        'unshift',
        'slice',
        'sort',
        'splice',
        'includes',
        'indexOf',
        'join',
        'keys',
        'entries',
        'values',
        'forEach',
        'filter',
        'flat',
        'flatMap',
        'map',
        'every',
        'some',
        'reduce',
        'reduceRight',
        'toReversed',
        'toSorted',
        'toSpliced',
        'with',
      ],
    },
  ],
};

/** Strings coercing to numbers (Number, parseInt, parseFloat, unary +, isNaN, Array index...) or nearly */
const numericStrings: TextBiasFamily = {
  name: 'numeric strings',
  kind: 'atom',
  tiers: [
    // Falsy once converted, default values, `if (Number(s))`, division by zero...
    { share: share(0.07, 1.25), entries: ['0'] },
    // Signs and units
    { share: share(0.016, 0.8), entries: ['-1', '1', '-0', '+1'] },
    // Accepted by Number but not by a naive /^\d+$/ (or the other way round), or not round-tripping through String
    {
      share: share(0.027, 0.9),
      entries: [
        '00',
        '01',
        '010',
        '0.1',
        '.5',
        '5.',
        '1.0',
        '1e3',
        '1e21',
        '1e-7',
        '1E+2',
        '0x10',
        '0b1',
        '0o7',
        'Infinity',
        '-Infinity',
        ' 1',
        '1 ',
      ],
    },
    // Limits of int32, uint32 and safe integers
    {
      share: share(0.007, 0.28),
      entries: ['2147483647', '2147483648', '4294967295', '4294967296', '-2147483649', '9007199254740993', '1e309'],
    },
    // Not numbers for Number(...) but partially parsed by parseInt / parseFloat or by number literals
    { share: share(0.005, 0.24), entries: ['1_000', '1,000', '0x', '1e', '--1', '1.2.3'] },
  ],
};

/** Strings looking like keywords or like the output of String(...) on special values */
const keywordStrings: TextBiasFamily = {
  name: 'keyword strings',
  kind: 'atom',
  tiers: [
    // String(null), String(undefined), String(true), String(false): '"false"' is truthy, JSON.parse('null')...
    { share: share(0.075, 1.6), entries: ['null', 'undefined', 'true', 'false'] },
    { share: share(0.004, 0.15), entries: ['NaN'] },
    // Other languages / formats (YAML booleans, SQL, Python...) and typeof outputs
    {
      share: share(0.0063, 0.315),
      entries: [
        'None',
        'nil',
        'NULL',
        'Null',
        'TRUE',
        'FALSE',
        'True',
        'False',
        'yes',
        'no',
        'on',
        'off',
        'void',
        'object',
        'function',
        'string',
        'number',
        'boolean',
        'symbol',
        'bigint',
        '[object Object]',
      ],
    },
  ],
};

/** A single delimiter or special character as the whole value */
const delimiterAtoms: TextBiasFamily = {
  name: 'single delimiters',
  kind: 'atom',
  tiers: [
    {
      share: share(0.0128, 0.32),
      entries: [
        ',',
        ';',
        ':',
        '=',
        '&',
        '|',
        '/',
        '\\',
        '.',
        '-',
        '_',
        '#',
        '?',
        '@',
        '+',
        '*',
        '%',
        '$',
        '!',
        '~',
        '^',
        '<',
        '>',
        '"',
        "'",
        '`',
        '(',
        ')',
        '[',
        ']',
        '{',
        '}',
      ],
    },
  ],
};

/** Special patterns of String.prototype.replace / replaceAll (replacement string) */
const replacePatterns: TextBiasFamily = {
  name: 'replace patterns',
  kind: 'token',
  tiers: [
    { share: share(0.025, 0.75), entries: ['$&', '$1', '$$', "$'", '$`'] },
    { share: share(0.006, 0.2), entries: ['$0', '$<x>', '$10', '$'] },
  ],
};

/** Placeholders of template engines and of template literals built from strings */
const templatePlaceholders: TextBiasFamily = {
  name: 'template placeholders',
  kind: 'token',
  tiers: [
    { share: share(0.02, 0.5), entries: ['${'] },
    { share: share(0.009, 0.3), entries: ['${x}', '${}'] },
    { share: share(0.0056, 0.28), entries: ['{{', '}}', '{{x}}', '{0}', '#{', '<%=', '%>'] },
  ],
};

/** Format specifiers (util.format, console.log, printf-like helpers) */
const formatSpecifiers: TextBiasFamily = {
  name: 'format specifiers',
  kind: 'token',
  tiers: [
    { share: share(0.029, 0.8), entries: ['%s', '%d'] },
    {
      share: share(0.0144, 0.48),
      entries: ['%i', '%f', '%o', '%O', '%j', '%c', '%%', '%x', '%n', '%5s', '%-5d', '%.2f'],
    },
  ],
};

/** Path segments: traversal, absolute paths, separators of other systems */
const pathSegments: TextBiasFamily = {
  name: 'path segments',
  kind: 'token',
  tiers: [
    { share: share(0.03, 1), entries: ['../'] },
    { share: share(0.012, 0.5), entries: ['./', '//', '/..', '..\\', '~/', '/', '..', '/./', 'C:\\', '\\\\?\\'] },
  ],
};

/** Percent-encoding and query strings */
const urlEncoding: TextBiasFamily = {
  name: 'url encoding',
  kind: 'token',
  tiers: [
    {
      share: share(0.0126, 0.42),
      entries: ['%20', '%2F', '%00', '%25', '%', '%zz', '%2e%2e%2f', '%E2%82%AC', '%C3%A9', '+', '?', '#', '&', '='],
    },
  ],
};

/** HTML entities and tags */
const htmlFragments: TextBiasFamily = {
  name: 'html fragments',
  kind: 'token',
  tiers: [
    {
      share: share(0.012, 0.45),
      entries: [
        '&amp;',
        '&lt;',
        '&gt;',
        '&quot;',
        '&#39;',
        '&#0;',
        '&',
        '<b>',
        '</',
        '<!--',
        '-->',
        '<script>',
        '<',
        '>',
        '<br/>',
      ],
    },
  ],
};

/** Backslash escapes (JSON, JavaScript, regex, C-like) */
const backslashEscapes: TextBiasFamily = {
  name: 'backslash escapes',
  kind: 'token',
  tiers: [
    { share: share(0.018, 0.15), entries: ['\\'] },
    {
      share: share(0.0144, 0.48),
      entries: ['\\\\', '\\n', '\\u0000', '\\x00', '\\"', "\\'", '\\0', '\\t', '\\u{1F600}', '\\r\\n', '\\/', '\\u'],
    },
  ],
};

/** Regular expression metacharacters (new RegExp(input), naive escaping) */
const regexMetacharacters: TextBiasFamily = {
  name: 'regex metacharacters',
  kind: 'token',
  tiers: [
    {
      share: share(0.0112, 0.32),
      entries: ['.*', '.+', '[^', '(?:', '\\d', '\\b', '^', '$', '|', '+?', '{1,2}', '(', ')', '[', ']', '(a+)+'],
    },
  ],
};

/** Quotes, alone or doubled (escaping of CSV, SQL, shell, HTML attributes...) */
const quotes: TextBiasFamily = {
  name: 'quotes',
  kind: 'token',
  tiers: [{ share: share(0.0049, 0.14), entries: ["'", '"', '`', "''", '""', '\'"', "\\'"] }],
};

/** Delimiters of common formats: doubled, dangling, key/value separators */
const delimiterTokens: TextBiasFamily = {
  name: 'delimiters',
  kind: 'token',
  tiers: [
    {
      share: share(0.0126, 0.42),
      entries: [',,', '&&', '::', '--', ';;', '==', '||', 'a=b', '=&', ', ', '; ', '?&', 'a,b', 'k:v'],
    },
  ],
};

/** Property names inside paths (lodash-like get/set, dotted keys) */
const propertyNameTokens: TextBiasFamily = {
  name: 'property names in paths',
  kind: 'token',
  tiers: [
    {
      share: share(0.006, 0.24),
      entries: ['__proto__.', '.__proto__', '[__proto__]', 'constructor.prototype', '__proto__', '.constructor'],
    },
  ],
};

/** Numbers inside text (natural sort, parseInt on prefixes, ids...) */
const numberTokens: TextBiasFamily = {
  name: 'numbers in text',
  kind: 'token',
  tiers: [{ share: share(0.0063, 0.18), entries: ['0', '-1', '10', '9', '1e3', '.5', 'NaN', '00', '-0'] }],
};

/** Families and shapes for units known to be exact (an entry is only used when the unit can produce it) */
export const textBiasData: TextBiasData = {
  families: [
    propertyNames,
    numericStrings,
    keywordStrings,
    delimiterAtoms,
    replacePatterns,
    templatePlaceholders,
    formatSpecifiers,
    pathSegments,
    urlEncoding,
    htmlFragments,
    backslashEscapes,
    regexMetacharacters,
    quotes,
    delimiterTokens,
    propertyNameTokens,
    numberTokens,
  ],
  shapes: {
    blank: share(0.09, 2),
    padded: share(0.11, 2),
    repeatedUnit: share(0.047, 1.25),
    repeatedChunk: share(0.015, 0.4),
    maxLength: share(0.008, 0.25),
  },
  whitespaces: [' '],
};

/**
 * Data for units not known to be exact: their canShrinkWithoutContext may accept text they never produce.
 * They only get the names already injected by the slices of fast-check 4.x and 5.0 (at most the same exposure) and the
 * shapes made of units generated by the unit itself: no whitespace, no numeric or keyword strings, no other token.
 */
export const textBiasDataForNonExactUnits: TextBiasData = {
  families: [
    {
      name: 'legacy property names',
      kind: 'atom',
      tiers: [
        { share: share(0.05, 1), entries: ['__proto__'] },
        { share: share(0.045, 1.2), entries: ['constructor', 'toString', 'length'] },
        { share: share(0.025, 0.8), entries: ['prototype', 'valueOf', 'hasOwnProperty', 'name'] },
        {
          share: share(0.03, 0.8),
          entries: [
            '__defineGetter__',
            '__defineSetter__',
            '__lookupGetter__',
            '__lookupSetter__',
            'isPrototypeOf',
            'propertyIsEnumerable',
            'toLocaleString',
            'apply',
            'arguments',
            'bind',
            'call',
            'caller',
            'key',
            'ref',
          ],
        },
      ],
    },
    {
      name: 'legacy property names in text',
      kind: 'token',
      tiers: [
        {
          share: share(0.05, 1),
          entries: [
            '__proto__',
            'constructor',
            'toString',
            'length',
            'prototype',
            'valueOf',
            'hasOwnProperty',
            'name',
            '__defineGetter__',
            '__defineSetter__',
            '__lookupGetter__',
            '__lookupSetter__',
            'isPrototypeOf',
            'propertyIsEnumerable',
            'toLocaleString',
            'apply',
            'arguments',
            'bind',
            'call',
            'caller',
            'key',
            'ref',
          ],
        },
      ],
    },
  ],
  shapes: {
    blank: share(0, 0),
    padded: share(0, 0),
    repeatedUnit: share(0.047, 1.25),
    repeatedChunk: share(0.015, 0.4),
    maxLength: share(0.008, 0.25),
  },
  whitespaces: [],
};
