'use strict';
'require view';
'require form';
'require svxlink.common as common';

// Module specific fields, from the svxlink.d/*.conf files svxlink ships.
// A field is shown for the modules whose NAME is listed in "for". Fields
// shared by several modules (e.g. description) are defined once.
//
//   [ option, title, for, kind, description ]
//
// kind: 'text' (default), 'uint', 'bool', 'textarea', 'password', 'lang'
var FIELDS = [
  // EchoLink
  [ 'callsign', _('Callsign'), [ 'EchoLink' ], 'text', _('EchoLink callsign, e.g. LA1ABC-L.') ],
  [ 'password', _('Password'), [ 'EchoLink' ], 'password' ],
  [ 'sysopname', _('Sysop name'), [ 'EchoLink' ] ],
  [ 'location', _('Location'), [ 'EchoLink' ] ],
  [ 'servers', _('Servers'), [ 'EchoLink' ], 'text', _('Comma separated EchoLink directory servers.') ],
  [ 'max_qsos', _('Max QSOs'), [ 'EchoLink' ], 'uint' ],
  [ 'max_connections', _('Max connections'), [ 'EchoLink' ], 'uint' ],
  [ 'link_idle_timeout', _('Link idle timeout'), [ 'EchoLink' ], 'uint', _('Seconds.') ],
  [ 'allow_ip', _('Allow IP'), [ 'EchoLink' ], 'text', _('Network allowed to connect without directory login, e.g. 192.168.1.0/24.') ],
  [ 'drop_all_incoming', _('Drop all incoming'), [ 'EchoLink' ], 'bool' ],
  [ 'drop_incoming', _('Drop incoming'), [ 'EchoLink' ], 'text', _('Regular expression of callsigns.') ],
  [ 'reject_incoming', _('Reject incoming'), [ 'EchoLink' ], 'text', _('Regular expression of callsigns.') ],
  [ 'accept_incoming', _('Accept incoming'), [ 'EchoLink' ], 'text', _('Regular expression of callsigns.') ],
  [ 'reject_outgoing', _('Reject outgoing'), [ 'EchoLink' ], 'text', _('Regular expression of callsigns.') ],
  [ 'accept_outgoing', _('Accept outgoing'), [ 'EchoLink' ], 'text', _('Regular expression of callsigns.') ],
  [ 'reject_conf', _('Reject conferences'), [ 'EchoLink' ], 'bool' ],
  [ 'check_nr_connects', _('Check number of connects'), [ 'EchoLink' ], 'text', _('max,period,penalty, e.g. 2,300,120.') ],
  [ 'proxy_server', _('Proxy server'), [ 'EchoLink' ] ],
  [ 'proxy_port', _('Proxy port'), [ 'EchoLink' ], 'uint' ],
  [ 'proxy_password', _('Proxy password'), [ 'EchoLink' ], 'password' ],
  [ 'bind_addr', _('Bind address'), [ 'EchoLink' ] ],
  [ 'autocon_echolink_id', _('Auto-connect node'), [ 'EchoLink' ], 'uint' ],
  [ 'autocon_time', _('Auto-connect interval'), [ 'EchoLink' ], 'uint', _('Seconds.') ],
  [ 'use_gsm_only', _('GSM codec only'), [ 'EchoLink' ], 'bool' ],
  [ 'default_lang', _('Language'), [ 'EchoLink' ], 'lang', _('Language of the EchoLink announcements.') ],
  [ 'command_pty', _('Command PTY'), [ 'EchoLink' ] ],
  [ 'local_rgr_sound', _('Local roger beep'), [ 'EchoLink' ], 'bool' ],
  [ 'remote_rgr_sound', _('Remote roger beep'), [ 'EchoLink' ], 'bool' ],
  [ 'remote_event_handler', _('Remote event handler'), [ 'EchoLink' ] ],

  // Parrot, DtmfRepeater
  [ 'fifo_len', _('FIFO length'), [ 'Parrot' ], 'uint', _('Seconds of audio to record.') ],
  [ 'repeat_delay', _('Repeat delay'), [ 'Parrot', 'DtmfRepeater' ], 'uint', _('Milliseconds.') ],

  // MetarInfo
  [ 'type', _('Type'), [ 'MetarInfo' ], 'text', _('XML or TXT.') ],
  [ 'link', _('Link'), [ 'MetarInfo' ] ],
  [ 'airports', _('Airports'), [ 'MetarInfo' ], 'text', _('Comma separated ICAO codes.') ],
  [ 'startdefault', _('Default airport'), [ 'MetarInfo' ] ],
  [ 'longmessages', _('Long messages'), [ 'MetarInfo' ], 'bool' ],
  [ 'remarks', _('Remarks'), [ 'MetarInfo' ], 'bool' ],
  [ 'debug', _('Debug'), [ 'MetarInfo' ], 'bool' ],

  // MetarInfo, Frn
  [ 'server', _('Server'), [ 'MetarInfo', 'Frn' ] ],

  // Frn
  [ 'port', _('Port'), [ 'Frn' ], 'uint' ],
  [ 'server_backup', _('Backup server'), [ 'Frn' ] ],
  [ 'port_backup', _('Backup port'), [ 'Frn' ], 'uint' ],
  [ 'version', _('Version'), [ 'Frn' ] ],
  [ 'email_address', _('E-mail address'), [ 'Frn' ] ],
  [ 'dyn_password', _('Password'), [ 'Frn' ], 'password' ],
  [ 'client_type', _('Client type'), [ 'Frn' ] ],
  [ 'callsign_and_user', _('Callsign and user'), [ 'Frn' ] ],
  [ 'band_and_channel', _('Band and channel'), [ 'Frn' ] ],
  [ 'country', _('Country'), [ 'Frn' ] ],
  [ 'city_city_part', _('City and city part'), [ 'Frn' ] ],
  [ 'net', _('Net'), [ 'Frn' ] ],
  [ 'frn_debug', _('Debug'), [ 'Frn' ], 'bool' ],
  [ 'disable_rf', _('Disable RF'), [ 'Frn' ], 'bool' ],

  // EchoLink, Frn
  [ 'description', _('Description'), [ 'EchoLink', 'Frn' ], 'textarea' ],

  // Trx
  [ 'rx', _('Receiver'), [ 'Trx' ], 'text', _('INI section of the receiver, e.g. ModuleTrx:Rx1.') ],
  [ 'tx', _('Transmitter'), [ 'Trx' ], 'text', _('INI section of the transmitter, e.g. ModuleTrx:Tx1.') ],
  [ 'rx_timeout', _('RX timeout'), [ 'Trx' ], 'uint', _('Seconds.') ],
  [ 'modulation', _('Modulation'), [ 'Trx' ] ],
  [ 'shift', _('Shift'), [ 'Trx' ] ],

  // PropagationMonitor
  [ 'spool_dir', _('Spool directory'), [ 'PropagationMonitor' ] ]
];

// NAME of the modules svxlink ships, for the name field
var KNOWN = [ 'Help', 'Parrot', 'EchoLink', 'TclVoiceMail', 'DtmfRepeater',
  'MetarInfo', 'SelCallEnc', 'Frn', 'Trx', 'PropagationMonitor' ];

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    var hw = data[1];
    var m, o;

    m = new form.Map(common.CONFIG);

    var top = common.instances(m, 'module', {
      title: _('Modules'),
      description: _('Modules are loaded by the logics that list them. All module sections are ' +
        'written to the generated configuration. Sections with an INI section name ' +
        'are extra sections a module uses, like the bands of the Trx module.'),
      enabled: false,
      iniFields: function(s) {
        common.opt(s, '_ini', form.Value, 'ini_section', _('INI section name'),
          _('Use this name for the INI section instead of the UCI section name, ' +
            'for names UCI doesn\'t allow, like <code>ModuleTrx:Band:2mFM</code>.'));
      },
      fields: function(s) {
        s.tab('general', _('General'));
        s.tab('settings', _('Settings'));

        // --- General ---

        o = s.taboption('general', form.Value, 'name', _('Name'),
          _('NAME of the module. Selects which settings apply.'));
        KNOWN.forEach(function(n) {
          o.value(n);
        });

        o = s.taboption('general', form.Value, 'id', _('ID'),
          _('DTMF digits that activate the module.'));
        o.datatype = 'uinteger';

        o = s.taboption('general', form.Value, 'timeout', _('Timeout'),
          _('Seconds of inactivity before the module is deactivated.'));
        o.datatype = 'uinteger';

        o = common.opt(s, 'general', form.Value, 'plugin_name', _('Plugin name'),
          _('Plugin to load, if it differs from the name, e.g. <code>Tcl</code>.'));

        common.boolOption(s, 'general', 'mute_logic_linking', _('Mute logic linking'),
          _('Mute linked logics while the module is active.'));

        // --- Settings ---

        FIELDS.forEach(function(f) {
          var kind = f[3] || 'text';
          var o;

          if (kind == 'lang')
            // ModuleEchoLink.conf(5): defaults to the logic's language
            o = common.languageOption(s, 'settings', hw, f[0], f[4], _('Default (same as the logic)'));
          else if (kind == 'bool')
            o = common.boolOption(s, 'settings', f[0], f[1], f[4]);
          else if (kind == 'textarea')
            o = common.opt(s, 'settings', form.TextValue, f[0], f[1], f[4]);
          else
            o = common.opt(s, 'settings', form.Value, f[0], f[1], f[4]);

          if (kind == 'uint')
            o.datatype = 'uinteger';
          if (kind == 'password')
            o.password = true;

          f[2].forEach(function(name) {
            o.depends('name', name);
          });
        });

      }
    });

    return common.render(m, false, top);
  }
});
