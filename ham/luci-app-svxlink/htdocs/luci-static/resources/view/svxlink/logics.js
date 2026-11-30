'use strict';
'require view';
'require form';
'require uci';
'require svxlink.common as common';

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    var hw = data[1];
    var m, o;

    m = new form.Map(common.CONFIG);

    var top = common.instances(m, 'logic', {
      title: _('Logics'),
      description: _('Logic cores tie a receiver, a transmitter and modules together. ' +
        'Only the Simplex type is supported for now.'),
      enabled: true,
      defaults: { type: 'Simplex' },
      fields: function(s) {
        s.tab('basic', _('Basic'));
        s.tab('ident', _('Identification'));
        s.tab('advanced', _('Advanced'));

        // --- Basic ---

        o = s.taboption('basic', form.Value, 'callsign', _('Callsign'));
        o.rmempty = false;
        o.placeholder = 'MYCALL';
        o.validate = common.validateCallsign;
        o.write = function(section_id, value) {
          return form.Value.prototype.write.call(this, section_id, value.toUpperCase());
        };

        common.sectionRefOption(s, 'basic', 'rx', _('Receiver'), 'rx');
        common.sectionRefOption(s, 'basic', 'tx', _('Transmitter'), 'tx');

        o = common.opt(s, 'basic', form.DynamicList, 'modules', _('Modules'),
          _('Modules to load. They are configured on the Modules tab.'));
        uci.sections(common.CONFIG, 'module').forEach(function(sec) {
          // Skip the extra sections modules use, like ModuleTrx:Band:2mFM
          if (sec.ini_section == null)
            o.value(sec['.name'], sec.name ? '%s (%s)'.format(sec['.name'], sec.name) : sec['.name']);
        });

        common.languageOption(s, 'basic', hw, 'default_lang',
          _('Language of the announcements.'),
          _('Default (en_US)'));  // svxlink.conf(5), DEFAULT_LANG

        // --- Identification ---

        o = common.opt(s, 'ident', form.Value, 'short_ident_interval', _('Short ident interval'),
          _('Minutes between short identifications. 0 disables them.'));
        o.datatype = 'uinteger';
        o.placeholder = '0';

        o = common.opt(s, 'ident', form.Value, 'long_ident_interval', _('Long ident interval'),
          _('Minutes between long identifications. 0 disables them.'));
        o.datatype = 'uinteger';
        o.placeholder = '0';

        o = common.opt(s, 'ident', form.Value, 'ident_only_after_tx', _('Ident only after TX'),
          _('When set, only identify if there has been a recent transmission. The short ident ' +
            'interval then sets the minimum time between identifications. See svxlink.conf(5).'));
        o.datatype = 'uinteger';

        o = common.opt(s, 'ident', form.Value, 'rgr_sound_delay', _('Roger beep delay'),
          _('Milliseconds after squelch close before the roger beep. -1 disables it.'));
        o.datatype = 'integer';

        common.boolOption(s, 'ident', 'rgr_sound_always', _('Roger beep always'),
          _('Also send the roger beep when no module is active.'), false);

        o = common.opt(s, 'ident', form.Value, 'report_ctcss', _('Report CTCSS'),
          _('CTCSS tone frequency (Hz) announced in the identification.'));
        o.datatype = 'ufloat';

        o = common.opt(s, 'ident', form.Value, 'tx_ctcss', _('TX CTCSS'),
          _('When to send a CTCSS tone: <code>ALWAYS</code> or a comma separated list (no spaces) ' +
            'of SQL_OPEN, LOGIC, MODULE, ANNOUNCEMENT. Empty: never. The tone is set on the transmitter.'));
        o.value('ALWAYS');
        o.value('SQL_OPEN');
        o.validate = function(section_id, value) {
          if (/\s/.test(value || ''))
            return _('No spaces allowed');
          return true;
        };

        // --- Advanced ---

        o = common.opt(s, 'advanced', form.Value, 'fx_gain_normal', _('Sound effects gain'),
          _('Gain (dB) of announcements and sound effects.'));
        o.datatype = 'float';

        o = common.opt(s, 'advanced', form.Value, 'fx_gain_low', _('Sound effects gain, low'),
          _('Gain (dB) of sound effects played while someone is talking.'));
        o.datatype = 'float';

        common.boolOption(s, 'advanced', 'mute_rx_on_tx', _('Mute RX on TX'),
          _('Mute the receiver while transmitting. Turn off for split frequency links.'), true);

        common.boolOption(s, 'advanced', 'mute_tx_on_rx', _('Mute TX on RX'),
          _('Do not transmit while the squelch is open. Turn off for split frequency or full duplex.'), true);

        o = common.opt(s, 'advanced', form.Value, 'online_cmd', _('Online command'),
          _('DTMF command that switches the logic on and off.'));
        o.datatype = 'string';

        o = common.opt(s, 'advanced', form.Value, 'event_handler', _('Event handler'),
          _('TCL event handler script.'));
        o.placeholder = '/usr/share/svxlink/events.tcl';

      }
    });

    return common.render(m, false, top);
  }
});
