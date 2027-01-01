// Tests the rpcd plugin ham by calling its methods directly

'use strict';

import { build } from 'fake_sys';
import { eq, finish } from 'check';

build(getenv('HAM_SUPPORT_ROOT'));

let plugin = loadfile(getenv('FILES') + '/usr/share/rpcd/ucode/ham.uc')()['ham'];

eq('serial_ports', sort(map(plugin.serial_ports.call({}).ports, (p) => p.name)),
  [ 'ttyACM0', 'ttyS0', 'ttyUSB0', 'ttyUSB1' ]);

finish();
