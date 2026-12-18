export const RegexesOfInterest: {
  regex: RegExp; // if declared with /u flag, they won't be run on non-unicode tests ; if declared with /v flag, they will only be run on unicode sets tests
  invalidInUnicodeMode?: boolean; // invalid with the /u flag
  invalidInUnicodeSetsMode?: boolean; // invalid with the /v flag (but valid with /u)
  unmatchable?: boolean; // no string can match
  skipAstComparison?: boolean; // tokens differ from the ones derived from regexpp: known defect of the tokenizer
  unsupportedByStringMatching?: boolean; // unsupported by `fc.stringMatching`
}[] = [
  // Characters
  { regex: /./ },
  { regex: /a/ },
  { regex: /🐱/, invalidInUnicodeMode: true }, // handled separately

  // Quantifiers
  { regex: /.*/ },
  { regex: /.+/ },
  { regex: /.{1}/ },
  { regex: /.{1,4}/ },
  { regex: /.{1,}/ },
  { regex: /.?/ },
  { regex: /.*?/ },
  { regex: /.+?/ },
  { regex: /.??/ },
  { regex: /.{1}?/ },
  { regex: /.{1,4}?/ },
  { regex: /.{1,}?/ },
  { regex: /a{0}/ },
  { regex: /a{0,0}/ },
  { regex: /a{0,3}/ },
  { regex: /(?:ab)+/ },
  { regex: /(ab|cd){2,3}?/ },
  { regex: /^()a$/ }, // empty capturing group
  { regex: /^a(?:)b$/ }, // empty non-capturing group
  { regex: new RegExp('\\x1+'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\u123+'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\x{2}'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\u{2}') }, // matches 'uu' without /u, U+0002 with /u

  // Escapes
  { regex: /\x25/ },
  { regex: new RegExp('\\x'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\xZ'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\x1'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\x1Z'), invalidInUnicodeMode: true },
  { regex: /\u0025/ },
  { regex: new RegExp('\\u'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\uZ'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\u123'), invalidInUnicodeMode: true },
  { regex: new RegExp('\\u123Z'), invalidInUnicodeMode: true },
  { regex: /\uD83D\uDC31/ },
  { regex: /\uD83D\uDC31+/ },
  { regex: /\uD83D\uDC31{2}/ },
  { regex: /\uD800\uDC00{2}/u },
  { regex: /\uDBFF\uDFFF{2}/u },
  // @ts-expect-error Missing unicode mode on Regex
  { regex: /\u{1f431}/ },
  // @ts-expect-error Missing unicode mode on Regex
  { regex: /\u{1f43}/ },
  { regex: /\n/ },
  { regex: /\t/ },
  { regex: /\r/ },
  { regex: /\f/ },
  { regex: /\v/ },
  { regex: /\\/ },
  // @ts-expect-error Missing unicode mode on Regex
  { regex: /\u{1[81]}/, invalidInUnicodeMode: true },
  { regex: /\u{100000}/u },
  { regex: /\u{10ffff}/u },
  { regex: /\u{00000000000061}/u },

  // Control escapes
  { regex: /^\cj$/ },
  { regex: /^\cJ$/ },
  { regex: /^[\cj]$/ },
  { regex: /^[\cJ]$/ },
  { regex: /^\cj+$/ },
  { regex: /^[\cA-\cZ]+$/ },
  { regex: /^[^\cJ]+$/ },
  { regex: /^\\cJ$/ },
  ...['0', '9', '_'].map((suffix) => ({
    regex: new RegExp(`^[\\c${suffix}]$`),
    invalidInUnicodeMode: true,
  })),

  // Octal
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /\125/, invalidInUnicodeMode: true }, // matches 'U'
  // @ts-expect-error Referencing non-existing group in Regex
  // oxlint-disable-next-line no-control-regex
  { regex: /\1/, invalidInUnicodeMode: true },
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /\1000/, invalidInUnicodeMode: true }, // in non-unicode: \100 then 0 ; matches '@0'
  // @ts-expect-error Referencing non-existing group in Regex
  // oxlint-disable-next-line no-control-regex
  { regex: /(a)\2/, invalidInUnicodeMode: true }, // in non-unicode: \2 is considered as an octal
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /\17/, invalidInUnicodeMode: true }, // matches U+000F
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /\377/, invalidInUnicodeMode: true }, // matches U+00FF
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /\400/, invalidInUnicodeMode: true }, // \40 then 0 ; matches ' 0'
  // @ts-expect-error Octal escape in Regex
  { regex: /\012/, invalidInUnicodeMode: true }, // matches '\n'
  // @ts-expect-error Octal escape in Regex
  // oxlint-disable-next-line no-control-regex
  { regex: /\08/, invalidInUnicodeMode: true }, // \0 then 8
  // @ts-expect-error Referencing non-existing group in Regex
  // oxlint-disable-next-line no-control-regex
  { regex: /\18/, invalidInUnicodeMode: true }, // \1 then 8
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /\8/, invalidInUnicodeMode: true }, // matches '8'
  // @ts-expect-error Numeric escape in class of Regex
  // oxlint-disable-next-line no-control-regex
  { regex: /^[\18]$/, invalidInUnicodeMode: true }, // \1 or 8
  // @ts-expect-error Numeric escape in class of Regex
  { regex: /^[\8]$/, invalidInUnicodeMode: true }, // matches '8'

  // Classes
  { regex: /\w/ },
  { regex: /\W/ },
  { regex: /\D/ },
  { regex: /\S/ },
  // oxlint-disable-next-line no-empty-character-class
  { regex: /[]/, unmatchable: true },
  { regex: /[^]/ },
  { regex: /[\s\S]/ },
  { regex: /[abc]/ },
  { regex: /[[a]]/, invalidInUnicodeMode: true }, // [[a] followed by ], nested class only with the /v flag
  { regex: /[{]/, invalidInUnicodeSetsMode: true },
  { regex: /[(]/, invalidInUnicodeSetsMode: true },
  { regex: /[.*]/ },
  { regex: /[.*[\\\](){}?]/, invalidInUnicodeSetsMode: true },
  // @ts-expect-error Missing unicode mode on Regex
  { regex: /[\u{1f431}]/ },
  { regex: /[\wz]/ },
  { regex: /[^abc]/ },
  { regex: /[^a-z]/ },
  { regex: /[^\0-\x7F]/ }, // no printable ASCII character can match
  { regex: /[^\D\W]/ }, // only digits can match
  { regex: /[^\0-\uD7FF\uE000-\uFFFF]/ }, // only lone surrogates without /u, also astral characters with /u
  { regex: /[abc^def]/ },
  { regex: /[a-z^A-Z]/ },
  // oxlint-disable-next-line no-useless-escape -- escaping [ is required with the /v flag
  { regex: /[\\q\-\-\[]/ }, // escaped look-alikes of the unicode sets syntax
  { regex: new RegExp('[\\xZ]'), invalidInUnicodeMode: true },
  { regex: new RegExp('[\\uZ]'), invalidInUnicodeMode: true },

  // Backspace in classes: \b means U+0008
  { regex: /^[\b]$/ },
  { regex: /^[a\b]+$/ },
  { regex: /^[^\b]+$/ },
  { regex: /^[\b-\r]+$/ },

  // Ranges
  { regex: /[a-z]/ },
  { regex: /[A-Za-z0-9-]/, invalidInUnicodeSetsMode: true },
  { regex: /[A-Za-z0-9-/]/, invalidInUnicodeSetsMode: true },
  { regex: /[ac-ez]/ },
  { regex: /[A-Z][a-z]*/ },
  { regex: /[a\-z]/ },
  { regex: /[.-f]/ },
  { regex: /[\w-z]/, invalidInUnicodeMode: true }, // matches any character from A–Z, a–z, 0–9, _ or -
  { regex: /[^a-\d]/, invalidInUnicodeMode: true }, // matches anything but a, - and digits
  { regex: /^[\d-a-z]$/, invalidInUnicodeMode: true }, // matches a digit, -, a or z
  { regex: /^[\w-z-a]$/, invalidInUnicodeMode: true }, // matches any character from A–Z, a–z, 0–9, _ or -
  { regex: /^[\d-a-c]$/, invalidInUnicodeMode: true }, // matches a digit, -, a or c
  { regex: /^[\d--b]$/, invalidInUnicodeMode: true }, // matches a digit, - or b
  { regex: /^[!--b]$/ }, // matches any character from ! to - or b, but ! minus b with the /v flag
  { regex: /[-az]/, invalidInUnicodeSetsMode: true },
  { regex: /[\x41-\x5a]/ },
  { regex: /[\u{1f431}-\u{1f434}]/u },
  { regex: /[\u{100000}-\u{10ffff}]/u },
  { regex: /[\uD83D\uDC31-\uD83D\uDC34]/u },

  // Groups
  { regex: /(foo)/ }, // capturing group
  { regex: /(foo) (bar) (baz)/ }, // multiple capturing groups
  { regex: /(?<named>x)/ }, // named capturing group
  { regex: /(foo) (?<named>x) (bar)/ }, // named capturing group with anonymous capturing groups
  { regex: /(?:x)/ }, // non-capturing group
  { regex: /(foo) (?:x) (bar)/ }, // non-capturing group with anonymous capturing groups
  { regex: /(\))/ },
  { regex: /([)])/, invalidInUnicodeSetsMode: true },
  { regex: /([)\]])/, invalidInUnicodeSetsMode: true },
  { regex: /(function\s+)(?<name>[$_A-Z][$_A-Za-z0-9]*)/ },
  { regex: /(a(b)c)/ },
  { regex: /(?<la>a(?<lb>b)c)/ },

  // Alternation
  { regex: /a|b/ }, // 'or' with only two operands containing a single token each
  { regex: /a|b|c/ }, // 'or' with strictly more than two operands containing a single token each
  { regex: /abc|def/ }, // 'or' with only two operands containing a multiple tokens each
  { regex: /abc|def|h|jkl/ }, // 'or' with strictly more than two operands
  { regex: /abc|[|]/, invalidInUnicodeSetsMode: true }, // 'or' with operands having pipe in it
  { regex: /abc|\|/ }, // 'or' with operands having escaped pipe in it
  { regex: /a\w+c|d.*|e[f-k]l/ }, // 'or' with complex operands
  { regex: /(abc|def)/ },
  { regex: /a(2|)b/ },
  { regex: /a(|2)b/ },
  { regex: /|/ },
  { regex: /a||b/ },

  // Anchors
  { regex: /^ab$/ },
  { regex: /[^a][b$]/ },
  { regex: /[a^][$b]/ },
  { regex: /(^|a)(b|$)/ },
  { regex: /(a|^)($|b)/ },
  { regex: /a^$b/, unmatchable: true }, // no match possible!
  { regex: /a*^$b*/, unsupportedByStringMatching: true }, // matches '', but not 'aa', seems equivalent to /^$/ ; not supported for now, considered to be a malformed regex
  { regex: /\^ab\$/ },
  { regex: /^$/ },

  // Backreferences
  { regex: /(a)\1/, unsupportedByStringMatching: true },
  { regex: /(?<label>[A-Z][a-z]*) \k<label>/, unsupportedByStringMatching: true },
  { regex: /(?<la>[A-Z][a-z]*) (?<lb>[A-Z][a-z]*) \k<lb> \k<la>/, unsupportedByStringMatching: true },
  { regex: /(a(b))\2\1/, unsupportedByStringMatching: true },
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /\k<a>/, invalidInUnicodeMode: true }, // matches 'k<a>' as there is no named group
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /\k<a>+/, invalidInUnicodeMode: true }, // matches 'k<a' followed by one or more '>'
  // oxlint-disable-next-line no-useless-escape
  { regex: /^[\k<a>]$/, invalidInUnicodeMode: true }, // matches 'k', '<', 'a' or '>'
  // @ts-expect-error Referencing non-existing group in Regex
  { regex: /(?<=a)\k<a>/, invalidInUnicodeMode: true, unsupportedByStringMatching: true }, // a lookbehind is not a named group
  // oxlint-disable-next-line no-useless-backreference
  { regex: /\k<a>(?<a>x)/, unsupportedByStringMatching: true }, // a named group declared after enables \k<a>
  { regex: /(?<a>x)\k<a>/, unsupportedByStringMatching: true },

  // Lookarounds
  { regex: /(?=a)/, unsupportedByStringMatching: true },
  { regex: /(?!a)/, unsupportedByStringMatching: true },
  { regex: /(?<=a)/, unsupportedByStringMatching: true },
  { regex: /(?<!a)/, unsupportedByStringMatching: true },
  { regex: /(?=(a+))/, unsupportedByStringMatching: true },
  { regex: /(?!(a+)b)/, unsupportedByStringMatching: true },
  { regex: /(?<=([ab]+)([bc]+))/, unsupportedByStringMatching: true },

  // Properties
  // @ts-expect-error Missing unicode mode on Regex
  { regex: /\P{Emoji_Presentation}/ },
  // @ts-expect-error Missing unicode mode on Regex
  { regex: /\P{Script_Extensions=Thaana}/ },
  // @ts-expect-error Missing unicode mode on Regex
  { regex: /[a-\p{Letter}]/, invalidInUnicodeMode: true },
  // Unicode property escapes
  { regex: /\p{Letter}/u },
  { regex: /\p{L}/u },
  { regex: /\p{Emoji}/u },
  { regex: /\p{Script=Latin}/u },
  { regex: /\p{sc=Latin}/u },
  { regex: /[\p{Letter}\d]/u },
  { regex: /[\p{Letter}-]/u, invalidInUnicodeSetsMode: true },
  { regex: /\p{General_Category=Letter}/u },
  { regex: /\p{gc=L}/u },
  { regex: /\p{scx=Latn}/u },
  { regex: /\p{Alpha}/u },
  { regex: /[\P{Letter}]/u },
  { regex: /[^\p{Letter}]/u },
  { regex: /[^\P{ASCII}]/u },
  { regex: /^\p{Script=Vithkuqi}+$/u }, // Unicode 14
  { regex: /^[\p{sc=Kawi}\P{scx=Nag_Mundari}]$/u }, // Unicode 15
  // Unicode properties of strings, only valid with the /v flag
  { regex: /\p{Basic_Emoji}/v },
  { regex: /\p{Emoji_Keycap_Sequence}/v },
  { regex: /\p{RGI_Emoji_Flag_Sequence}/v },
  { regex: /\p{RGI_Emoji_Modifier_Sequence}/v },
  { regex: /\p{RGI_Emoji_Tag_Sequence}/v },
  { regex: /\p{RGI_Emoji_ZWJ_Sequence}/v },
  { regex: /\p{RGI_Emoji}/v },

  // Unicode sets: nested classes, difference and intersection
  { regex: /[[a-z][0-9]]/v },
  { regex: /[^[a-z]]/v },
  { regex: /[\w--\d]/v },
  { regex: /[\p{L}&&\p{ASCII}]/v },
  { regex: /[^\w--\d]/v },
  { regex: /[[[a-z]--[a-c]]&&[b-e]]/v },
  { regex: /[[\]\[a]--a]/v }, // escaped brackets within a nested class
  { regex: /[[a-z]--\q{a|b}]/v }, // one-character strings within a set operation

  // Unicode sets: string literals
  { regex: /[\q{abc}]/v },
  { regex: /[a-z\q{xy|z}]/v },
  { regex: /^[\q{a|}]$/v }, // empty string
  { regex: /[\q{a\|b}]/v }, // escaped character within a string
  { regex: /^[\q{\b}]$/v }, // backspace as a one-character string
  { regex: /^[\q{a\b|c}]$/v }, // backspace within a longer string
  { regex: /[^\q{a|b}c]/v }, // one-character strings within a negated class

  // NUL
  { regex: /\0/ },
  // oxlint-disable-next-line no-control-regex
  { regex: new RegExp('\0') }, // not the same as /\0/
  { regex: /[\0]/ },
  // oxlint-disable-next-line no-control-regex
  { regex: new RegExp('[\0]') }, // not the same as /[\0]/
  { regex: /[\0-\0]/ },
  // oxlint-disable-next-line no-control-regex
  { regex: new RegExp('[\0-\0]') }, // not the same as /[\0-\0]/
  { regex: /^\0$/ },
  { regex: /^(a)\0$/ },
];
