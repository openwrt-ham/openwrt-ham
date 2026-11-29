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

    m = new form.Map(common.CONFIG);

    s = m.section(form.NamedSection, 'GLOBAL', 'global', _('Global'),
      _('The <code>[GLOBAL]</code> section of svxlink.conf.'));
    s.addremove = false;

    s.tab('general', _('General'));
    s.tab('advanced', _('Advanced'));

    common.enabledOption(s, 'general');

    o = s.taboption('general', form.ListValue, 'card_sample_rate', _('Sample rate'),
      _('Sample rate of all sound cards. 16000 or 48000 is recommended.'));
    [ '8000', '16000', '48000' ].forEach(function(r) {
      o.value(r, '%s Hz'.format(r));
    });
    o.default = '48000';
    o.rmempty = false;

    o = s.taboption('general', form.ListValue, 'card_channels', _('Channels'),
      _('Channels opened on the sound cards. Use 2 to run two radios on the left and right channel.'));
    o.value('', _('Default (2)'));
    o.value('1', '1');
    o.value('2', '2');

    o = s.taboption('general', form.Value, 'timestamp_format', _('Timestamp format'),
      _('strftime format of the log timestamps. <code>%c</code> is the locale default.'));
    o.value('%c');
    o.value('%Y-%m-%d %H:%M:%S');
    o.placeholder = _('Default (%c)');

    o = s.taboption('advanced', form.DynamicList, 'logics', _('Logics'),
      _('Leave empty to use the enabled logics, in the order of the section list on the SvxLink tab.'));
    uci.sections(common.CONFIG, 'logic').forEach(function(sec) {
      o.value(sec['.name']);
    });

    o = s.taboption('advanced', form.Value, 'logic_core_path', _('Logic core path'));
    o.placeholder = '/usr/lib/svxlink';

    o = s.taboption('advanced', form.Value, 'cfg_dir', _('Module config directory'),
      _('Leave empty: the modules come from the Modules tab. When set, svxlink also reads every ' +
        '<code>*.conf</code> in this directory, e.g. <code>/etc/svxlink/svxlink.d</code>, and ' +
        'settings there override the Modules tab.'));

    return common.render(m);
  }
});
