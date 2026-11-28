// Unit tests for encode_value() in svxlink.conf.
// Each expected value is what svxlink's config parser reads back as the
// original (see Async::Config::parseValue / translateEscapedChars).

'use strict';

import { encode_value } from 'svxlink.conf';

const cases = [
  [ 'abc',               'abc' ],
  [ '',                  '' ],
  [ '%c',                '%c' ],
  [ 'a b',               'a b' ],
  [ ' a',                '" a"' ],
  [ 'a ',                '"a "' ],
  [ 'a\\b',              'a\\\\b' ],
  [ 'say "hi"',          'say \\"hi\\"' ],
  [ '"q"',               '\\"q\\"' ],
  [ 'line1\nline2',      'line1\\nline2' ],
  [ 'cr\r',              'cr\\r' ],
  [ '\tx',               '\\tx' ],
  [ ' \\ ',              '" \\\\ "' ],
  [ 'a#b',               'a#b' ]
];

let failed = 0;

for (let c in cases) {
  let got = encode_value(c[0]);
  if (got != c[1]) {
    warn(sprintf('FAIL encode_value(%J): got %J, expected %J\n', c[0], got, c[1]));
    failed++;
  }
}

if (failed)
  exit(1);

print(sprintf('encode_value: %d cases ok\n', length(cases)));
