#!/usr/bin/env ucode
// rpcd plugin for luci-app-sa818: ubus object luci.sa818
//
//   scan     The serial ports, as sa818-scan -j, plus the radios of the saved
//            config that use each port.
//            Returns { now: <epoch seconds>, ports: [ ... ] }.
//
//   tones    The tones the module supports, from sa818 tones.
//            Returns { ctcss: [ "67.0", ... ], dcs: [ "023", ... ] }.
//
//   probe    { device: "/dev/ttyUSB0" }
//            Asks the module on the port for its version, RSSI and channel
//            settings, with sa818 info.
//            Returns { ok, info: { <key>: <value> }, output: <errors> }.
//
//   apply    { radio: <name, optional> }
//            Programs the module of one radio, or of all, with sa818-apply,
//            from the saved config.
//            Returns { ok, output: <messages> }.

'use strict';

import { popen } from 'fs';
import { cursor } from 'uci';
import * as ports from 'sa818.ports';
import * as radio from 'sa818.radio';

// For the tests: the programs to run, and a directory with a fake sys/,
// dev/ and proc/
const SA818 = getenv('SA818') || '/usr/bin/sa818';
const APPLY = getenv('SA818_APPLY') || '/usr/sbin/sa818-apply';
const ROOT = getenv('SA818_ROOT') ?? '';

function quote(s) {
  return "'" + replace(s, "'", "'\\''") + "'";
}

// run <program> <args>: { code, output } with stdout and stderr
function run(program, args) {
  let cmd = join(' ', map([ program, ...args ], quote));
  let p = popen(cmd + ' 2>&1', 'r');

  if (!p)
    return { code: -1, output: 'unable to run ' + program };

  let output = p.read('all') ?? '';
  let code = p.close();

  return { code, output: trim(output) };
}

const methods = {
  scan: {
    call: function() {
      let list = ports.list(ROOT);
      let used = radio.port_radios(cursor().get_all('sa818'), list, ROOT);

      for (let p in list)
        p.radios = used[p.device] ?? [];

      return { now: time(), ports: list };
    }
  },

  tones: {
    call: function() {
      let r = run(SA818, [ 'tones' ]);
      let ctcss = [], dcs = [];

      if (r.code != 0)
        return { error: r.output };

      for (let line in split(r.output, '\n')) {
        let m = match(line, /^\s+([0-9]+\.[0-9])\s+[0-9]{4}$/);

        if (m) {
          push(ctcss, m[1]);
          continue;
        }
        if (match(line, /^\s+[0-7]{3}( [0-7]{3})*$/))
          push(dcs, ...split(trim(line), ' '));
      }

      return { ctcss, dcs };
    }
  },

  probe: {
    args: { device: '' },
    call: function(req) {
      let device = req.args?.device;

      if (type(device) != 'string' || !match(device, /^\/dev\/[A-Za-z0-9._\/-]+$/))
        return { ok: false, info: {}, output: 'invalid device' };

      let r = run(SA818, [ '-d', device, 'info' ]);
      let info = {}, errors = [];

      for (let line in split(r.output, '\n')) {
        let m = match(line, /^([a-z-]+)=(.*)$/);

        if (m)
          info[m[1]] = m[2];
        else if (line != '')
          push(errors, line);
      }

      return { ok: r.code == 0, info, output: join('\n', errors) };
    }
  },

  apply: {
    args: { radio: '' },
    call: function(req) {
      let name = req.args?.radio;
      let args = [];

      if (name != null && name != '') {
        if (type(name) != 'string' || !match(name, /^[A-Za-z0-9_]+$/))
          return { ok: false, output: 'invalid radio name' };
        push(args, name);
      }

      let r = run(APPLY, args);

      return { ok: r.code == 0, output: r.output };
    }
  }
};

return { 'luci.sa818': methods };
