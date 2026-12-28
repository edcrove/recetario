/** Named entities for U+00A0 to U+00FF, in code point order. */
const LATIN1 =
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(
    ' ',
  )

const NAMED = new Map<string, number>([
  ...LATIN1.map((name, i): [string, number] => [name, 0xa0 + i]),
  ['amp', 0x26],
  ['lt', 0x3c],
  ['gt', 0x3e],
  ['quot', 0x22],
  ['apos', 0x27],
  ['OElig', 0x152],
  ['oelig', 0x153],
  ['ensp', 0x2002],
  ['emsp', 0x2003],
  ['thinsp', 0x2009],
  ['zwnj', 0x200c],
  ['zwj', 0x200d],
  ['ndash', 0x2013],
  ['mdash', 0x2014],
  ['lsquo', 0x2018],
  ['rsquo', 0x2019],
  ['sbquo', 0x201a],
  ['ldquo', 0x201c],
  ['rdquo', 0x201d],
  ['bdquo', 0x201e],
  ['bull', 0x2022],
  ['hellip', 0x2026],
  ['frasl', 0x2044],
  ['euro', 0x20ac],
  ['trade', 0x2122],
  ['frac13', 0x2153],
  ['frac23', 0x2154],
])

// Invisible characters that would split a word: "ma&shy;ní" has to read as "maní"
const INVISIBLE = new Set([0xad, 0x200b, 0x200c, 0x200d, 0xfeff])

/** False for control characters (Postgres rejects NUL) and code points that are not characters. */
function isText(code: number): boolean {
  if (code < 0x20) return code === 0x09 || code === 0x0a || code === 0x0d
  return code <= 0x10ffff && !(code >= 0x7f && code < 0xa0) && !(code >= 0xd800 && code <= 0xdfff)
}

/**
 * HTML entities → the characters they stand for, in a single pass, so
 * "&amp;lt;" ends as the text "&lt;". The result is plain text, never HTML to
 * insert in a page. Unknown or invalid entities stay as written.
 */
export function decodeHtmlEntities(text: string): string {
  // Bounded runs keep this linear on hostile input
  return text.replace(
    /&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z][a-z\d]{1,9}));/gi,
    (entity: string, dec?: string, hex?: string, name?: string) => {
      const code = name ? NAMED.get(name) : dec ? Number(dec) : parseInt(hex!, 16)
      if (code === undefined || !isText(code)) return entity
      if (INVISIBLE.has(code)) return ''
      return code === 0xa0 ? ' ' : String.fromCodePoint(code)
    },
  )
}
