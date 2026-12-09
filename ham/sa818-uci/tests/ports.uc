// Unit tests for sa818.ports, against the fake tree from fake_sys.uc

'use strict';

import { build } from 'fake_sys';
import { eq, finish } from 'check';
import { list, resolve, sort_ports } from 'sa818.ports';

const root = getenv('WORK') + '/ports';
build(root);

let ports = list(root);
let by_name = {};
for (let p in ports)
  by_name[p.name] = p;

// Discovery
eq('found ports', sort(keys(by_name)), [ 'ttyACM0', 'ttyS0', 'ttyUSB0', 'ttyUSB1' ]);
eq('ttyUSB0', [ by_name.ttyUSB0.device, by_name.ttyUSB0.usb_port, by_name.ttyUSB0.usb_id,
  by_name.ttyUSB0.manufacturer, by_name.ttyUSB0.product, by_name.ttyUSB0.serial ],
  [ '/dev/ttyUSB0', '1-6', '1a86:7523', null, 'USB Serial', null ]);
eq('ttyUSB1 behind a hub, upper case idVendor', [ by_name.ttyUSB1.usb_port, by_name.ttyUSB1.usb_id ],
  [ '1-1.3', '1a86:7523' ]);
eq('ttyACM0', [ by_name.ttyACM0.usb_port, by_name.ttyACM0.usb_id, by_name.ttyACM0.serial ],
  [ '1-4', '1209:7388', 'a3c0b2d0' ]);
eq('ttyACM0 in use', by_name.ttyACM0.in_use, [ { pid: 1234, command: 'picocom' } ]);
eq('ttyS0 not USB', [ by_name.ttyS0.usb_port, by_name.ttyS0.usb_id ], [ null, null ]);
eq('ttyS0 is the console', by_name.ttyS0.console, true);
eq('ttyUSB0 not the console', by_name.ttyUSB0.console, false);
eq('ctime from the device node', type(by_name.ttyUSB0.ctime), 'int');

// Sorting: newest first, unknown ctime last, then by name
eq('sort_ports', map(sort_ports([
  { name: 'b', ctime: 100 },
  { name: 'c', ctime: null },
  { name: 'a', ctime: 100 },
  { name: 'd', ctime: 200 },
]), (p) => p.name), [ 'd', 'a', 'b', 'c' ]);

// resolve()
eq('usb_port', resolve(ports, { usb_port: '1-6' }, root).device, '/dev/ttyUSB0');
eq('usb_port behind a hub', resolve(ports, { usb_port: '1-1.3' }, root).device, '/dev/ttyUSB1');
eq('usb_port missing', resolve(ports, { usb_port: '2-1' }, root), { missing: 'usb_port 2-1' });
eq('usb_id', resolve(ports, { usb_id: '1209:7388' }, root).device, '/dev/ttyACM0');
eq('usb_id ambiguous', resolve(ports, { usb_id: '1A86:7523' }, root), {
  error: 'usb_id 1A86:7523 matches several ports: ttyUSB0 (usb_port 1-6), ttyUSB1 (usb_port 1-1.3)',
});
eq('usb_id bad', resolve(ports, { usb_id: '1a86' }, root), { error: 'usb_id must look like 1a86:7523: 1a86' });
eq('usb_id missing', resolve(ports, { usb_id: '0403:6001' }, root), { missing: 'usb_id 0403:6001' });
eq('device', resolve(ports, { device: '/dev/ttyUSB1' }, root).device, '/dev/ttyUSB1');
eq('device is the console', resolve(ports, { device: '/dev/ttyS0' }, root), { error: '/dev/ttyS0 is the system console' });
eq('device not a port, but exists', resolve(ports, { device: '/dev/tty1' }, root), { device: '/dev/tty1', port: null });
eq('device missing', resolve(ports, { device: '/dev/ttyAMA0' }, root), { missing: 'device /dev/ttyAMA0' });
eq('device not in /dev', resolve(ports, { device: 'ttyUSB0' }, root), { error: 'device must be a /dev path: ttyUSB0' });
eq('no match option', resolve(ports, {}, root), { error: 'set exactly one of usb_port, usb_id and device' });
eq('two match options', resolve(ports, { usb_port: '1-6', device: '/dev/ttyUSB0' }, root),
  { error: 'set exactly one of usb_port, usb_id and device' });
eq('empty match option is unset', resolve(ports, { usb_port: '1-6', device: '' }, root).device, '/dev/ttyUSB0');
eq('list value', resolve(ports, { usb_port: [ '1-6' ] }, root), { error: 'usb_port must be a single value' });

finish();
