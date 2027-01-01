#!/usr/bin/env ucode
// rpcd plugin: ubus object ham
//
//   serial_ports
//            The serial ports, see ham.serial.
//            Returns { ports: [ ... ] }.

'use strict';

import * as serial from 'ham.serial';

// For the tests: a directory with a fake sys/, dev/ and proc/
const ROOT = getenv('HAM_SUPPORT_ROOT') ?? '';

const methods = {
  serial_ports: {
    call: function() {
      return { ports: serial.list(ROOT) };
    }
  }
};

return { 'ham': methods };
