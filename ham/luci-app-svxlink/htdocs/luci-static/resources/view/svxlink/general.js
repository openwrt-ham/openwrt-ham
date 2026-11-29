'use strict';
'require view';
'require form';
'require uci';
'require svxlink.common as common';

return view.extend({
  load: function() {
    return common.load();
  },

  render: function() {
    var m, s, o;

    m = new form.Map(common.CONFIG, null,
      _('Configuration of the SvxLink amateur radio repeater software.'));

    // All three sections edit the same UCI section, general

    // --- General ---

    s = m.section(form.NamedSection, 'general', 'svxlink', _('General'));
    s.addremove = false;

    o = s.option(form.Flag, 'enabled', _('Enabled'), _('Start SvxLink.'));
    o.rmempty = false;

    o = s.option(form.ListValue, 'mode', _('Configuration mode'));
    o.widget = 'radio';
    o.orientation = 'vertical';
    // Labels are DOM nodes so each choice carries its own description.
    // String children of E() are set as HTML, so <code> works.
    o.value('manual', E('span', [
      E('strong', _('Manual')), E('br'),
      E('small', {}, _('Use <code>/etc/svxlink/svxlink.conf</code> as is.'))
    ]));
    o.value('managed', E('span', [
      E('strong', _('Managed')), E('br'),
      E('small', {}, _('Generate <code>/var/etc/svxlink/svxlink.conf</code> from the Global, ' +
        'Logics, Receivers and Transmitters tabs.'))
    ]));
    o.default = 'manual';
    o.rmempty = false;

    // --- Configuration file ---

    s = m.section(form.NamedSection, 'general', 'svxlink', _('Configuration file'));
    s.addremove = false;

    o = s.option(form.DynamicList, 'section', _('Sections'),
      _('The sections written to the generated configuration, in this order. ' +
        'Drag to reorder. The Enabled checkboxes on the other tabs edit this list too.'));
    uci.sections(common.CONFIG).forEach(function(sec) {
      // Modules are always written, so they aren't in this list
      if (sec['.type'] != 'svxlink' && sec['.type'] != 'module')
        o.value(sec['.name'], '%s (%s)'.format(sec['.name'], sec['.type']));
    });

    o = s.option(form.Value, 'spool_dir', _('Spool directory'),
      _('Persistent storage for voice mail and QSO recordings, e.g. on a USB disk. ' +
        '<code>/var/spool/svxlink</code> becomes a link to it. ' +
        'Leave empty to keep them in RAM; they are lost on reboot.'));
    o.validate = function(section_id, value) {
      if (value != '' && !/^\/[^\s]*$/.test(value))
        return _('Expecting an absolute path without spaces');
      return true;
    };
    o.placeholder = _('RAM (/var/spool/svxlink)');

    // --- Tools ---

    s = m.section(form.NamedSection, 'general', 'svxlink', _('Tools'));
    s.addremove = false;

    o = s.option(form.Button, '_preview', _('Generated configuration'),
      _('Shows the configuration managed mode would generate from the current settings, ' +
        'including changes that are not saved yet.'));
    o.inputtitle = _('Preview');
    o.inputstyle = 'action';
    o.onclick = function() {
      return common.preview(m);
    };

    o = s.option(form.Button, '_sysinfo', _('Detected hardware'),
      _('Sound cards, HID devices, serial ports, GPIO chips and installed sounds. ' +
        'The same as <code>svxlink-sysinfo</code> on the command line.'));
    o.inputtitle = _('Show');
    o.inputstyle = 'action';
    o.onclick = function() {
      return common.showSysinfo();
    };

    o = s.option(form.Button, '_install_sounds', _('Sounds'),
      _('Download and install the en_US voice. The same as ' +
        '<code>svxlink-install-sounds</code> on the command line.'));
    o.inputtitle = _('Install…');
    o.inputstyle = 'action';
    o.onclick = function() {
      return common.installSounds();
    };

    return common.render(m, true);
  }
});
