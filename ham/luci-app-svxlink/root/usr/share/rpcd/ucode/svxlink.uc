#!/usr/bin/env ucode
// rpcd plugin for luci-app-svxlink: ubus object luci.svxlink
//
//   preview  { config: <svxlink UCI config as an object of sections> }
//            Generates the svxlink configuration files from the given config,
//            so LuCI can preview unsaved changes.
//            Returns { files: { <name>: <content> } } or { error: <message> }.
//
//   sysinfo  Returns the output of svxlink-sysinfo -j.
//
//   install_sounds
//            Starts svxlink-install-sounds in the background.
//            Returns { started: <bool>, message: <output> }.
//
//   install_sounds_status
//            Returns { state: 'running' | 'finished' | 'none',
//                      code: <exit code when finished>, log: <end of the log> }.

'use strict';

import { popen, readfile } from 'fs';
import { generate } from 'svxlink.conf';

// For testing
const SYSINFO = getenv('SVXLINK_SYSINFO') || '/usr/sbin/svxlink-sysinfo';
const INSTALL_SOUNDS = getenv('SVXLINK_INSTALL_SOUNDS') || '/usr/sbin/svxlink-install-sounds';

// The end of the log is enough to follow the progress
const LOG_TAIL = 8192;

// run <command>: { code, output } with stdout and stderr
function run(cmd) {
  let p = popen(`${cmd} 2>&1`, 'r');

  if (!p)
    return { code: -1, output: `unable to run ${cmd}` };

  let output = p.read('all') ?? '';
  let code = p.close();

  return { code, output };
}

const methods = {
  preview: {
    args: { config: {} },
    call: function(req) {
      let config = req.args?.config;

      if (type(config) != 'object')
        return { error: 'missing config' };

      try {
        return { files: generate(config) };
      }
      catch (e) {
        return { error: e.message };
      }
    }
  },

  sysinfo: {
    call: function() {
      let r = run(`${SYSINFO} -j`);

      return json(r.output || '{}') ?? {};
    }
  },

  install_sounds: {
    call: function() {
      let r = run(`${INSTALL_SOUNDS} -b`);

      return { started: r.code == 0, message: trim(r.output) };
    }
  },

  install_sounds_status: {
    call: function() {
      // First line: running | finished <code> | none, second line: log path
      let lines = split(trim(run(`${INSTALL_SOUNDS} -S`).output), '\n');
      let state = split(lines[0] ?? 'none', ' ');
      let log = readfile(lines[1] ?? '') ?? '';

      if (length(log) > LOG_TAIL)
        log = substr(log, -LOG_TAIL);

      let reply = { state: state[0], log };

      if (state[0] == 'finished')
        reply.code = +state[1];

      return reply;
    }
  }
};

return { 'luci.svxlink': methods };
