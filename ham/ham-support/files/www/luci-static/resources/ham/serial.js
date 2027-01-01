'use strict';
'require baseclass';
'require rpc';

// Serial ports for LuCI views:
//   'require ham.serial as serial'
//
// list() needs read access to the ubus method ham serial_ports.

var callSerialPorts = rpc.declare({
  object: 'ham',
  method: 'serial_ports',
  expect: { ports: [] }
});

return baseclass.extend({
  list: function() {
    return L.resolveDefault(callSerialPorts(), []);
  },

  label: function(port) {
    var parts = [ port.device ];

    if (port.usb_port)
      parts.push(_('USB port %s').format(port.usb_port));
    if (port.product)
      parts.push(port.product);

    return parts.join(', ');
  },

  // Adds the ports as choices to a form.Value, except the system console
  addValues: function(option, ports) {
    var self = this;

    ports.forEach(function(p) {
      if (!p.console)
        option.value(p.device, self.label(p));
    });
  }
});
