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
// - All sections are written, in UCI order, except our own "general"
//   section (type svxlink).
// - Each UCI section becomes an INI section with the same name, or the name
//   in its "ini_section" option (for names UCI doesn't allow, like
//   ModuleTrx:Band:2mFM). ini_section itself isn't written.
// - Options are written as keys with the same name (svxlink's upper case);
//   lists are joined with ",".
// - Every module a logic in GLOBAL.LOGICS lists in MODULES must have a
//   section.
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

export function load(cur) {
  let cfg = cur.get_all(CONFIG);

  if (cfg == null)
    die(`unable to load the ${CONFIG} UCI config`);

  return cfg;
};

// The INI section name: the UCI section name, unless the section sets
// ini_section. That allows names UCI doesn't, like ModuleTrx:Band:2mFM.
function ini_name(name, section) {
  return section.ini_section ?? name;
}

// A list value: a UCI list, or a comma separated option
function list_value(value) {
  if (value == null)
    return [];
  if (type(value) == 'array')
    return value;
  return filter(map(split(value, ','), (v) => trim(v)), (v) => v != '');
}

function render_section(name, section) {
  let lines = [ '', `[${ini_name(name, section)}]` ];

  for (let opt, value in section) {
    if (substr(opt, 0, 1) == '.' || opt == 'ini_section')
      continue;
    push(lines, `${uc(opt)}=${encode(value)}`);
  }

  return lines;
}

// Generate the files. Returns { <file name>: <content> }.
export function generate(cfg) {
  let lines = [ '# Generated from /etc/config/svxlink. Do not edit.' ];
  let names = filter(keys(cfg), (n) => cfg[n]['.type'] != 'svxlink');

  // UCI order
  names = sort(names, (a, b) => (cfg[a]['.index'] ?? 0) - (cfg[b]['.index'] ?? 0));

  if (!length(names))
    die('there are no sections to write');

  let modules = {};

  for (let name in names) {
    push(lines, ...render_section(name, cfg[name]));
    if (cfg[name]['.type'] == 'module')
      modules[ini_name(name, cfg[name])] = true;
  }

  // Every module a started logic loads must have a section
  let by_ini = {};
  for (let name in names)
    by_ini[ini_name(name, cfg[name])] = cfg[name];

  for (let logic in list_value(cfg.GLOBAL?.LOGICS)) {
    for (let m in list_value(by_ini[logic]?.MODULES))
      if (!modules[m])
        die(`logic ${logic}: module '${m}' has no 'config module' section`);
  }

  return { 'svxlink.conf': join('\n', lines) + '\n' };
};
