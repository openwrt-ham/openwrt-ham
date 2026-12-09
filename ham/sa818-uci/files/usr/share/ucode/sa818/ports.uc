// Serial port discovery for sa818-uci.
//
//   import * as ports from 'sa818.ports';
//
//   let list = ports.list();               // newest first
//   let r = ports.resolve(list, section);  // { device } | { missing } | { error }
//
// The root argument (default "") is a directory prefix for /sys, /dev and
// /proc, used by the tests.

'use strict';

import { lsdir, readfile, readlink, realpath, stat, dirname } from 'fs';

// The trimmed content of a sysfs/proc file; null if missing or empty.
function read_value(path) {
  let s = readfile(path);

  s = s == null ? null : trim(s);
  return s == '' ? null : s;
}

// Directory of the USB device a tty belongs to, or null if it's not USB. Walks
// up from the tty's device directory to the first directory with idVendor.
function usb_device_dir(sys_devices, dir) {
  for (let d = dir; d != null && index(d, sys_devices + '/') == 0; d = dirname(d)) {
    if (stat(d + '/idVendor') != null)
      return d;
  }

  return null;
}

// { "/dev/ttyUSB0": [ { pid: 1234, command: "picocom" } ], ... }
function open_devices(root) {
  let result = {};

  for (let pid in lsdir(root + '/proc') ?? []) {
    if (!match(pid, /^[0-9]+$/))
      continue;

    let command = read_value(root + '/proc/' + pid + '/comm');

    // Other users' fd directories can't be read unless running as root
    for (let fd in lsdir(root + '/proc/' + pid + '/fd') ?? []) {
      let target = readlink(root + '/proc/' + pid + '/fd/' + fd);

      if (target == null || index(target, '/dev/') != 0)
        continue;

      result[target] ??= [];
      if (!length(filter(result[target], (u) => u.pid == +pid)))
        push(result[target], { pid: +pid, command });
    }
  }

  return result;
}

// Newest first; ports without a device node timestamp last; then by name.
export function sort_ports(list) {
  return sort(list, (a, b) => {
    if (a.ctime != b.ctime) {
      if (a.ctime == null)
        return 1;
      if (b.ctime == null)
        return -1;
      return b.ctime - a.ctime;
    }
    return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
  });
};

// All serial ports that can have an SA818 behind them, newest first:
//
//   {
//     name: "ttyUSB0", device: "/dev/ttyUSB0",
//     ctime: <device node ctime, epoch seconds, or null>,
//     usb_port: "1-6", usb_id: "1a86:7523",         // null if not USB
//     manufacturer: ..., product: ..., serial: ...,  // null if not known
//     console: false,
//     in_use: [ { pid: 1234, command: "picocom" } ]
//   }
//
// Left out: virtual terminals (no device link in sysfs) and UART slots
// without a UART behind them (type 0).
export function list(root) {
  root ??= '';

  let class_dir = root + '/sys/class/tty';
  let sys_devices = realpath(root + '/sys/devices') ?? (root + '/sys/devices');
  let consoles = split(read_value(class_dir + '/console/active') ?? '', /\s+/);
  let users = open_devices(root);
  let result = [];

  for (let name in lsdir(class_dir) ?? []) {
    let dir = class_dir + '/' + name;

    if (readlink(dir + '/device') == null)
      continue;

    if (read_value(dir + '/type') == '0')
      continue;

    let device = '/dev/' + name;
    let node = stat(root + device);
    let port = {
      name,
      device,
      ctime: node?.ctime,
      usb_port: null,
      usb_id: null,
      manufacturer: null,
      product: null,
      serial: null,
      console: name in consoles,
      in_use: users[device] ?? [],
    };

    let usb = usb_device_dir(sys_devices, realpath(dir + '/device'));
    if (usb != null) {
      port.usb_port = replace(usb, /.*\//, '');
      port.usb_id = lc(read_value(usb + '/idVendor') + ':' + read_value(usb + '/idProduct'));
      port.manufacturer = read_value(usb + '/manufacturer');
      port.product = read_value(usb + '/product');
      port.serial = read_value(usb + '/serial');
    }

    push(result, port);
  }

  return sort_ports(result);
};

const MATCH_OPTIONS = [ 'usb_port', 'usb_id', 'device' ];

// Find the serial port for a radio section, using whichever of usb_port,
// usb_id and device it sets. Returns
//
//   { device: "/dev/ttyUSB0", port: <list() entry or null> }
//   { missing: "<description>" }   the port isn't there (not an error)
//   { error: "<message>" }         the section can't be resolved
export function resolve(list, section, root) {
  root ??= '';

  let set = filter(MATCH_OPTIONS, (o) => section[o] != null && section[o] != '');

  if (length(set) != 1)
    return { error: 'set exactly one of usb_port, usb_id and device' };

  let option = set[0];
  let value = section[option];

  if (type(value) != 'string')
    return { error: option + ' must be a single value' };

  let matches;
  if (option == 'usb_port') {
    matches = filter(list, (p) => p.usb_port == value);
  }
  else if (option == 'usb_id') {
    if (!match(value, /^[0-9A-Fa-f]{4}:[0-9A-Fa-f]{4}$/))
      return { error: 'usb_id must look like 1a86:7523: ' + value };
    matches = filter(list, (p) => p.usb_id == lc(value));
  }
  else {
    if (index(value, '/dev/') != 0)
      return { error: 'device must be a /dev path: ' + value };
    matches = filter(list, (p) => p.device == value);

    // Not a port list() knows about, e.g. a symlink: use it if it exists
    if (!length(matches)) {
      if (stat(root + value) == null)
        return { missing: option + ' ' + value };
      return { device: value, port: null };
    }
  }

  if (!length(matches))
    return { missing: option + ' ' + value };

  if (length(matches) > 1) {
    let by_name = sort([ ...matches ], (a, b) => a.name < b.name ? -1 : (a.name > b.name ? 1 : 0));
    let found = map(by_name, (p) => p.name + (p.usb_port ? ' (usb_port ' + p.usb_port + ')' : ''));
    return { error: option + ' ' + value + ' matches several ports: ' + join(', ', found) };
  }

  if (matches[0].console)
    return { error: matches[0].device + ' is the system console' };

  return { device: matches[0].device, port: matches[0] };
};
