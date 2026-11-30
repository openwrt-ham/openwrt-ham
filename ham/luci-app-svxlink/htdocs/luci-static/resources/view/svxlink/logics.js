'use strict';
'require view';
'require uci';
'require svxlink.common as common';

// The module sections a logic can load: those with a NAME. Extra INI
// sections modules use, like ModuleTrx:Band:2mFM, have none.
function moduleChoices() {
  return uci.sections(common.CONFIG, 'module').filter(function(sec) {
    return sec.NAME != null;
  }).map(function(sec) {
    return [ sec['.name'], '%s (%s)'.format(sec['.name'], sec.NAME) ];
  });
}

var BLOCKS = [
  [ 'basic', _('Basic') ],
  [ 'ident', _('Identification') ],
  [ 'advanced', _('Advanced') ]
];

var FIELDS = [
  // Basic
  { block: 'basic', name: 'CALLSIGN', kind: 'callsign' },
  { block: 'basic', name: 'RX', title: _('Receiver'), kind: 'ref', ref: 'rx' },
  { block: 'basic', name: 'TX', title: _('Transmitter'), kind: 'ref', ref: 'tx' },
  { block: 'basic', name: 'MODULES', title: _('Modules'), kind: 'dynlist', choices: moduleChoices,
    description: _('Modules to load. They are configured on the Modules tab.') },
  // svxlink.conf(5), DEFAULT_LANG
  { block: 'basic', name: 'DEFAULT_LANG', kind: 'language', placeholder: _('Default (en_US)'),
    description: _('Language of the announcements.') },

  // Identification
  { block: 'ident', name: 'SHORT_IDENT_INTERVAL', title: _('Short ident interval'),
    datatype: 'uinteger', placeholder: '0',
    description: _('Minutes between short identifications. 0 disables them.') },
  { block: 'ident', name: 'LONG_IDENT_INTERVAL', title: _('Long ident interval'),
    datatype: 'uinteger', placeholder: '0',
    description: _('Minutes between long identifications. 0 disables them.') },
  { block: 'ident', name: 'IDENT_ONLY_AFTER_TX', title: _('Ident only after TX'), datatype: 'uinteger',
    description: _('When set, only identify if there has been a recent transmission. The short ident ' +
      'interval then sets the minimum time between identifications. See svxlink.conf(5).') },
  { block: 'ident', name: 'RGR_SOUND_DELAY', title: _('Roger beep delay'), datatype: 'integer',
    description: _('Milliseconds after squelch close before the roger beep. -1 disables it.') },
  { block: 'ident', name: 'RGR_SOUND_ALWAYS', title: _('Roger beep always'), kind: 'bool', svxDefault: false,
    description: _('Also send the roger beep when no module is active.') },
  { block: 'ident', name: 'REPORT_CTCSS', title: _('Report CTCSS'), datatype: 'ufloat',
    description: _('CTCSS tone frequency (Hz) announced in the identification.') },
  { block: 'ident', name: 'TX_CTCSS', title: _('TX CTCSS'),
    description: _('When to send a CTCSS tone: <code>ALWAYS</code> or a comma separated list (no spaces) ' +
      'of SQL_OPEN, LOGIC, MODULE, ANNOUNCEMENT. Empty: never. The tone is set on the transmitter.'),
    suggest: [ 'ALWAYS', 'SQL_OPEN' ],
    validate: function(section_id, value) {
      if (/\s/.test(value || ''))
        return _('No spaces allowed');
      return true;
    } },

  // Advanced
  { block: 'advanced', name: 'FX_GAIN_NORMAL', title: _('Sound effects gain'), datatype: 'float',
    description: _('Gain (dB) of announcements and sound effects.') },
  { block: 'advanced', name: 'FX_GAIN_LOW', title: _('Sound effects gain, low'), datatype: 'float',
    description: _('Gain (dB) of sound effects played while someone is talking.') },
  { block: 'advanced', name: 'MUTE_RX_ON_TX', title: _('Mute RX on TX'), kind: 'bool', svxDefault: true,
    description: _('Mute the receiver while transmitting. Turn off for split frequency links.') },
  { block: 'advanced', name: 'MUTE_TX_ON_RX', title: _('Mute TX on RX'), kind: 'bool', svxDefault: true,
    description: _('Do not transmit while the squelch is open. Turn off for split frequency or full duplex.') },
  { block: 'advanced', name: 'ONLINE_CMD', title: _('Online command'), datatype: 'string',
    description: _('DTMF command that switches the logic on and off.') },
  { block: 'advanced', name: 'EVENT_HANDLER', title: _('Event handler'),
    placeholder: '/usr/share/svxlink/events.tcl',
    description: _('TCL event handler script.') }
];

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    return common.page(data, {
      type: 'logic',
      title: _('Logics'),
      description: _('Logic cores tie a receiver, a transmitter and modules together. ' +
        'Only the Simplex type is supported for now.'),
      defaults: { TYPE: 'Simplex' },
      enabled: true,
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
