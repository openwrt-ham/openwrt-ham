// Generates svxlink configuration files from the svxlink UCI config.
//
//   import { generate, load } from 'svxlink.conf';
//
//   let files = generate(load(cursor()));
//   print(files['svxlink.conf']);
//
// The input is the UCI config as an object of sections, as returned by
// cursor.get_all('svxlink'): { <name>: { '.type': ..., <option>: <value>, ... } }.
// Options are written in the order of the object's keys.
//
// Rules:
// - The sections listed in general.section are written, in list order.
// - Each UCI section becomes an INI section with the same name.
// - Option names are uppercased to form the keys; lists are joined with ",".
// - If GLOBAL has no "logics" option, LOGICS is set to the listed sections of
//   type "logic", in list order.
//
// Errors are thrown with die().

'use strict';

const CONFIG = 'svxlink';

// Encode a value the way svxlink's config parser reads it back: it
// translates \n, \r, \t, \\ and \" in every value (and rejects any other
// escape), and trims whitespace unless the value is quoted.
export function encode_value(value) {
  let v = value;

  v = replace(v, /\\/g, '\\\\');
  v = replace(v, /"/g, '\\"');
  v = replace(v, /\n/g, '\\n');
  v = replace(v, /\r/g, '\\r');
  v = replace(v, /\t/g, '\\t');

  if (match(v, /^\s|\s$/))
    v = '"' + v + '"';

  return v;
};

function encode(value) {
  return encode_value(type(value) == 'array' ? join(',', value) : `${value}`);
}

function to_list(value) {
  if (value == null)
    return [];
  return type(value) == 'array' ? value : [ value ];
}

// Load the config with a uci cursor
export function load(cur) {
  let cfg = cur.get_all(CONFIG);

  if (cfg == null)
    die(`unable to load the ${CONFIG} UCI config`);

  return cfg;
};

function render_section(name, section) {
  let lines = [ '', `[${name}]` ];

  for (let opt, value in section) {
    if (substr(opt, 0, 1) == '.')
      continue;
    push(lines, `${uc(opt)}=${encode(value)}`);
  }

  return lines;
}

// Generate the files. Returns { <file name>: <content> }.
export function generate(cfg) {
  let sections = to_list(cfg.general?.section);

  if (!length(sections))
    die('general.section is empty');

  let logics = filter(sections, (s) => cfg[s]?.['.type'] == 'logic');
  let lines = [ '# Generated from /etc/config/svxlink. Do not edit.' ];

  for (let name in sections) {
    let section = cfg[name];

    if (section == null)
      die(`general.section: no such section '${name}'`);
    if (section['.type'] == 'svxlink')
      die(`general.section: '${name}' can't be written`);

    push(lines, ...render_section(name, section));

    if (name == 'GLOBAL' && section.logics == null && length(logics))
      push(lines, `LOGICS=${encode(logics)}`);
  }

  return { 'svxlink.conf': join('\n', lines) + '\n' };
};
