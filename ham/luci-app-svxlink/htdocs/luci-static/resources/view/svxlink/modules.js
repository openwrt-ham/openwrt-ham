'use strict';
'require view';
'require svxlink.common as common';

// The module types, by svxlink NAME, with the defaults of a new module from
// the svxlink.d/*.conf files svxlink ships. '' is an extra INI section a
// module uses, like the bands of the Trx module, without a NAME.
var TYPES = [
  [ 'Help', 'Help', { id: '0', timeout: '60' } ],
  [ 'Parrot', 'Parrot', { id: '1', timeout: '60' } ],
  [ 'EchoLink', 'EchoLink', { id: '2', timeout: '60' } ],
  [ 'TclVoiceMail', 'TclVoiceMail', { id: '3', timeout: '300', plugin_name: 'Tcl' } ],
  [ 'DtmfRepeater', 'DtmfRepeater', { id: '4', timeout: '300', plugin_name: 'DtmfRepeater' } ],
  [ 'MetarInfo', 'MetarInfo', { id: '5', timeout: '120' } ],
  [ 'SelCallEnc', 'SelCallEnc', { id: '6', timeout: '60', plugin_name: 'Tcl' } ],
  [ 'Frn', 'Frn', { id: '7', timeout: '300', plugin_name: 'Frn' } ],
  [ 'Trx', 'Trx', { id: '8', timeout: '300' } ],
  [ 'PropagationMonitor', 'PropagationMonitor', { id: '10', timeout: '10', plugin_name: 'Tcl' } ],
  [ '', _('Extra INI section'), {} ]
];

var BLOCKS = [
  [ 'general', _('General') ],
  [ 'settings', _('Settings') ]
];

// The module specific fields come from the svxlink.d/*.conf files svxlink
// ships. They are shown for the modules whose NAME is listed in "for";
// fields shared by several modules (e.g. description) are defined once.
var FIELDS = [
  // Ini Section
  { block: 'ini', name: 'ini_section', title: _('INI section name'), for: [ '' ],
    description: _('Use this name for the INI section instead of the UCI section name, ' +
      'for names UCI doesn\'t allow, like <code>ModuleTrx:Band:2mFM</code>.') },

  // General
  { block: 'general', for: [ '*' ], name: 'id', title: _('ID'), datatype: 'uinteger',
    description: _('DTMF digits that activate the module.') },
  { block: 'general', for: [ '*' ], name: 'timeout', title: _('Timeout'), datatype: 'uinteger',
    description: _('Seconds of inactivity before the module is deactivated.') },
  { block: 'general', for: [ '*' ], name: 'plugin_name', title: _('Plugin name'),
    description: _('Plugin to load, if it differs from the name, e.g. <code>Tcl</code>.') },
  { block: 'general', for: [ '*' ], name: 'mute_logic_linking', title: _('Mute logic linking'), kind: 'bool',
    description: _('Mute linked logics while the module is active.') },

  // EchoLink
  { block: 'settings', name: 'callsign', title: _('Callsign'), for: [ 'EchoLink' ],
    description: _('EchoLink callsign, e.g. LA1ABC-L.') },
  { block: 'settings', name: 'password', title: _('Password'), kind: 'password', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'sysopname', title: _('Sysop name'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'location', title: _('Location'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'servers', title: _('Servers'), for: [ 'EchoLink' ],
    description: _('Comma separated EchoLink directory servers.') },
  { block: 'settings', name: 'max_qsos', title: _('Max QSOs'), datatype: 'uinteger', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'max_connections', title: _('Max connections'), datatype: 'uinteger', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'link_idle_timeout', title: _('Link idle timeout'), datatype: 'uinteger',
    for: [ 'EchoLink' ], description: _('Seconds.') },
  { block: 'settings', name: 'allow_ip', title: _('Allow IP'), for: [ 'EchoLink' ],
    description: _('Network allowed to connect without directory login, e.g. 192.168.1.0/24.') },
  { block: 'settings', name: 'drop_all_incoming', title: _('Drop all incoming'), kind: 'bool', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'drop_incoming', title: _('Drop incoming'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'reject_incoming', title: _('Reject incoming'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'accept_incoming', title: _('Accept incoming'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'reject_outgoing', title: _('Reject outgoing'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'accept_outgoing', title: _('Accept outgoing'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'reject_conf', title: _('Reject conferences'), kind: 'bool', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'check_nr_connects', title: _('Check number of connects'), for: [ 'EchoLink' ],
    description: _('max,period,penalty, e.g. 2,300,120.') },
  { block: 'settings', name: 'proxy_server', title: _('Proxy server'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'proxy_port', title: _('Proxy port'), datatype: 'uinteger', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'proxy_password', title: _('Proxy password'), kind: 'password', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'bind_addr', title: _('Bind address'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'autocon_echolink_id', title: _('Auto-connect node'), datatype: 'uinteger',
    for: [ 'EchoLink' ] },
  { block: 'settings', name: 'autocon_time', title: _('Auto-connect interval'), datatype: 'uinteger',
    for: [ 'EchoLink' ], description: _('Seconds.') },
  { block: 'settings', name: 'use_gsm_only', title: _('GSM codec only'), kind: 'bool', for: [ 'EchoLink' ] },
  // ModuleEchoLink.conf(5): defaults to the logic's language
  { block: 'settings', name: 'default_lang', kind: 'language', for: [ 'EchoLink' ],
    placeholder: _('Default (same as the logic)'),
    description: _('Language of the EchoLink announcements.') },
  { block: 'settings', name: 'command_pty', title: _('Command PTY'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'local_rgr_sound', title: _('Local roger beep'), kind: 'bool', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'remote_rgr_sound', title: _('Remote roger beep'), kind: 'bool', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'remote_event_handler', title: _('Remote event handler'), for: [ 'EchoLink' ] },

  // Parrot, DtmfRepeater
  { block: 'settings', name: 'fifo_len', title: _('FIFO length'), datatype: 'uinteger', for: [ 'Parrot' ],
    description: _('Seconds of audio to record.') },
  { block: 'settings', name: 'repeat_delay', title: _('Repeat delay'), datatype: 'uinteger',
    for: [ 'Parrot', 'DtmfRepeater' ], description: _('Milliseconds.') },

  // MetarInfo
  { block: 'settings', name: 'type', title: _('Type'), for: [ 'MetarInfo' ], description: _('XML or TXT.') },
  { block: 'settings', name: 'link', title: _('Link'), for: [ 'MetarInfo' ] },
  { block: 'settings', name: 'airports', title: _('Airports'), for: [ 'MetarInfo' ],
    description: _('Comma separated ICAO codes.') },
  { block: 'settings', name: 'startdefault', title: _('Default airport'), for: [ 'MetarInfo' ] },
  { block: 'settings', name: 'longmessages', title: _('Long messages'), kind: 'bool', for: [ 'MetarInfo' ] },
  { block: 'settings', name: 'remarks', title: _('Remarks'), kind: 'bool', for: [ 'MetarInfo' ] },
  { block: 'settings', name: 'debug', title: _('Debug'), kind: 'bool', for: [ 'MetarInfo' ] },

  // MetarInfo, Frn
  { block: 'settings', name: 'server', title: _('Server'), for: [ 'MetarInfo', 'Frn' ] },

  // Frn
  { block: 'settings', name: 'port', title: _('Port'), datatype: 'uinteger', for: [ 'Frn' ] },
  { block: 'settings', name: 'server_backup', title: _('Backup server'), for: [ 'Frn' ] },
  { block: 'settings', name: 'port_backup', title: _('Backup port'), datatype: 'uinteger', for: [ 'Frn' ] },
  { block: 'settings', name: 'version', title: _('Version'), for: [ 'Frn' ] },
  { block: 'settings', name: 'email_address', title: _('E-mail address'), for: [ 'Frn' ] },
  { block: 'settings', name: 'dyn_password', title: _('Password'), kind: 'password', for: [ 'Frn' ] },
  { block: 'settings', name: 'client_type', title: _('Client type'), for: [ 'Frn' ] },
  { block: 'settings', name: 'callsign_and_user', title: _('Callsign and user'), for: [ 'Frn' ] },
  { block: 'settings', name: 'band_and_channel', title: _('Band and channel'), for: [ 'Frn' ] },
  { block: 'settings', name: 'country', title: _('Country'), for: [ 'Frn' ] },
  { block: 'settings', name: 'city_city_part', title: _('City and city part'), for: [ 'Frn' ] },
  { block: 'settings', name: 'net', title: _('Net'), for: [ 'Frn' ] },
  { block: 'settings', name: 'frn_debug', title: _('Debug'), kind: 'bool', for: [ 'Frn' ] },
  { block: 'settings', name: 'disable_rf', title: _('Disable RF'), kind: 'bool', for: [ 'Frn' ] },

  // EchoLink, Frn
  { block: 'settings', name: 'description', title: _('Description'), kind: 'textarea',
    for: [ 'EchoLink', 'Frn' ] },

  // Trx
  { block: 'settings', name: 'rx', title: _('Receiver'), for: [ 'Trx' ],
    description: _('INI section of the receiver, e.g. ModuleTrx:Rx1.') },
  { block: 'settings', name: 'tx', title: _('Transmitter'), for: [ 'Trx' ],
    description: _('INI section of the transmitter, e.g. ModuleTrx:Tx1.') },
  { block: 'settings', name: 'rx_timeout', title: _('RX timeout'), datatype: 'uinteger', for: [ 'Trx' ],
    description: _('Seconds.') },
  { block: 'settings', name: 'modulation', title: _('Modulation'), for: [ 'Trx' ] },
  { block: 'settings', name: 'shift', title: _('Shift'), for: [ 'Trx' ] },

  // PropagationMonitor
  { block: 'settings', name: 'spool_dir', title: _('Spool directory'), for: [ 'PropagationMonitor' ] }
];

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    return common.page(data, {
      type: 'module',
      title: _('Modules'),
      description: _('Modules are loaded by the logics that list them. All module sections are ' +
        'written to the generated configuration. Extra INI sections are sections a module ' +
        'uses, like the bands of the Trx module.'),
      enabled: false,
      typeOption: 'name',
      types: TYPES,
      namePrefix: 'Module',
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
