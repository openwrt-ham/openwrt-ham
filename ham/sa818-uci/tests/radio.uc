// Unit tests for sa818.radio

'use strict';

import { build } from 'fake_sys';
import { eq, finish } from 'check';
import { list } from 'sa818.ports';
import { radios, enabled, commands, plan, port_radios } from 'sa818.radio';

const root = getenv('WORK') + '/radio';
build(root);
let ports = list(root);

const CHANNEL = { bandwidth: '12.5', tx: '433.5000', rx: '433.5000', squelch: '4' };

function section(extra) {
  return { '.type': 'radio', ...CHANNEL, ...(extra ?? {}) };
}

const SET = [ 'set', 'bandwidth=12.5', 'tx=433.5000', 'rx=433.5000', 'tx-tone=none', 'squelch=4', 'rx-tone=none' ];

// radios(): only radio sections, in file order
eq('radios', map(radios({
  b: { '.type': 'radio', '.index': 2 },
  x: { '.type': 'other', '.index': 0 },
  a: { '.type': 'radio', '.index': 1 },
}), (r) => r.name), [ 'a', 'b' ]);
eq('radios of a missing config', radios(null), []);

// enabled()
eq('enabled default', enabled({}), true);
eq('enabled 0', enabled({ enabled: '0' }), false);
eq('enabled off', enabled({ enabled: 'off' }), false);
eq('enabled yes', enabled({ enabled: 'yes' }), true);
eq('enabled bad', enabled({ enabled: 'maybe' }), null);

// commands()
eq('minimal', commands(section()), { commands: [ SET ] });
eq('tones', commands(section({ tx_tone: '88.5', rx_tone: '023N' })).commands[0],
  [ 'set', 'bandwidth=12.5', 'tx=433.5000', 'rx=433.5000', 'tx-tone=88.5', 'squelch=4', 'rx-tone=023N' ]);
eq('everything', commands(section({ volume: '6', emphasis: '0', highpass: 'on', lowpass: 'false', tail: '1' })), {
  commands: [
    SET,
    [ '--no-connect', 'volume', '6' ],
    [ '--no-connect', 'filter', 'off', 'on', 'off' ],
    [ '--no-connect', 'tail', 'on' ],
  ],
});
eq('one filter set, the others default to on', commands(section({ highpass: '0' })).commands[1],
  [ '--no-connect', 'filter', 'on', 'off', 'on' ]);
eq('missing options', commands({ bandwidth: '25' }), { error: 'missing options: tx, rx, squelch' });
eq('missing option', commands(section({ squelch: null })), { error: 'missing option: squelch' });
eq('bad filter', commands(section({ lowpass: 'maybe' })), { error: 'lowpass must be a boolean: maybe' });
eq('bad tail', commands(section({ tail: '2' })), { error: 'tail must be a boolean: 2' });
eq('list value', commands(section({ tx: [ '1', '2' ] })), { error: 'tx must be a single value' });

// plan()
let config = {
  radio0: section({ '.index': 0, usb_port: '1-6' }),
  radio1: section({ '.index': 1, usb_id: '1a86:7523' }),
  off: section({ '.index': 2, usb_port: '1-1.3', enabled: '0' }),
  console: section({ '.index': 3, device: '/dev/ttyS0' }),
  gone: section({ '.index': 4, usb_port: '3-1' }),
  broken: section({ '.index': 5, usb_port: '1-1.3', squelch: null }),
  aioc: section({ '.index': 6, usb_id: '1209:7388', volume: '8' }),
};

eq('plan all', plan(config, ports, {}, root), [
  { name: 'radio0', device: '/dev/ttyUSB0', commands: [ SET ] },
  { name: 'radio1', error: 'usb_id 1a86:7523 matches several ports: ttyUSB0 (usb_port 1-6), ttyUSB1 (usb_port 1-1.3)' },
  { name: 'off', skipped: 'disabled' },
  { name: 'console', error: '/dev/ttyS0 is the system console' },
  { name: 'gone', skipped: 'not present (usb_port 3-1)' },
  { name: 'broken', error: 'missing option: squelch' },
  { name: 'aioc', device: '/dev/ttyACM0', commands: [ SET, [ '--no-connect', 'volume', '8' ] ] },
]);

eq('plan named', plan(config, ports, { sections: [ 'aioc', 'nope', 'off' ] }, root), [
  { name: 'nope', error: 'no such radio' },
  { name: 'off', skipped: 'disabled' },
  { name: 'aioc', device: '/dev/ttyACM0', commands: [ SET, [ '--no-connect', 'volume', '8' ] ] },
]);

// Hotplug: only enabled radios on that tty; failures elsewhere are left out
eq('plan tty', plan(config, ports, { tty: 'ttyUSB0' }, root), [
  { name: 'radio0', device: '/dev/ttyUSB0', commands: [ SET ] },
]);
eq('plan tty, disabled radio', plan({ off: config.off }, ports, { tty: 'ttyUSB1' }, root), []);
eq('plan tty, nothing configured', plan(config, ports, { tty: 'ttyS5' }, root), []);
eq('plan tty, broken radio is reported', plan({ broken: config.broken }, ports, { tty: 'ttyUSB1' }, root), [
  { name: 'broken', error: 'missing option: squelch' },
]);
eq('plan of a missing config', plan(null, ports, {}, root), []);

// port_radios(), for sa818-scan
eq('port_radios', port_radios(config, ports, root), {
  '/dev/ttyUSB0': [ 'radio0' ],
  '/dev/ttyUSB1': [ 'off', 'broken' ],
  '/dev/ttyACM0': [ 'aioc' ],
});

finish();
