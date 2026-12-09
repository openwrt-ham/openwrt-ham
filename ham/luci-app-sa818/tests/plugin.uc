// Tests the rpcd plugin luci.sa818 (root/usr/share/rpcd/ucode/sa818.uc) by
// calling its methods directly. Run by tests/run.sh, which sets up the fake
// sa818, sa818-apply, sys/ tree and config.

'use strict';

import { readfile } from 'fs';
import { build } from 'fake_sys';
import { eq, finish } from 'check';

build(getenv('SA818_ROOT'));

let plugin = loadfile(ARGV[0])()['luci.sa818'];

// scan
let scan = plugin.scan.call({});
let by_name = {};
for (let p in scan.ports)
  by_name[p.name] = p;

eq('scan: now', type(scan.now), 'int');
eq('scan: ports', sort(keys(by_name)), [ 'ttyACM0', 'ttyS0', 'ttyUSB0', 'ttyUSB1' ]);
eq('scan: radios of ttyUSB0', by_name.ttyUSB0.radios, [ 'radio0' ]);
eq('scan: radios of ttyUSB1', by_name.ttyUSB1.radios, []);
eq('scan: ttyUSB0', [ by_name.ttyUSB0.usb_port, by_name.ttyUSB0.usb_id ], [ '1-6', '1a86:7523' ]);

// tones
eq('tones', plugin.tones.call({}), { ctcss: [ '67.0', '71.9', '250.3' ], dcs: [ '023', '025', '754' ] });

// probe
eq('probe', plugin.probe.call({ args: { device: '/dev/ttyUSB0' } }), {
  ok: true,
  info: { version: 'SA818_V4.0', rssi: '58', bandwidth: '25', tx: '145.5000', 'tx-tone': '88.5' },
  output: '',
});
eq('probe: no module', plugin.probe.call({ args: { device: '/dev/ttyFAIL' } }), {
  ok: false, info: {}, output: 'sa818: AT+DMOCONNECT: no response from the module',
});
eq('probe: bad device', plugin.probe.call({ args: { device: '/etc/passwd' } }),
  { ok: false, info: {}, output: 'invalid device' });
eq('probe: quoting', plugin.probe.call({ args: { device: "/dev/x'; rm -rf /" } }),
  { ok: false, info: {}, output: 'invalid device' });
eq('probe: no device', plugin.probe.call({ args: {} }), { ok: false, info: {}, output: 'invalid device' });

// apply
let calls = getenv('WORK') + '/apply-calls';

eq('apply all', plugin.apply.call({ args: {} }), { ok: true, output: 'sa818-apply: radio0: done' });
eq('apply one', plugin.apply.call({ args: { radio: 'radio0' } }), { ok: true, output: 'sa818-apply: radio0: done' });
eq('apply failing', plugin.apply.call({ args: { radio: 'broken' } }),
  { ok: false, output: 'sa818-apply: broken: missing option: squelch' });
eq('apply: bad name', plugin.apply.call({ args: { radio: 'a b' } }), { ok: false, output: 'invalid radio name' });
eq('apply: arguments', readfile(calls), '\nradio0\nbroken\n');

finish();
