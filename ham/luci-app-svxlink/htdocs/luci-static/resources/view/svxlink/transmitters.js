'use strict';
'require view';
'require svxlink.common as common';

var PTT_TYPES = [
  [ 'NONE', _('None') ],
  [ 'Hidraw', _('HID (e.g. CM108)') ],
  [ 'SerialPin', _('Serial port pin') ],
  [ 'GPIOD', _('GPIO (gpiod)') ],
  [ 'GPIO', _('GPIO (sysfs, deprecated)') ],
  [ 'PTY', _('PTY (external script)') ],
  [ 'Dummy', _('Dummy') ]
];

var BLOCKS = [
  [ 'audio', _('Audio') ],
  [ 'ptt', _('PTT') ],
  [ 'ctcss', _('CTCSS') ],
  [ 'dtmf', _('DTMF') ]
];

var FIELDS = [
  // Audio
  { block: 'audio', name: 'TX_ID', title: _('TX id'),
    description: _('A single character identifying this transmitter in state events.'),
    validate: function(section_id, value) {
      if (value != null && value.length > 1)
        return _('Expecting a single character');
      return true;
    } },
  { block: 'audio', name: 'AUDIO_DEV', kind: 'audiodev' },
  { block: 'audio', name: 'AUDIO_DEV_KEEP_OPEN', title: _('Keep audio device open'), kind: 'bool', svxDefault: false,
    description: _('Keep the audio device open all the time, instead of opening it only when needed. ' +
      'Helps with some sound hardware.') },
  { block: 'audio', name: 'AUDIO_CHANNEL', title: _('Audio channel'),
    description: _('SvxLink can use the left and right channel as two mono channels.'),
    values: [ [ '0', _('0 (left)') ], [ '1', _('1 (right)') ] ] },
  { block: 'audio', name: 'LIMITER_THRESH', title: _('Limiter threshold'), datatype: 'float',
    description: _('dBFS.') },
  { block: 'audio', name: 'MASTER_GAIN', title: _('Master gain'), datatype: 'float',
    description: _('dB applied to all transmitted audio, if the sound card gain is not enough.') },
  { block: 'audio', name: 'PREEMPHASIS', title: _('Pre-emphasis'), kind: 'bool', svxDefault: false,
    description: _('Enable when modulating the FM modulator directly, e.g. through a 9k6 input.') },

  // PTT
  { block: 'ptt', name: 'PTT_TYPE', title: _('PTT type'),
    values: PTT_TYPES },
  { block: 'ptt', name: 'TX_DELAY', title: _('TX delay'), datatype: 'range(0,1000)',
    description: _('Milliseconds (0-1000) between PTT on and audio start.') },
  { block: 'ptt', name: 'PTT_HANGTIME', title: _('PTT hang time'), datatype: 'uinteger',
    description: _('Milliseconds the PTT stays on after the transmitter is ordered off.') },
  { block: 'ptt', name: 'TIMEOUT', title: _('TX timeout'), datatype: 'uinteger',
    description: _('Seconds before the transmitter is forced off. Empty: no timeout.') },

  { block: 'ptt', name: 'PTT_PORT', title: _('Serial port'), kind: 'serial',
    depends: { PTT_TYPE: 'SerialPin' } },
  { block: 'ptt', name: 'PTT_PIN', title: _('PTT pin'),
    description: _('Serial: RTS, DTR or both, e.g. <code>DTRRTS</code>; prefix with ! to invert. ' +
      'GPIO: e.g. <code>gpio3</code>.'),
    suggest: [ 'RTS', 'DTR', 'DTRRTS', '!RTS', '!DTR', '!DTR!RTS' ],
    depends: [ { PTT_TYPE: 'SerialPin' }, { PTT_TYPE: 'GPIO' } ] },
  { block: 'ptt', name: 'SERIAL_SET_PINS', title: _('Static serial pins'),
    description: _('Pins to keep set (or cleared with !), e.g. <code>RTS!DTR</code>.'),
    depends: { PTT_TYPE: 'SerialPin' } },

  { block: 'ptt', name: 'HID_DEVICE', kind: 'hiddev',
    description: _('hidraw device of the radio interface. The one on the same USB device as the sound card is usually right.'),
    depends: { PTT_TYPE: 'Hidraw' } },
  { block: 'ptt', name: 'HID_PTT_PIN', title: _('HID PTT pin'),
    description: _('GPIO1-GPIO4, prefix with ! to invert. Some cards lack GPIO3 and GPIO4.'),
    suggest: [ 'GPIO1', 'GPIO2', 'GPIO3', 'GPIO4', '!GPIO1', '!GPIO2', '!GPIO3', '!GPIO4' ],
    depends: { PTT_TYPE: 'Hidraw' } },

  { block: 'ptt', name: 'PTT_GPIOD_CHIP', title: _('GPIO chip'), kind: 'gpiochip',
    depends: { PTT_TYPE: 'GPIOD' } },
  { block: 'ptt', name: 'PTT_GPIOD_LINE', title: _('GPIO line'),
    description: _('Line number or name. Prefix with ! for active low.'),
    depends: { PTT_TYPE: 'GPIOD' } },

  { block: 'ptt', name: 'PTT_PTY', title: _('PTY path'),
    description: _('Path of the PTY symlink the external script uses.'),
    depends: { PTT_TYPE: 'PTY' } },

  // CTCSS
  { block: 'ctcss', name: 'CTCSS_FQ', title: _('CTCSS frequency'), datatype: 'ufloat',
    description: _('Hz. When it is sent is set with TX CTCSS on the logic.') },
  { block: 'ctcss', name: 'CTCSS_LEVEL', title: _('CTCSS level'), datatype: 'float',
    description: _('dBFS. 0 is the highest level.') },

  // DTMF
  { block: 'dtmf', name: 'DTMF_TONE_LENGTH', title: _('Tone length'), datatype: 'uinteger',
    description: _('Milliseconds per transmitted DTMF digit. Default 100.') },
  { block: 'dtmf', name: 'DTMF_TONE_SPACING', title: _('Tone spacing'), datatype: 'uinteger',
    description: _('Milliseconds between transmitted DTMF digits.') },
  { block: 'dtmf', name: 'DTMF_DIGIT_PWR', title: _('Digit power'), datatype: 'float',
    description: _('dB relative to a full scale sine wave. Default -15.') }
];

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    return common.page(data, {
      type: 'tx',
      title: _('Transmitters'),
      description: _('Transmitters are referenced by the logics. Only the Local type is supported for now.'),
      defaults: { TYPE: 'Local' },
      enabled: false,
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
