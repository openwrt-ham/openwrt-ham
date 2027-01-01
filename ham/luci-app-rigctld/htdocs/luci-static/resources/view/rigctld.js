'use strict';
'require form';
'require fs';
'require rpc';
'require uci';
'require ui';
'require view';
'require ham.serial as serial';

const DEFAULT_PORT = '4532';

const callServiceList = rpc.declare({
  object: 'service',
  method: 'list',
  params: [ 'name' ],
  expect: { '': {} }
});

// The columns of "rigctl -l" are aligned with its header line
function parseModels(output) {
  const lines = output.split('\n');
  const mfg = lines[0].indexOf('Mfg');
  const model = lines[0].indexOf('Model');
  const version = lines[0].indexOf('Version');
  const models = {};

  for (const line of lines.slice(1)) {
    const id = parseInt(line);

    if (!isNaN(id))
      models[id] = '%s %s'.format(line.slice(mfg, model).trim(), line.slice(model, version).trim()).trim();
  }

  return models;
}

return view.extend({
  load: function() {
    return Promise.all([
      fs.exec_direct('/usr/bin/rigctl', [ '-l' ]).then(parseModels).catch(function(err) {
        ui.addNotification(null, E('p', _('Unable to list the radio models: %s').format(err.message)));
        return {};
      }),
      serial.list(),
      L.resolveDefault(callServiceList('rigctld'), {})
    ]);
  },

  handleTest: function(section_id) {
    const port = uci.get('rigctld', section_id, 'port') || DEFAULT_PORT;
    let addr = uci.get('rigctld', section_id, 'listen_addr');

    if (!addr || addr == '0.0.0.0' || addr == '::')
      addr = '127.0.0.1';
    else if (addr.includes(':'))
      addr = '[%s]'.format(addr);

    return fs.exec('/usr/bin/rigctl', [ '-m', '2', '-r', '%s:%s'.format(addr, port), 'f', 'm' ]).then(function(res) {
      const lines = (res.stdout || '').trim().split('\n');

      if (res.code != 0 || !/^\d+$/.test(lines[0]))
        throw new Error((res.stderr || res.stdout || '').trim().split('\n').pop() || _('No answer'));

      ui.addTimeLimitedNotification(null, E('p', _('%s: %.6f MHz, %s').format(section_id, lines[0] / 1e6, lines[1])), 5000, 'info');
    }).catch(function(err) {
      ui.addNotification(null, E('p', _('%s: unable to read from the radio: %s').format(section_id, err.message)), 'error');
    });
  },

  render: function([ models, ports, services ]) {
    const instances = services.rigctld?.instances ?? {};
    let m, s, o;

    m = new form.Map('rigctld', _('rigctld'),
      _('Shares radios with programs on the network through Hamlib\'s <code>rigctld</code>.'));

    s = m.section(form.GridSection, 'rig', _('Radios'));
    s.addremove = true;
    s.nodescriptions = true;
    s.addbtntitle = _('Add radio');

    s.tab('general', _('General Settings'));
    s.tab('ptt', _('PTT and squelch'));
    s.tab('advanced', _('Advanced Settings'));

    o = s.taboption('general', form.Flag, 'enabled', _('Enabled'));
    o.rmempty = false;

    o = s.taboption('general', form.Value, 'model', _('Radio model'));
    o.datatype = 'uinteger';
    o.rmempty = false;
    o.placeholder = _('Type to search');
    o.textvalue = function(section_id) {
      const id = this.cfgvalue(section_id);
      return models[id] ?? id;
    };
    // LuCI's dropdown has no search, so let the browser suggest the models
    o.renderWidget = function(section_id, option_index, cfgvalue) {
      const node = form.Value.prototype.renderWidget.apply(this, arguments);
      const input = node.querySelector('input');
      const name = E('div', models[cfgvalue] ?? '');

      input.setAttribute('list', 'rigctld-models');
      input.addEventListener('input', function() {
        name.textContent = models[input.value] ?? '';
      });

      node.appendChild(E('datalist', { 'id': 'rigctld-models' },
        Object.keys(models).map(id => E('option', { 'value': id }, models[id]))));
      node.appendChild(name);

      return node;
    };

    o = s.taboption('general', form.Value, 'rig_file', _('Device'),
      _('The radio\'s serial port, or <code>host:port</code> for a radio on the network. Not used by the dummy radios.'));
    serial.addValues(o, ports);

    o = s.taboption('general', form.Value, 'serial_speed', _('Baud rate'));
    o.datatype = 'uinteger';
    o.placeholder = _('Default for the radio');
    o.modalonly = true;
    for (const speed of [ 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200 ])
      o.value(speed);

    o = s.taboption('general', form.Value, 'listen_addr', _('Listen address'),
      _('There is no password: anyone who can connect can control the radio and transmit. Leave empty to listen on all addresses.'));
    o.datatype = 'ipaddr("nomask")';
    o.placeholder = _('any');
    o.default = '127.0.0.1';
    o.modalonly = true;
    // Show an existing radio without an address as such, not with the default for new ones
    o.load = function(section_id) {
      return this.super('load', [ section_id ]) ?? (uci.get('rigctld', section_id, 'model') ? '' : null);
    };

    o = s.taboption('general', form.Value, 'port', _('Port'));
    o.datatype = 'port';
    o.placeholder = DEFAULT_PORT;
    o.textvalue = function(section_id) {
      return this.cfgvalue(section_id) || DEFAULT_PORT;
    };
    o.validate = function(section_id, value) {
      const other = uci.sections('rigctld', 'rig').find(rig => rig['.name'] != section_id &&
        rig.enabled == '1' && (rig.port || DEFAULT_PORT) == (value || DEFAULT_PORT));

      return other ? _('The port is used by %s').format(other['.name']) : true;
    };

    o = s.taboption('ptt', form.ListValue, 'ptt_type', _('PTT type'));
    o.modalonly = true;
    o.optional = true;
    o.value('', _('Default for the radio'));
    o.value('RIG', _('Radio command'));
    o.value('RIGMICDATA', _('Radio command, audio from the data port'));
    o.value('DTR');
    o.value('RTS');
    o.value('Parallel', _('Parallel port'));
    o.value('CM108');
    o.value('GPIO');
    o.value('GPION', _('GPIO, inverted'));
    o.value('None', _('None'));

    o = s.taboption('ptt', form.Value, 'ptt_file', _('PTT device'),
      _('Only needed if it is not the radio\'s device.'));
    o.modalonly = true;

    o = s.taboption('ptt', form.ListValue, 'dcd_type', _('Squelch type'));
    o.modalonly = true;
    o.optional = true;
    o.value('', _('Default for the radio'));
    o.value('RIG', _('Radio command'));
    o.value('DSR');
    o.value('CTS');
    o.value('CD');
    o.value('Parallel', _('Parallel port'));
    o.value('CM108');
    o.value('None', _('None'));

    o = s.taboption('ptt', form.Value, 'dcd_file', _('Squelch device'),
      _('Only needed if it is not the radio\'s device.'));
    o.modalonly = true;

    o = s.taboption('advanced', form.Value, 'civaddr', _('CI-V address'),
      _('Icom radios only, as a decimal number.'));
    o.datatype = 'range(0, 255)';
    o.modalonly = true;

    o = s.taboption('advanced', form.Value, 'set_conf', _('Hamlib parameters'),
      _('Comma separated, see <code>rigctl -m &lt;model&gt; -L</code>.'));
    o.placeholder = 'timeout=500,retry=3';
    o.modalonly = true;

    o = s.taboption('advanced', form.Flag, 'vfo', _('VFO mode'),
      _('Clients must give the VFO with each command.'));
    o.modalonly = true;

    o = s.taboption('advanced', form.ListValue, 'uplink', _('Ignore frequency of'),
      _('For satellite operation.'));
    o.modalonly = true;
    o.optional = true;
    o.value('', _('None'));
    o.value('1', _('Sub VFO'));
    o.value('2', _('Main VFO'));

    o = s.taboption('advanced', form.ListValue, 'verbose', _('Log level'));
    o.modalonly = true;
    o.optional = true;
    o.value('', _('Default'));
    o.value('1', _('Bugs'));
    o.value('2', _('Errors'));
    o.value('3', _('Warnings'));
    o.value('4', _('Verbose'));
    o.value('5', _('Trace'));

    o = s.taboption('advanced', form.Flag, 'debug_time_stamps', _('Time stamps in the log'));
    o.modalonly = true;

    // The init script makes the command line options from the names in the same way
    for (o of s.children.filter(o => o.option != 'enabled'))
      o.description = '%s %s'.format(
        _('Option: <code>--%s</code>.').format(o.option.replaceAll('_', '-')), o.description);

    o = s.option(form.DummyValue, '_status', _('Status'));
    o.modalonly = false;
    o.textvalue = function(section_id) {
      return instances[section_id]?.running ? _('Running') : _('Not running');
    };

    o = s.option(form.Button, '_test', _('Connection'));
    o.modalonly = false;
    o.editable = true;
    o.inputtitle = _('Test');
    o.inputstyle = 'action';
    // No button for a radio that is not running: another one may use its port
    o.cfgvalue = function(section_id) {
      return instances[section_id]?.running ? null : false;
    };
    o.onclick = L.bind(function(ev, section_id) {
      return this.handleTest(section_id);
    }, this);

    return m.render();
  }
});
