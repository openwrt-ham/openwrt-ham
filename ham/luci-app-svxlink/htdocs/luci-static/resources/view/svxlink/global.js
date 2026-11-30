'use strict';
'require view';
'require uci';
'require svxlink.common as common';

function logicChoices() {
  return uci.sections(common.CONFIG, 'logic').map(function(sec) {
    return [ sec['.name'] ];
  });
}

var BLOCKS = [
  [ 'general', _('General') ],
  [ 'advanced', _('Advanced') ]
];

var FIELDS = [
  // General
  { block: 'general', name: 'card_sample_rate', title: _('Sample rate'),
    description: _('Sample rate of all sound cards. 16000 or 48000 is recommended.'),
    values: [ [ '8000', '8000 Hz' ], [ '16000', '16000 Hz' ], [ '48000', '48000 Hz' ] ],
    default: '48000', required: true },
  { block: 'general', name: 'card_channels', title: _('Channels'),
    description: _('Channels opened on the sound cards. Use 2 to run two radios on the left and right channel.'),
    values: [ [ '', _('Default (2)') ], [ '1' ], [ '2' ] ] },
  { block: 'general', name: 'timestamp_format', title: _('Timestamp format'),
    description: _('strftime format of the log timestamps. <code>%c</code> is the locale default.'),
    suggest: [ '%c', '%Y-%m-%d %H:%M:%S' ], placeholder: _('Default (%c)') },

  // Advanced
  { block: 'advanced', name: 'logics', title: _('Logics'), kind: 'dynlist', choices: logicChoices,
    description: _('Leave empty to use the enabled logics, in the order of the section list on the SvxLink tab.') },
  { block: 'advanced', name: 'logic_core_path', title: _('Logic core path'), placeholder: '/usr/lib/svxlink' },
  { block: 'advanced', name: 'cfg_dir', title: _('Module config directory'),
    description: _('Leave empty: the modules come from the Modules tab. When set, svxlink also reads every ' +
      '<code>*.conf</code> in this directory, e.g. <code>/etc/svxlink/svxlink.d</code>, and ' +
      'settings there override the Modules tab.') }
];

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    return common.page(data, {
      section: 'GLOBAL',
      type: 'global',
      title: _('Global'),
      description: _('The <code>[GLOBAL]</code> section of svxlink.conf.'),
      enabled: true,
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
