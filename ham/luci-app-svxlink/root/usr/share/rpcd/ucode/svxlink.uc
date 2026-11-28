#!/usr/bin/env ucode
// rpcd plugin for luci-app-svxlink: ubus object luci.svxlink
//
//   preview  { config: <svxlink UCI config as an object of sections> }
//            Generates the svxlink configuration files from the given config,
//            so LuCI can preview unsaved changes.
//            Returns { files: { <name>: <content> } } or { error: <message> }.
//
//   sysinfo  Returns the output of svxlink-sysinfo -j.

'use strict';

import { popen } from 'fs';
import { generate } from 'svxlink.conf';

// For testing
const SYSINFO = getenv('SVXLINK_SYSINFO') || '/usr/sbin/svxlink-sysinfo';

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
      let p = popen(`${SYSINFO} -j`, 'r');
      let out = p?.read('all');

      p?.close();

      return json(out || '{}') ?? {};
    }
  }
};

return { 'luci.svxlink': methods };
