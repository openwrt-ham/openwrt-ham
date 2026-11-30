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
  { block: 'general', name: 'CARD_SAMPLE_RATE', title: _('Sample rate'),
    description: _('Sample rate of all sound cards. 16000 or 48000 is recommended.'),
    values: [ [ '8000', '8000 Hz' ], [ '16000', '16000 Hz' ], [ '48000', '48000 Hz' ] ] },
  { block: 'general', name: 'CARD_CHANNELS', title: _('Channels'),
    description: _('Channels opened on the sound cards. Use 2 to run two radios on the left and right channel.'),
    values: [ [ '', _('Default (2)') ], [ '1' ], [ '2' ] ] },
  { block: 'general', name: 'TIMESTAMP_FORMAT', title: _('Timestamp format'),
    description: _('strftime format of the log timestamps. <code>%c</code> is the locale default.'),
    suggest: [ '%c', '%Y-%m-%d %H:%M:%S' ], placeholder: _('Default (%c)') },

  // Advanced
  { block: 'advanced', name: 'LOGICS', title: _('Logics'), kind: 'dynlist', choices: logicChoices,
    description: _('The logics svxlink starts. The Enabled checkbox on the Logics tab edits this list too.') },
  { block: 'advanced', name: 'LOGIC_CORE_PATH', title: _('Logic core path'), placeholder: '/usr/lib/svxlink' }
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
      enabled: false,
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
