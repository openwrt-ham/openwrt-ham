'use strict';
'require view';
'require form';
'require rpc';
'require uci';
'require ui';

// One page with a tab per radio section of /etc/config/sa818, and a first
// tab, Overview, with the serial port scan.

var CONFIG = 'sa818';

var callScan = rpc.declare({
  object: 'luci.sa818',
  method: 'scan'
});

var callTones = rpc.declare({
  object: 'luci.sa818',
  method: 'tones'
});

var callProbe = rpc.declare({
  object: 'luci.sa818',
  method: 'probe',
  params: [ 'device' ]
});

var callApply = rpc.declare({
  object: 'luci.sa818',
  method: 'apply',
  params: [ 'radio' ]
});

// The options that select the serial port; a radio sets exactly one
var MATCH = [
  [ 'usb_port', _('USB port') ],
  [ 'usb_id', _('USB vendor:product ID') ],
  [ 'device', _('Device') ]
];

// sa818 info key -> UCI option
var INFO_OPTIONS = {
  'bandwidth': 'bandwidth',
  'tx': 'tx',
  'rx': 'rx',
  'tx-tone': 'tx_tone',
  'squelch': 'squelch',
  'rx-tone': 'rx_tone'
};

function age(seconds) {
  if (seconds < 0)
    seconds = 0;
  if (seconds < 60)
    return _('%d s').format(seconds);
  if (seconds < 3600)
    return _('%d min').format(Math.floor(seconds / 60));
  if (seconds < 86400)
    return _('%d h %d min').format(Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60));
  return _('%d d %d h').format(Math.floor(seconds / 86400), Math.floor(seconds % 86400 / 3600));
}

// One line per known value, with the name in bold
function portInfo(p) {
  var lines = [
    [ _('USB port'), p.usb_port ],
    [ _('USB ID'), p.usb_id ],
    [ _('Product'), p.product ]
  ].filter(function(l) { return l[1]; });

  return lines.map(function(l) {
    return E('div', {}, [ E('strong', {}, [ l[0] + ': ' ]), l[1] ]);
  });
}

function portLabel(p) {
  var parts = [ p.device ];

  if (p.usb_port)
    parts.push(_('USB port %s').format(p.usb_port));
  if (p.product)
    parts.push(p.product);

  return parts.join(', ');
}

// The port of a radio, from the form's current (possibly unsaved) values.
// Returns { device } or { error }.
function resolvePort(scan, how, value) {
  var matches;

  if (!value)
    return { error: _('No serial port selected') };

  if (how == 'device')
    return { device: value };

  matches = scan.ports.filter(function(p) {
    return how == 'usb_port' ? p.usb_port == value : p.usb_id == value.toLowerCase();
  });

  if (!matches.length)
    return { error: _('%s is not connected').format(value) };
  if (matches.length > 1)
    return { error: _('%s matches several ports; use the USB port instead').format(value) };

  return { device: matches[0].device };
}

function firstFreeName() {
  for (var i = 0; ; i++) {
    if (uci.get(CONFIG, 'radio' + i) == null)
      return 'radio' + i;
  }
}

function infoTable(info) {
  var rows = Object.keys(info).map(function(k) {
    return E('tr', { 'class': 'tr' }, [
      E('td', { 'class': 'td left' }, [ k ]),
      E('td', { 'class': 'td left' }, [ info[k] ])
    ]);
  });

  return E('table', { 'class': 'table' }, rows);
}

function showOutput(title, ok, output) {
  ui.showModal(title, [
    ok ? '' : E('p', { 'class': 'alert-message warning' }, _('The command failed.')),
    output ? E('pre', {}, [ output ]) : E('p', {}, E('em', {}, _('No output'))),
    E('div', { 'class': 'right' }, [
      E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Close'))
    ])
  ]);
}

// A radio section, shown as a tab named after the section
var RadioSection = form.NamedSection.extend({
  render: function() {
    var section = this.section;
    var title = uci.get(CONFIG, section, 'enabled') == '0'
      ? _('%s (disabled)').format(section) : section;

    return form.NamedSection.prototype.render.apply(this, arguments).then(function(el) {
      el.setAttribute('data-tab', section);
      el.setAttribute('data-tab-title', title);
      return el;
    });
  }
});

// The Overview tab: not a UCI section, only the serial port scan
var ToolsSection = form.AbstractSection.extend({
  __init__: function(map, view) {
    this.super('__init__', [ map, '_tools' ]);
    this.view = view;
  },

  cfgsections: function() {
    return [];
  },

  render: function() {
    var view = this.view;
    var refresh = function() {
      return callScan().then(function(scan) {
        view.scan = scan;
        view.renderPorts();
      });
    };

    view.table = new ui.Table(
      [ _('Device'), _('Connected'), _('Info'), _('Used by'), '' ],
      { sortable: false, captionClasses: [ null, null, null, null, 'cbi-section-actions' ] });
    view.renderPorts();

    return Promise.resolve(E('div', {
      'class': 'cbi-section',
      'data-tab': '_overview',
      'data-tab-title': _('Overview')
    }, [
      E('h3', {}, _('Serial ports')),
      E('div', { 'class': 'cbi-section-descr' },
        _('The serial ports an SA818 module can be connected to, the most recently ' +
          'connected first. <em>Probe</em> asks the module on the port for its version, ' +
          'signal strength and channel settings. <em>Add radio</em> creates a radio for the ' +
          'port with the module\'s current channel settings, if the module can report them.')),
      view.table.render(),
      E('div', { 'class': 'cbi-page-actions left' }, [
        E('button', { 'class': 'btn cbi-button-action', 'click': ui.createHandlerFn(this, refresh) },
          _('Refresh')),
        ' ',
        E('button', {
          'class': 'btn cbi-button-add',
          'click': ui.createHandlerFn(this, function() { return view.addRadio(null); })
        }, _('Add radio without a port'))
      ])
    ]));
  }
});

return view.extend({
  load: function() {
    return Promise.all([
      uci.load(CONFIG),
      callScan(),
      L.resolveDefault(callTones(), {})
    ]);
  },

  renderPorts: function() {
    var self = this;
    var scan = this.scan;

    this.table.update(scan.ports.map(function(p) {
      var notes = [];

      if (p.radios.length)
        notes.push(p.radios.join(', '));
      if (p.console)
        notes.push(_('console'));
      p.in_use.forEach(function(u) {
        notes.push(_('%s (pid %d)').format(u.command || '?', u.pid));
      });

      return [
        document.createTextNode(p.device),
        document.createTextNode(p.ctime != null ? _('%s ago').format(age(scan.now - p.ctime)) : ''),
        E('div', {}, portInfo(p)),
        document.createTextNode(notes.join('; ')),
        E('div', {}, p.console ? [] : [
          E('button', {
            'class': 'btn cbi-button-action',
            'click': ui.createHandlerFn(self, function() { return self.probePort(p); })
          }, _('Probe'))
        ].concat(p.radios.length ? p.radios.map(function(sid) {
          return E('button', {
            'class': 'btn cbi-button-edit',
            'click': function() { self.editRadio(sid); }
          }, p.radios.length > 1 ? _('Edit %s').format(sid) : _('Edit'));
        }) : [
          E('button', {
            'class': 'btn cbi-button-add',
            'click': ui.createHandlerFn(self, function() { return self.addRadio(p); })
          }, _('Add radio'))
        ]))
      ];
    }), E('em', {}, _('No serial ports found')));
  },

  // Switches to the tab of radio sid
  editRadio: function(sid) {
    var link = document.querySelector('.cbi-tabmenu > li[data-tab="%s"] > a'.format(sid));

    if (link) {
      link.click();
      window.scrollTo(0, 0);
    }
  },

  probePort: function(p) {
    return callProbe(p.device).then(function(r) {
      ui.showModal(_('SA818 on %s').format(p.device), [
        r.ok ? infoTable(r.info)
          : E('p', { 'class': 'alert-message warning' }, [ r.output || _('No answer from the module.') ]),
        E('div', { 'class': 'right' }, [
          E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Close'))
        ])
      ]);
    });
  },

  // Adds a radio for port p (or without a port), with the module's channel
  // settings if it can report them. The page is reloaded to get a tab for
  // it; LuCI keeps the unsaved changes.
  addRadio: function(p) {
    var map = this.map;
    var name = firstFreeName();
    var read = p ? callProbe(p.device) : Promise.resolve({ ok: false, info: {} });

    return map.save(null, true).then(function() {
      return read;
    }).then(function(r) {
      uci.add(CONFIG, 'radio', name);

      if (p && p.usb_port)
        uci.set(CONFIG, name, 'usb_port', p.usb_port);
      else if (p)
        uci.set(CONFIG, name, 'device', p.device);

      Object.keys(INFO_OPTIONS).forEach(function(k) {
        if (r.ok && r.info[k] != null)
          uci.set(CONFIG, name, INFO_OPTIONS[k], r.info[k]);
      });

      if (p && !r.ok)
        ui.addNotification(null, E('p', _('Added %s, but could not read the channel settings from %s: %s')
          .format(name, p.device, r.output || _('no answer'))));

      return uci.save();
    }).then(function() {
      window.location.reload();
    });
  },

  // Fills the channel options of radio sid with the module's settings
  readModule: function(sid) {
    var map = this.map;
    var how = map.lookupOption('_match', sid)[0].formvalue(sid);
    var value = map.lookupOption(how, sid)[0].formvalue(sid);
    var port = resolvePort(this.scan, how, value);

    if (port.error) {
      ui.addNotification(null, E('p', port.error));
      return Promise.resolve();
    }

    return callProbe(port.device).then(function(r) {
      if (!r.ok) {
        showOutput(_('SA818 on %s').format(port.device), false, r.output || _('No answer from the module.'));
        return;
      }
      if (r.info.tx == null) {
        ui.addNotification(null, E('p', _('The module on %s does not report its channel settings.')
          .format(port.device)));
        return;
      }

      Object.keys(INFO_OPTIONS).forEach(function(k) {
        var o = map.lookupOption(INFO_OPTIONS[k], sid);
        var w = o ? o[0].getUIElement(sid) : null;

        if (w && r.info[k] != null)
          w.setValue(r.info[k]);
      });
      map.checkDepends();
    });
  },

  deleteRadio: function(sid) {
    if (!confirm(_('Delete the radio %s?').format(sid)))
      return Promise.resolve();

    return this.map.save(null, true).then(function() {
      uci.remove(CONFIG, sid);
      return uci.save();
    }).then(function() {
      window.location.reload();
    });
  },

  programModule: function(sid) {
    return callApply(sid).then(function(r) {
      showOutput(_('Program %s').format(sid), r.ok, r.output);
    });
  },

  // A block with a heading inside a radio tab: a subsection for the same
  // UCI section
  block: function(s, sid, name, title) {
    var b = s.option(form.SectionValue, name, form.NamedSection, sid, 'radio', title);

    b.subsection.addremove = false;
    return b.subsection;
  },

  radioOptions: function(s, sid, tones) {
    var self = this;
    var scan = this.scan;
    var control = this.block(s, sid, '_control', _('Control'));
    var port = this.block(s, sid, '_port', _('USB port'));
    var config = this.block(s, sid, '_config', _('Configuration'));
    var o;

    // --- Control ---

    o = control.option(form.Flag, 'enabled', _('Enabled'),
      _('Program the module at boot, when its serial port appears and when the settings change.'));
    o.default = '1';
    o.rmempty = false;

    // --- USB port ---

    o = port.option(form.ListValue, '_match', _('Find the serial port by'),
      _('<em>USB port</em> follows the physical USB socket (and hub port). ' +
        '<em>USB vendor:product ID</em> works in any socket, but only with one adapter of that type. ' +
        '<em>Device</em> is for serial ports that are not USB.'));
    MATCH.forEach(function(m) { o.value(m[0], m[1]); });
    o.cfgvalue = function(section_id) {
      var set = MATCH.filter(function(m) { return uci.get(CONFIG, section_id, m[0]); });
      return set.length ? set[0][0] : 'usb_port';
    };
    o.write = o.remove = function() {};

    o = port.option(form.Value, 'usb_port', _('USB port'),
      _('The path of the USB port, e.g. <code>1-6</code>, or <code>1-1.3</code> behind a hub.'));
    o.depends('_match', 'usb_port');
    o.rmempty = false;
    o.validate = function(section_id, value) {
      return /^[0-9]+-[0-9]+(\.[0-9]+)*$/.test(value) ? true : _('Expecting a USB port path like 1-6');
    };
    scan.ports.forEach(function(p) {
      if (p.usb_port)
        o.value(p.usb_port, '%s (%s)'.format(p.usb_port, portLabel(p)));
    });

    o = port.option(form.Value, 'usb_id', _('USB vendor:product ID'),
      _('E.g. <code>1a86:7523</code> for a CH340 adapter.'));
    o.depends('_match', 'usb_id');
    o.rmempty = false;
    o.validate = function(section_id, value) {
      return /^[0-9A-Fa-f]{4}:[0-9A-Fa-f]{4}$/.test(value) ? true : _('Expecting an ID like 1a86:7523');
    };
    scan.ports.forEach(function(p) {
      if (p.usb_id)
        o.value(p.usb_id, '%s (%s)'.format(p.usb_id, portLabel(p)));
    });

    o = port.option(form.Value, 'device', _('Device'),
      _('E.g. <code>/dev/ttyS1</code>. USB serial adapters can change name when plugged in again.'));
    o.depends('_match', 'device');
    o.rmempty = false;
    o.validate = function(section_id, value) {
      return /^\/dev\/[A-Za-z0-9._\/-]+$/.test(value) ? true : _('Expecting a /dev path');
    };
    scan.ports.forEach(function(p) {
      if (!p.console)
        o.value(p.device, portLabel(p));
    });

    // --- Configuration: channel ---

    o = config.option(form.ListValue, 'bandwidth', _('Bandwidth'));
    o.value('12.5', _('12.5 kHz (narrow)'));
    o.value('25', _('25 kHz (wide)'));
    o.rmempty = false;

    [ [ 'tx', _('Transmit frequency') ], [ 'rx', _('Receive frequency') ] ].forEach(function(f) {
      o = config.option(form.Value, f[0], f[1], _('MHz, e.g. <code>433.5000</code>.'));
      o.rmempty = false;
      o.validate = function(section_id, value) {
        return /^[0-9]{1,3}(\.[0-9]{1,4})?$/.test(value) ? true : _('Expecting MHz with up to 4 decimals');
      };
    });

    [ [ 'tx_tone', _('Transmit tone') ], [ 'rx_tone', _('Receive tone') ] ].forEach(function(f) {
      o = config.option(form.Value, f[0], f[1],
        _('CTCSS tone in Hz, or DCS code with N (normal) or I (inverted).'));
      o.value('none', _('None'));
      (tones.ctcss || []).forEach(function(t) { o.value(t, _('%s Hz').format(t)); });
      (tones.dcs || []).forEach(function(c) {
        o.value(c + 'N', _('DCS %sN').format(c));
        o.value(c + 'I', _('DCS %sI').format(c));
      });
      o.default = 'none';
      o.validate = function(section_id, value) {
        if (value == '' || value == 'none' || (tones.ctcss || []).indexOf(value) >= 0)
          return true;
        if (/^[0-9]{3}[NI]$/.test(value) && (tones.dcs || []).indexOf(value.substr(0, 3)) >= 0)
          return true;
        return _('Expecting a tone from the list');
      };
    });

    o = config.option(form.ListValue, 'squelch', _('Squelch'), _('0 is open, 8 is the tightest.'));
    for (var i = 0; i <= 8; i++)
      o.value(String(i));
    o.default = '4';
    o.rmempty = false;

    // --- Module settings: write-only, only sent when set ---

    var unset = _('Not set (the module keeps its own value)');

    o = config.option(form.ListValue, 'volume', _('Volume'),
      _('Audio output level. The module can\'t report this, so it is only sent when set.'));
    o.value('', unset);
    for (var v = 1; v <= 8; v++)
      o.value(String(v));

    [
      [ 'emphasis', _('Pre/de-emphasis') ],
      [ 'highpass', _('High-pass filter') ],
      [ 'lowpass', _('Low-pass filter') ],
      [ 'tail', _('Tail tone') ]
    ].forEach(function(f) {
      o = config.option(form.ListValue, f[0], f[1]);
      o.value('', unset);
      o.value('1', _('On'));
      o.value('0', _('Off'));
    });

    // --- Control: actions ---

    o = control.option(form.Button, '_read', _('Read from module'),
      _('Fills in the channel settings from the module on the selected serial port. ' +
        'Not all firmware versions can report them.'));
    o.inputtitle = _('Read');
    o.inputstyle = 'action';
    o.onclick = function() {
      return self.readModule(sid);
    };

    o = control.option(form.Button, '_program', _('Program module'),
      _('Sends the saved settings to the module now, e.g. after it was power cycled. ' +
        '<em>Save &amp; Apply</em> does this too.'));
    o.inputtitle = _('Program');
    o.inputstyle = 'apply';
    o.onclick = function() {
      return self.programModule(sid);
    };

    o = control.option(form.Button, '_delete', _('Delete'), _('Removes %s from the configuration.').format(sid));
    o.inputtitle = _('Delete %s').format(sid);
    o.inputstyle = 'remove';
    o.onclick = function() {
      return self.deleteRadio(sid);
    };
  },

  render: function(data) {
    var self = this;
    var tones = data[2] || {};
    var m;

    this.scan = data[1] || { now: 0, ports: [] };

    m = new form.Map(CONFIG, _('SA818'),
      _('Programs SA818 radio modules: at boot, when the settings change and when a module\'s ' +
        'serial port appears.'));
    m.tabbed = true;
    this.map = m;

    m.section(ToolsSection, this);

    uci.sections(CONFIG, 'radio').forEach(function(sec) {
      var sid = sec['.name'];
      var s = m.section(RadioSection, sid, 'radio');

      s.addremove = false;
      self.radioOptions(s, sid, tones);
    });

    return m.render().then(function(mapEl) {
      return E('div', { 'class': 'sa818-page' }, [
        // Themes that draw a line between rows skip it on the last row, but
        // count rows hidden by depends(). Skip it when no visible row follows.
        E('style', {}, '.sa818-page .cbi-value:not(:has(~ .cbi-value:not(.hidden))) { border-bottom: 0 }'),
        mapEl
      ]);
    });
  }
});
