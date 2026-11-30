// Parses svxlink configuration files (INI format), with the same rules as
// svxlink's own parser (Async::Config):
//
// - Lines are trimmed. Empty lines and lines starting with # are ignored.
// - [name] starts a section.
// - KEY=value sets a value. The value is trimmed; if it starts with " it
//   must end with ", and the quotes are removed.
// - A line starting with " continues the previous value: its quoted text
//   is appended.
// - \n, \r, \t, \\ and \" are translated in values; any other escape makes
//   the line invalid.
//
//   import { parse } from 'svxlink.ini';
//
//   let sections = parse(readfile('/etc/svxlink/svxlink.d/ModuleHelp.conf'));
//   // [ { name: 'ModuleHelp', options: [ [ 'NAME', 'Help' ], ... ] }, ... ]
//
// Errors are thrown with die(), with the line number.

'use strict';

const ESCAPES = { 'n': '\n', 'r': '\r', 't': '\t', '\\': '\\', '"': '"' };

function unescape(value, line_no) {
  let out = '';

  for (let i = 0; i < length(value); i++) {
    let c = substr(value, i, 1);

    if (c == '\\') {
      let e = ESCAPES[substr(value, ++i, 1)];
      if (e == null)
        die(`line ${line_no}: invalid escape in value`);
      out += e;
    }
    else {
      out += c;
    }
  }

  return out;
}

function parse_value(value, line_no) {
  value = trim(value);

  if (substr(value, 0, 1) == '"') {
    if (length(value) < 2 || substr(value, -1) != '"')
      die(`line ${line_no}: unterminated quoted value`);
    value = substr(value, 1, length(value) - 2);
  }

  return unescape(value, line_no);
}

export function parse(text) {
  let sections = [];
  let section = null;
  let last = null;
  let line_no = 0;

  for (let line in split(text ?? '', '\n')) {
    line_no++;
    line = trim(line);

    let first = substr(line, 0, 1);

    if (line == '' || first == '#')
      continue;

    if (first == '[') {
      if (substr(line, -1) != ']' || length(line) < 3)
        die(`line ${line_no}: invalid section name`);
      section = { name: substr(line, 1, length(line) - 2), options: [] };
      push(sections, section);
      last = null;
    }
    else if (first == '"') {
      if (last == null)
        die(`line ${line_no}: continued value without a previous value`);
      last[1] += parse_value(line, line_no);
    }
    else {
      let eq = index(line, '=');

      if (eq < 0)
        die(`line ${line_no}: expected KEY=value`);
      if (section == null)
        die(`line ${line_no}: value outside of a section`);

      last = [ trim(substr(line, 0, eq)), parse_value(substr(line, eq + 1), line_no) ];
      push(section.options, last);
    }
  }

  return sections;
};
