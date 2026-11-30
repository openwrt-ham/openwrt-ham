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
  { block: 'audio', name: 'tx_id', title: _('TX id'),
    description: _('A single character identifying this transmitter in state events.'),
    validate: function(section_id, value) {
      if (value != null && value.length > 1)
        return _('Expecting a single character');
      return true;
    } },
  { block: 'audio', name: 'audio_dev', kind: 'audiodev' },
  { block: 'audio', name: 'audio_channel', title: _('Audio channel'),
    description: _('SvxLink can use the left and right channel as two mono channels.'),
    values: [ [ '0', _('0 (left)') ], [ '1', _('1 (right)') ] ], default: '0' },
  { block: 'audio', name: 'limiter_thresh', title: _('Limiter threshold'), datatype: 'float',
    description: _('dBFS.') },
  { block: 'audio', name: 'master_gain', title: _('Master gain'), datatype: 'float',
    description: _('dB applied to all transmitted audio, if the sound card gain is not enough.') },
  { block: 'audio', name: 'preemphasis', title: _('Pre-emphasis'), kind: 'bool', svxDefault: false,
    description: _('Enable when modulating the FM modulator directly, e.g. through a 9k6 input.') },

  // PTT
  { block: 'ptt', name: 'ptt_type', title: _('PTT type'),
    values: PTT_TYPES, default: 'NONE', required: true },
  { block: 'ptt', name: 'tx_delay', title: _('TX delay'), datatype: 'range(0,1000)',
    description: _('Milliseconds (0-1000) between PTT on and audio start.') },
  { block: 'ptt', name: 'ptt_hangtime', title: _('PTT hang time'), datatype: 'uinteger',
    description: _('Milliseconds the PTT stays on after the transmitter is ordered off.') },
  { block: 'ptt', name: 'timeout', title: _('TX timeout'), datatype: 'uinteger',
    description: _('Seconds before the transmitter is forced off. Empty: no timeout.') },

  { block: 'ptt', name: 'ptt_port', title: _('Serial port'), kind: 'serial',
    depends: { ptt_type: 'SerialPin' } },
  { block: 'ptt', name: 'ptt_pin', title: _('PTT pin'),
    description: _('Serial: RTS, DTR or both, e.g. <code>DTRRTS</code>; prefix with ! to invert. ' +
      'GPIO: e.g. <code>gpio3</code>.'),
    suggest: [ 'RTS', 'DTR', 'DTRRTS', '!RTS', '!DTR', '!DTR!RTS' ],
    depends: [ { ptt_type: 'SerialPin' }, { ptt_type: 'GPIO' } ] },
  { block: 'ptt', name: 'serial_set_pins', title: _('Static serial pins'),
    description: _('Pins to keep set (or cleared with !), e.g. <code>RTS!DTR</code>.'),
    depends: { ptt_type: 'SerialPin' } },

  { block: 'ptt', name: 'hid_device', kind: 'hiddev',
    description: _('hidraw device of the radio interface. The one on the same USB device as the sound card is usually right.'),
    depends: { ptt_type: 'Hidraw' } },
  { block: 'ptt', name: 'hid_ptt_pin', title: _('HID PTT pin'),
    description: _('GPIO1-GPIO4, prefix with ! to invert. Some cards lack GPIO3 and GPIO4.'),
    suggest: [ 'GPIO1', 'GPIO2', 'GPIO3', 'GPIO4', '!GPIO1', '!GPIO2', '!GPIO3', '!GPIO4' ],
    depends: { ptt_type: 'Hidraw' } },

  { block: 'ptt', name: 'ptt_gpiod_chip', title: _('GPIO chip'), kind: 'gpiochip',
    depends: { ptt_type: 'GPIOD' } },
  { block: 'ptt', name: 'ptt_gpiod_line', title: _('GPIO line'),
    description: _('Line number or name. Prefix with ! for active low.'),
    depends: { ptt_type: 'GPIOD' } },

  { block: 'ptt', name: 'ptt_pty', title: _('PTY path'),
    description: _('Path of the PTY symlink the external script uses.'),
    depends: { ptt_type: 'PTY' } },

  // CTCSS
  { block: 'ctcss', name: 'ctcss_fq', title: _('CTCSS frequency'), datatype: 'ufloat',
    description: _('Hz. When it is sent is set with TX CTCSS on the logic.') },
  { block: 'ctcss', name: 'ctcss_level', title: _('CTCSS level'), datatype: 'float',
    description: _('dBFS. 0 is the highest level.') },

  // DTMF
  { block: 'dtmf', name: 'dtmf_tone_length', title: _('Tone length'), datatype: 'uinteger',
    description: _('Milliseconds per transmitted DTMF digit. Default 100.') },
  { block: 'dtmf', name: 'dtmf_tone_spacing', title: _('Tone spacing'), datatype: 'uinteger',
    description: _('Milliseconds between transmitted DTMF digits.') },
  { block: 'dtmf', name: 'dtmf_digit_pwr', title: _('Digit power'), datatype: 'float',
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
      defaults: { type: 'Local' },
      enabled: true,
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
