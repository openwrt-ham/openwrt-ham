// Turns the radio sections of /etc/config/sa818 into sa818 command lines.
//
//   import * as radio from 'sa818.radio';
//
//   let config = cursor().get_all('sa818');
//   let plan = radio.plan(config, ports.list(), { sections: [], tty: null });
//
// config is what cursor.get_all('sa818') returns:
// { <name>: { '.type': 'radio', '.index': 0, <option>: <value>, ... } }.
//
// The option values are passed to sa818 as they are; sa818 checks them.

'use strict';

import { resolve } from 'sa818.ports';

const TRUE_VALUES = [ '1', 'on', 'true', 'yes', 'enabled' ];
const FALSE_VALUES = [ '0', 'off', 'false', 'no', 'disabled' ];

// Returns true, false, or null if the value isn't a boolean.
function parse_bool(value) {
  if (lc(value) in TRUE_VALUES)
    return true;
  if (lc(value) in FALSE_VALUES)
    return false;
  return null;
}

// The radio sections, in file order: [ { name, section } ].
export function radios(config) {
  let result = [];

  for (let name, section in config ?? {}) {
    if (section['.type'] == 'radio')
      push(result, { name, section });
  }

  return sort(result, (a, b) => a.section['.index'] - b.section['.index']);
};

// enabled defaults to 1. Returns true, false, or null if it isn't a boolean.
export function enabled(section) {
  return section.enabled == null ? true : parse_bool(section.enabled);
};

// The sa818 command lines (without the -d option) that program the module,
// as { commands: [ [ arg, ... ], ... ] }, or { error: "<message>" }.
export function commands(section) {
  for (let option, value in section) {
    if (substr(option, 0, 1) != '.' && value != null && type(value) != 'string')
      return { error: option + ' must be a single value' };
  }

  let missing = filter([ 'bandwidth', 'tx', 'rx', 'squelch' ], (o) => section[o] == null);
  if (length(missing))
    return { error: 'missing option' + (length(missing) > 1 ? 's' : '') + ': ' + join(', ', missing) };

  let result = [
    [
      'set',
      'bandwidth=' + section.bandwidth,
      'tx=' + section.tx,
      'rx=' + section.rx,
      'tx-tone=' + (section.tx_tone ?? 'none'),
      'squelch=' + section.squelch,
      'rx-tone=' + (section.rx_tone ?? 'none'),
    ],
  ];

  // The settings below can't be read back, so they are only sent if set.
  // "set" above already sent AT+DMOCONNECT.
  if (section.volume != null)
    push(result, [ '--no-connect', 'volume', section.volume ]);

  let filters = [ 'emphasis', 'highpass', 'lowpass' ];
  if (length(filter(filters, (o) => section[o] != null))) {
    let args = [ '--no-connect', 'filter' ];

    for (let o in filters) {
      let on = section[o] == null ? true : parse_bool(section[o]);
      if (on == null)
        return { error: o + ' must be a boolean: ' + section[o] };
      push(args, on ? 'on' : 'off');
    }
    push(result, args);
  }

  if (section.tail != null) {
    let on = parse_bool(section.tail);
    if (on == null)
      return { error: 'tail must be a boolean: ' + section.tail };
    push(result, [ '--no-connect', 'tail', on ? 'on' : 'off' ]);
  }

  return { commands: result };
};

// What sa818-apply should do. options:
//
//   sections: names of the radios to apply; empty or null for all
//   tty:      only the radios whose port is this tty ("ttyUSB0"); used by
//             hotplug, which then also leaves out radios that fail to resolve
//
// Returns [ { name, device, commands } | { name, skipped } | { name, error } ].
export function plan(config, list, options, root) {
  options ??= {};

  let all = radios(config);
  let wanted = options.sections ?? [];
  let result = [];

  for (let name in wanted) {
    if (!length(filter(all, (r) => r.name == name)))
      push(result, { name, error: 'no such radio' });
  }

  for (let r in all) {
    if (length(wanted) && !(r.name in wanted))
      continue;

    let on = enabled(r.section);
    let where = resolve(list, r.section, root);

    if (options.tty != null) {
      if (where.device != '/dev/' + options.tty || !on)
        continue;
    }

    if (on == null) {
      push(result, { name: r.name, error: 'enabled must be a boolean: ' + r.section.enabled });
      continue;
    }
    if (!on) {
      push(result, { name: r.name, skipped: 'disabled' });
      continue;
    }
    if (where.error) {
      push(result, { name: r.name, error: where.error });
      continue;
    }
    if (where.missing) {
      push(result, { name: r.name, skipped: 'not present (' + where.missing + ')' });
      continue;
    }

    let c = commands(r.section);
    if (c.error) {
      push(result, { name: r.name, error: c.error });
      continue;
    }

    push(result, { name: r.name, device: where.device, commands: c.commands });
  }

  return result;
};

// The names of the radios that resolve to each port, for sa818-scan:
// { "/dev/ttyUSB0": [ "radio0" ], ... }
export function port_radios(config, list, root) {
  let result = {};

  for (let r in radios(config)) {
    let where = resolve(list, r.section, root);

    if (where.device != null) {
      result[where.device] ??= [];
      push(result[where.device], r.name);
    }
  }

  return result;
};
