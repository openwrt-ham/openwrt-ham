// Unit tests for parse() in svxlink.ini

'use strict';

import { parse } from 'svxlink.ini';

let failed = 0;

function check(name, text, expected) {
  let got;

  try {
    got = parse(text);
  }
  catch (e) {
    got = { error: e.message };
  }

  if (sprintf('%J', got) != sprintf('%J', expected)) {
    warn(sprintf('FAIL %s:\n  got      %J\n  expected %J\n', name, got, expected));
    failed++;
  }
}

check('comments and empty lines',
  '# comment\n\n[A]\n  # indented comment\nX=1\n',
  [ { name: 'A', options: [ [ 'X', '1' ] ] } ]);

check('whitespace is trimmed',
  '  [A]  \n  KEY  =  some value  \n',
  [ { name: 'A', options: [ [ 'KEY', 'some value' ] ] } ]);

check('quotes keep whitespace',
  '[A]\nX=" a b "\n',
  [ { name: 'A', options: [ [ 'X', ' a b ' ] ] } ]);

check('escapes',
  '[A]\nX=a\\nb\\tc\\\\d\\"e\n',
  [ { name: 'A', options: [ [ 'X', 'a\nb\tc\\d"e' ] ] } ]);

check('# inside a value',
  '[A]\nX=a#b\n',
  [ { name: 'A', options: [ [ 'X', 'a#b' ] ] } ]);

check('continued value',
  '[A]\nD="line 1\\n"\n    "line 2\\n"\nE=x\n',
  [ { name: 'A', options: [ [ 'D', 'line 1\nline 2\n' ], [ 'E', 'x' ] ] } ]);

check('section name with colons',
  '[ModuleTrx:Band:2mFM]\nFQ=144500-145999\n',
  [ { name: 'ModuleTrx:Band:2mFM', options: [ [ 'FQ', '144500-145999' ] ] } ]);

check('empty section',
  '[A]\n[B]\nX=1\n',
  [ { name: 'A', options: [] }, { name: 'B', options: [ [ 'X', '1' ] ] } ]);

check('invalid escape', '[A]\nX=a\\qb\n', { error: 'line 2: invalid escape in value' });
check('unterminated quote', '[A]\nX="abc\n', { error: 'line 2: unterminated quoted value' });
check('value outside a section', 'X=1\n', { error: 'line 1: value outside of a section' });
check('continuation without value', '[A]\n"abc"\n', { error: 'line 2: continued value without a previous value' });
check('line without =', '[A]\nfoo\n', { error: 'line 2: expected KEY=value' });

if (failed)
  exit(1);

print('svxlink.ini parse: ok\n');
