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

    m = new form.Map(common.CONFIG, _('SvxLink'),
      _('Configuration of the SvxLink amateur radio repeater software.'));

    s = m.section(form.NamedSection, 'general', 'svxlink', _('General'));
    s.addremove = false;

    o = s.option(form.Flag, 'enabled', _('Enabled'), _('Start SvxLink.'));
    o.rmempty = false;

    o = s.option(form.ListValue, 'mode', _('Configuration mode'),
      _('<em>Manual</em>: use <code>/etc/svxlink/svxlink.conf</code> as is. ' +
        '<em>Managed</em>: generate <code>/var/etc/svxlink/svxlink.conf</code> from the ' +
        'Logics, Receivers, Transmitters and Global tabs.'));
    o.value('manual', _('Manual'));
    o.value('managed', _('Managed'));
    o.default = 'manual';
    o.rmempty = false;

    o = s.option(form.DynamicList, 'section', _('Sections'),
      _('The sections written to the generated configuration, in this order. ' +
        'Drag to reorder. The Enabled checkboxes on the other tabs edit this list too.'));
    uci.sections(common.CONFIG).forEach(function(sec) {
      if (sec['.type'] != 'svxlink')
        o.value(sec['.name'], '%s (%s)'.format(sec['.name'], sec['.type']));
    });

    o = s.option(form.Button, '_preview', _('Generated configuration'),
      _('Shows the configuration managed mode would generate from the current settings. ' +
        'Pending changes are saved, but not applied.'));
    o.inputtitle = _('Preview');
    o.inputstyle = 'action';
    o.onclick = function() {
      return common.preview(m);
    };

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

    return m.render();
  }
});
