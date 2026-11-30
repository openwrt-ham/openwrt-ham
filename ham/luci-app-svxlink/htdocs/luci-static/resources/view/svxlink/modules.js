'use strict';
'require view';
'require svxlink.common as common';

// The module types, by svxlink NAME, with the defaults of a new module from
// the svxlink.d/*.conf files svxlink ships. '' is an extra INI section a
// module uses, like the bands of the Trx module, without a NAME.
var TYPES = [
  [ 'Help', 'Help', { ID: '0', TIMEOUT: '60' } ],
  [ 'Parrot', 'Parrot', { ID: '1', TIMEOUT: '60' } ],
  [ 'EchoLink', 'EchoLink', { ID: '2', TIMEOUT: '60' } ],
  [ 'TclVoiceMail', 'TclVoiceMail', { ID: '3', TIMEOUT: '300', PLUGIN_NAME: 'Tcl' } ],
  [ 'DtmfRepeater', 'DtmfRepeater', { ID: '4', TIMEOUT: '300', PLUGIN_NAME: 'DtmfRepeater' } ],
  [ 'MetarInfo', 'MetarInfo', { ID: '5', TIMEOUT: '120' } ],
  [ 'SelCallEnc', 'SelCallEnc', { ID: '6', TIMEOUT: '60', PLUGIN_NAME: 'Tcl' } ],
  [ 'Frn', 'Frn', { ID: '7', TIMEOUT: '300', PLUGIN_NAME: 'Frn' } ],
  [ 'Trx', 'Trx', { ID: '8', TIMEOUT: '300' } ],
  [ 'PropagationMonitor', 'PropagationMonitor', { ID: '10', TIMEOUT: '10', PLUGIN_NAME: 'Tcl' } ],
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
  { block: 'general', for: [ '*' ], name: 'ID', title: _('ID'), datatype: 'uinteger',
    description: _('DTMF digits that activate the module.') },
  { block: 'general', for: [ '*' ], name: 'TIMEOUT', title: _('Timeout'), datatype: 'uinteger',
    description: _('Seconds of inactivity before the module is deactivated.') },
  { block: 'general', for: [ '*' ], name: 'PLUGIN_NAME', title: _('Plugin name'),
    description: _('Plugin to load, if it differs from the name, e.g. <code>Tcl</code>.') },
  { block: 'general', for: [ '*' ], name: 'MUTE_LOGIC_LINKING', title: _('Mute logic linking'), kind: 'bool',
    description: _('Mute linked logics while the module is active.') },

  // EchoLink
  { block: 'settings', name: 'CALLSIGN', title: _('Callsign'), for: [ 'EchoLink' ],
    description: _('EchoLink callsign, e.g. LA1ABC-L.') },
  { block: 'settings', name: 'PASSWORD', title: _('Password'), kind: 'password', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'SYSOPNAME', title: _('Sysop name'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'LOCATION', title: _('Location'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'SERVERS', title: _('Servers'), for: [ 'EchoLink' ],
    description: _('Comma separated EchoLink directory servers.') },
  { block: 'settings', name: 'MAX_QSOS', title: _('Max QSOs'), datatype: 'uinteger', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'MAX_CONNECTIONS', title: _('Max connections'), datatype: 'uinteger', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'LINK_IDLE_TIMEOUT', title: _('Link idle timeout'), datatype: 'uinteger',
    for: [ 'EchoLink' ], description: _('Seconds.') },
  { block: 'settings', name: 'ALLOW_IP', title: _('Allow IP'), for: [ 'EchoLink' ],
    description: _('Network allowed to connect without directory login, e.g. 192.168.1.0/24.') },
  { block: 'settings', name: 'DROP_ALL_INCOMING', title: _('Drop all incoming'), kind: 'bool', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'DROP_INCOMING', title: _('Drop incoming'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'REJECT_INCOMING', title: _('Reject incoming'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'ACCEPT_INCOMING', title: _('Accept incoming'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'REJECT_OUTGOING', title: _('Reject outgoing'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'ACCEPT_OUTGOING', title: _('Accept outgoing'), for: [ 'EchoLink' ],
    description: _('Regular expression of callsigns.') },
  { block: 'settings', name: 'REJECT_CONF', title: _('Reject conferences'), kind: 'bool', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'CHECK_NR_CONNECTS', title: _('Check number of connects'), for: [ 'EchoLink' ],
    description: _('max,period,penalty, e.g. 2,300,120.') },
  { block: 'settings', name: 'PROXY_SERVER', title: _('Proxy server'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'PROXY_PORT', title: _('Proxy port'), datatype: 'uinteger', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'PROXY_PASSWORD', title: _('Proxy password'), kind: 'password', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'BIND_ADDR', title: _('Bind address'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'AUTOCON_ECHOLINK_ID', title: _('Auto-connect node'), datatype: 'uinteger',
    for: [ 'EchoLink' ] },
  { block: 'settings', name: 'AUTOCON_TIME', title: _('Auto-connect interval'), datatype: 'uinteger',
    for: [ 'EchoLink' ], description: _('Seconds.') },
  { block: 'settings', name: 'USE_GSM_ONLY', title: _('GSM codec only'), kind: 'bool', for: [ 'EchoLink' ] },
  // ModuleEchoLink.conf(5): defaults to the logic's language
  { block: 'settings', name: 'DEFAULT_LANG', kind: 'language', for: [ 'EchoLink' ],
    placeholder: _('Default (same as the logic)'),
    description: _('Language of the EchoLink announcements.') },
  { block: 'settings', name: 'COMMAND_PTY', title: _('Command PTY'), for: [ 'EchoLink' ] },
  { block: 'settings', name: 'LOCAL_RGR_SOUND', title: _('Local roger beep'), kind: 'bool', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'REMOTE_RGR_SOUND', title: _('Remote roger beep'), kind: 'bool', for: [ 'EchoLink' ] },
  { block: 'settings', name: 'REMOTE_EVENT_HANDLER', title: _('Remote event handler'), for: [ 'EchoLink' ] },

  // Parrot, DtmfRepeater
  { block: 'settings', name: 'FIFO_LEN', title: _('FIFO length'), datatype: 'uinteger', for: [ 'Parrot' ],
    description: _('Seconds of audio to record.') },
  { block: 'settings', name: 'REPEAT_DELAY', title: _('Repeat delay'), datatype: 'uinteger',
    for: [ 'Parrot', 'DtmfRepeater' ], description: _('Milliseconds.') },

  // MetarInfo
  { block: 'settings', name: 'TYPE', title: _('Type'), for: [ 'MetarInfo' ], description: _('XML or TXT.') },
  { block: 'settings', name: 'LINK', title: _('Link'), for: [ 'MetarInfo' ] },
  { block: 'settings', name: 'AIRPORTS', title: _('Airports'), for: [ 'MetarInfo' ],
    description: _('Comma separated ICAO codes.') },
  { block: 'settings', name: 'STARTDEFAULT', title: _('Default airport'), for: [ 'MetarInfo' ] },
  { block: 'settings', name: 'LONGMESSAGES', title: _('Long messages'), kind: 'bool', for: [ 'MetarInfo' ] },
  { block: 'settings', name: 'REMARKS', title: _('Remarks'), kind: 'bool', for: [ 'MetarInfo' ] },
  { block: 'settings', name: 'DEBUG', title: _('Debug'), kind: 'bool', for: [ 'MetarInfo' ] },

  // MetarInfo, Frn
  { block: 'settings', name: 'SERVER', title: _('Server'), for: [ 'MetarInfo', 'Frn' ] },

  // Frn
  { block: 'settings', name: 'PORT', title: _('Port'), datatype: 'uinteger', for: [ 'Frn' ] },
  { block: 'settings', name: 'SERVER_BACKUP', title: _('Backup server'), for: [ 'Frn' ] },
  { block: 'settings', name: 'PORT_BACKUP', title: _('Backup port'), datatype: 'uinteger', for: [ 'Frn' ] },
  { block: 'settings', name: 'VERSION', title: _('Version'), for: [ 'Frn' ] },
  { block: 'settings', name: 'EMAIL_ADDRESS', title: _('E-mail address'), for: [ 'Frn' ] },
  { block: 'settings', name: 'DYN_PASSWORD', title: _('Password'), kind: 'password', for: [ 'Frn' ] },
  { block: 'settings', name: 'CLIENT_TYPE', title: _('Client type'), for: [ 'Frn' ] },
  { block: 'settings', name: 'CALLSIGN_AND_USER', title: _('Callsign and user'), for: [ 'Frn' ] },
  { block: 'settings', name: 'BAND_AND_CHANNEL', title: _('Band and channel'), for: [ 'Frn' ] },
  { block: 'settings', name: 'COUNTRY', title: _('Country'), for: [ 'Frn' ] },
  { block: 'settings', name: 'CITY_CITY_PART', title: _('City and city part'), for: [ 'Frn' ] },
  { block: 'settings', name: 'NET', title: _('Net'), for: [ 'Frn' ] },
  { block: 'settings', name: 'FRN_DEBUG', title: _('Debug'), kind: 'bool', for: [ 'Frn' ] },
  { block: 'settings', name: 'DISABLE_RF', title: _('Disable RF'), kind: 'bool', for: [ 'Frn' ] },

  // EchoLink, Frn
  { block: 'settings', name: 'DESCRIPTION', title: _('Description'), kind: 'textarea',
    for: [ 'EchoLink', 'Frn' ] },

  // Trx
  { block: 'settings', name: 'RX', title: _('Receiver'), for: [ 'Trx' ],
    description: _('INI section of the receiver, e.g. ModuleTrx:Rx1.') },
  { block: 'settings', name: 'TX', title: _('Transmitter'), for: [ 'Trx' ],
    description: _('INI section of the transmitter, e.g. ModuleTrx:Tx1.') },
  { block: 'settings', name: 'RX_TIMEOUT', title: _('RX timeout'), datatype: 'uinteger', for: [ 'Trx' ],
    description: _('Seconds.') },
  { block: 'settings', name: 'MODULATION', title: _('Modulation'), for: [ 'Trx' ] },
  { block: 'settings', name: 'SHIFT', title: _('Shift'), for: [ 'Trx' ] },

  // PropagationMonitor
  { block: 'settings', name: 'SPOOL_DIR', title: _('Spool directory'), for: [ 'PropagationMonitor' ] }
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
      typeOption: 'NAME',
      types: TYPES,
      namePrefix: 'Module',
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
