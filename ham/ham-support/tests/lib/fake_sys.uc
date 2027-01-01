// Builds a fake sys/, dev/ and proc/ tree for the tests, based on a real
// device (an OpenWrt VM with a CH340 USB serial adapter on 1-6) plus:
//
//   ttyUSB1  a second CH340, behind a USB hub on 1-1, port 1-1.3
//   ttyACM0  an AIOC on 1-4, open by picocom (pid 1234)
//   ttyS0    a real UART that is the console
//   ttyS1    an 8250 slot without a UART (type 0)
//   tty1     a virtual terminal

'use strict';

import { mkdir, writefile, symlink, stat } from 'fs';

const USB = 'devices/pci0000:00/0000:00:02.1/0000:02:00.0/usb1';

function mkdir_p(path) {
  let p = '';

  for (let part in split(path, '/')) {
    if (part == '')
      continue;
    p += '/' + part;
    if (stat(p) == null && !mkdir(p))
      die('mkdir ' + p);
  }
}

function file(path, content) {
  mkdir_p(replace(path, /\/[^\/]*$/, ''));
  if (writefile(path, content + '\n') == null)
    die('write ' + path);
}

function link(target, path) {
  mkdir_p(replace(path, /\/[^\/]*$/, ''));
  if (!symlink(target, path))
    die('symlink ' + path);
}

function usb_device(sys, dir, attrs) {
  for (let name, value in attrs)
    file(sys + '/' + dir + '/' + name, value);
}

// A tty below <parent> (a sysfs device directory, relative to sys/), with
// its device link pointing at <parent> or a directory below it.
function tty(sys, root, name, tty_dir, device_target, attrs) {
  mkdir_p(sys + '/' + tty_dir);
  if (device_target != null)
    link(device_target, sys + '/' + tty_dir + '/device');
  for (let n, v in attrs ?? {})
    file(sys + '/' + tty_dir + '/' + n, v);
  link('../../' + tty_dir, sys + '/class/tty/' + name);
  file(root + '/dev/' + name, '');
}

export function build(root) {
  let sys = root + '/sys';

  usb_device(sys, USB, { idVendor: '1d6b', idProduct: '0002', product: 'xHCI Host Controller' });

  // CH340 on 1-6: .../1-6/1-6:1.0/ttyUSB0/tty/ttyUSB0
  usb_device(sys, USB + '/1-6', { idVendor: '1a86', idProduct: '7523', manufacturer: '', product: 'USB Serial' });
  mkdir_p(sys + '/' + USB + '/1-6/1-6:1.0/ttyUSB0');
  tty(sys, root, 'ttyUSB0', USB + '/1-6/1-6:1.0/ttyUSB0/tty/ttyUSB0', '../../../ttyUSB0');

  // Hub on 1-1 with a second CH340 on 1-1.3
  usb_device(sys, USB + '/1-1', { idVendor: '1a40', idProduct: '0101', product: 'USB 2.0 Hub' });
  usb_device(sys, USB + '/1-1/1-1.3', { idVendor: '1A86', idProduct: '7523', product: 'USB Serial' });
  mkdir_p(sys + '/' + USB + '/1-1/1-1.3/1-1.3:1.0/ttyUSB1');
  tty(sys, root, 'ttyUSB1', USB + '/1-1/1-1.3/1-1.3:1.0/ttyUSB1/tty/ttyUSB1', '../../../ttyUSB1');

  // AIOC on 1-4: .../1-4/1-4:1.1/tty/ttyACM0
  usb_device(sys, USB + '/1-4', {
    idVendor: '1209', idProduct: '7388', manufacturer: 'AIOC',
    product: 'All-In-One-Cable', serial: 'a3c0b2d0',
  });
  mkdir_p(sys + '/' + USB + '/1-4/1-4:1.1');
  tty(sys, root, 'ttyACM0', USB + '/1-4/1-4:1.1/tty/ttyACM0', '../../../1-4:1.1');

  // UARTs
  mkdir_p(sys + '/devices/pnp0/00:00/00:00:0/00:00:0.0');
  tty(sys, root, 'ttyS0', 'devices/pnp0/00:00/00:00:0/00:00:0.0/tty/ttyS0', '../../../00:00:0.0', { type: '4' });
  mkdir_p(sys + '/devices/platform/serial8250/serial8250:0/serial8250:0.1');
  tty(sys, root, 'ttyS1', 'devices/platform/serial8250/serial8250:0/serial8250:0.1/tty/ttyS1', '../../../serial8250:0.1', { type: '0' });

  // Virtual terminals
  tty(sys, root, 'tty1', 'devices/virtual/tty/tty1', null);
  tty(sys, root, 'console', 'devices/virtual/tty/console', null, { active: 'tty1 ttyS0' });

  // A terminal program has the AIOC open
  file(root + '/proc/1234/comm', 'picocom');
  link('/dev/null', root + '/proc/1234/fd/0');
  link('/dev/ttyACM0', root + '/proc/1234/fd/5');
  link('/dev/ttyACM0', root + '/proc/1234/fd/6');
  file(root + '/proc/cpuinfo', 'not a process');
};
