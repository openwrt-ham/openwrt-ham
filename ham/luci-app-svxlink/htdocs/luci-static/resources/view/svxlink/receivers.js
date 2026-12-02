'use strict';
'require view';
'require svxlink.common as common';

var SQL_DETECTORS = [
  [ 'VOX', _('VOX (audio level)') ],
  [ 'CTCSS', _('CTCSS tone') ],
  [ 'SERIAL', _('Serial port pin') ],
  [ 'HIDRAW', _('HID (e.g. CM108)') ],
  [ 'GPIOD', _('GPIO (gpiod)') ],
  [ 'GPIO', _('GPIO (sysfs, deprecated)') ],
  [ 'EVDEV', _('Input event device') ],
  [ 'PTY', _('PTY (external script)') ],
  [ 'SIGLEV', _('Signal level') ],
  [ 'COMBINE', _('Combination') ]
];

var BLOCKS = [
  [ 'audio', _('Audio') ],
  [ 'squelch', _('Squelch') ],
  [ 'siglev', _('Signal level') ],
  [ 'dtmf', _('DTMF') ]
];

var FIELDS = [
  // Audio
  { block: 'audio', name: 'AUDIO_DEV', kind: 'audiodev' },
  { block: 'audio', name: 'AUDIO_DEV_KEEP_OPEN', title: _('Keep audio device open'), kind: 'bool', svxDefault: false,
    description: _('Keep the audio device open all the time, instead of opening it only when needed. ' +
      'Helps with some sound hardware.') },
  { block: 'audio', name: 'AUDIO_CHANNEL', title: _('Audio channel'),
    description: _('SvxLink can use the left and right channel as two mono channels.'),
    values: [ [ '0', _('0 (left)') ], [ '1', _('1 (right)') ] ] },
  { block: 'audio', name: 'LIMITER_THRESH', title: _('Limiter threshold'), datatype: 'float',
    description: _('dBFS. Keeps down the level of overmodulating stations.') },
  { block: 'audio', name: 'PREAMP', title: _('Preamplifier'), datatype: 'float',
    description: _('dB of extra gain, as a last resort if the input level is too low.') },
  { block: 'audio', name: 'DEEMPHASIS', title: _('De-emphasis'), kind: 'bool', svxDefault: false,
    description: _('Enable when taking audio directly from the discriminator.') },
  { block: 'audio', name: 'PEAK_METER', title: _('Peak meter'), kind: 'bool', svxDefault: false,
    description: _('Log a message when the input audio distorts. Useful when adjusting levels.') },

  // Squelch
  { block: 'squelch', name: 'SQL_DET', title: _('Squelch detector'),
    values: SQL_DETECTORS },
  { block: 'squelch', name: 'SQL_START_DELAY', title: _('Start delay'), datatype: 'uinteger',
    description: _('Milliseconds after start-up before the squelch is used. Useful with VOX.') },
  { block: 'squelch', name: 'SQL_DELAY', title: _('Open delay'), datatype: 'uinteger',
    description: _('Milliseconds to delay a squelch open indication.') },
  { block: 'squelch', name: 'SQL_HANGTIME', title: _('Hang time'), datatype: 'uinteger',
    description: _('Milliseconds the squelch stays open after the detector closes.') },
  { block: 'squelch', name: 'SQL_TIMEOUT', title: _('Timeout'), datatype: 'uinteger',
    description: _('Seconds before users are warned that they talk too long. Empty: no timeout.') },

  { block: 'squelch', name: 'VOX_FILTER_DEPTH', title: _('VOX filter depth'), datatype: 'uinteger',
    description: _('Milliseconds to average over. Smaller is quicker.'),
    depends: { SQL_DET: 'VOX' } },
  { block: 'squelch', name: 'VOX_THRESH', title: _('VOX threshold'), datatype: 'uinteger',
    description: _('Set as low as possible without false openings. Around 1000 is a good start.'),
    depends: { SQL_DET: 'VOX' } },

  { block: 'squelch', name: 'CTCSS_MODE', title: _('CTCSS mode'),
    description: _('Detection method, see svxlink.conf(5).'),
    values: [
      [ '', _('Default') ],
      [ '1', _('1: Neighbor bins') ],
      [ '2', _('2: Estimated SNR') ],
      [ '3', _('3: Estimated SNR + frequency estimation') ],
      [ '4', _('4: Overlap + estimated SNR + frequency estimation') ]
    ],
    depends: { SQL_DET: 'CTCSS' } },
  { block: 'squelch', name: 'CTCSS_FQ', title: _('CTCSS frequency'), datatype: 'ufloat',
    description: _('Hz, usually 67.0 to 254.1.'),
    depends: { SQL_DET: 'CTCSS' } },
  { block: 'squelch', name: 'CTCSS_OPEN_THRESH', title: _('CTCSS open threshold'), datatype: 'float',
    description: _('Estimated SNR in dB.'),
    depends: { SQL_DET: 'CTCSS' } },
  { block: 'squelch', name: 'CTCSS_CLOSE_THRESH', title: _('CTCSS close threshold'), datatype: 'float',
    description: _('Estimated SNR in dB.'),
    depends: { SQL_DET: 'CTCSS' } },

  { block: 'squelch', name: 'SERIAL_PORT', title: _('Serial port'), kind: 'serial',
    description: _('Serial port with the squelch (COS) input.'),
    depends: { SQL_DET: 'SERIAL' } },
  { block: 'squelch', name: 'SERIAL_PIN', title: _('Serial pin'),
    description: _('DCD, CTS, DSR or RI. Prefix with ! to invert.'),
    suggest: [ 'CTS', 'DCD', 'DSR', 'RI', '!CTS', '!DCD', '!DSR', '!RI' ],
    depends: { SQL_DET: 'SERIAL' } },

  { block: 'squelch', name: 'HID_DEVICE', kind: 'hiddev',
    description: _('hidraw device of the radio interface. The one on the same USB device as the sound card is usually right.'),
    depends: { SQL_DET: 'HIDRAW' } },
  { block: 'squelch', name: 'HID_SQL_PIN', title: _('HID squelch pin'),
    values: [ [ 'VOL_UP' ], [ 'VOL_DN' ], [ 'MUTE_PLAY' ], [ 'MUTE_REC' ] ],
    depends: { SQL_DET: 'HIDRAW' } },

  { block: 'squelch', name: 'SQL_GPIOD_CHIP', title: _('GPIO chip'), kind: 'gpiochip',
    depends: { SQL_DET: 'GPIOD' } },
  { block: 'squelch', name: 'SQL_GPIOD_LINE', title: _('GPIO line'),
    description: _('Line number or name. Prefix with ! for active low.'),
    depends: { SQL_DET: 'GPIOD' } },

  { block: 'squelch', name: 'GPIO_SQL_PIN', title: _('GPIO pin'),
    description: _('E.g. <code>gpio4</code>. Prefix with ! to invert.'),
    depends: { SQL_DET: 'GPIO' } },

  { block: 'squelch', name: 'EVDEV_DEVNAME', title: _('Input device'),
    description: _('E.g. <code>/dev/input/by-id/...</code>. Use evtest to find it.'),
    depends: { SQL_DET: 'EVDEV' } },
  { block: 'squelch', name: 'EVDEV_OPEN', title: _('Open event'),
    description: _('type,code,value, e.g. <code>1,163,1</code>.'),
    depends: { SQL_DET: 'EVDEV' } },
  { block: 'squelch', name: 'EVDEV_CLOSE', title: _('Close event'),
    description: _('type,code,value, e.g. <code>1,163,0</code>.'),
    depends: { SQL_DET: 'EVDEV' } },

  { block: 'squelch', name: 'PTY_PATH', title: _('PTY path'), placeholder: '/tmp/rx1_sql',
    description: _('Path of the PTY symlink the external script uses.'),
    depends: { SQL_DET: 'PTY' } },

  { block: 'squelch', name: 'SQL_SIGLEV_OPEN_THRESH', title: _('Signal level open threshold'),
    datatype: 'float', depends: { SQL_DET: 'SIGLEV' } },
  { block: 'squelch', name: 'SQL_SIGLEV_CLOSE_THRESH', title: _('Signal level close threshold'),
    datatype: 'float', depends: { SQL_DET: 'SIGLEV' } },

  // Signal level
  { block: 'siglev', name: 'SIGLEV_DET', title: _('Signal level detector'),
    description: _('Only needed for voting or the SIGLEV squelch.'),
    values: [ [ '', _('Default (NOISE)') ], [ 'NONE' ], [ 'NOISE' ], [ 'TONE' ], [ 'AFSK' ], [ 'SIM' ], [ 'CONST' ] ] },
  { block: 'siglev', name: 'SIGLEV_SLOPE', title: _('Slope'), datatype: 'float',
    description: _('See "Calibrating the signal level detector" in svxlink.conf(5).') },
  { block: 'siglev', name: 'SIGLEV_OFFSET', title: _('Offset'), datatype: 'float' },

  // DTMF
  { block: 'dtmf', name: 'DTMF_DEC_TYPE', title: _('DTMF decoder'),
    values: [
      [ 'INTERNAL', _('Internal (software)') ],
      [ 'S54S', _('S54S hardware decoder') ],
      [ 'PTY', _('PTY (external script)') ]
    ] },
  { block: 'dtmf', name: 'DTMF_MUTING', title: _('Mute DTMF'), kind: 'bool',
    description: _('Mute the audio while DTMF digits are received.') },
  { block: 'dtmf', name: 'DTMF_HANGTIME', title: _('DTMF hang time'), datatype: 'uinteger',
    description: _('Milliseconds a digit is held after it disappears. Helps with weak signals.') },
  { block: 'dtmf', name: 'DTMF_SERIAL', title: _('DTMF serial port'), kind: 'serial',
    description: _('Serial port of the hardware DTMF decoder.'),
    depends: { DTMF_DEC_TYPE: 'S54S' } },
  { block: 'dtmf', name: 'DTMF_PTY', title: _('DTMF PTY path'), placeholder: '/tmp/rx1_dtmf',
    depends: { DTMF_DEC_TYPE: 'PTY' } }
];

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    return common.page(data, {
      type: 'rx',
      title: _('Receivers'),
      description: _('Receivers are referenced by the logics. Only the Local type is supported for now.'),
      defaults: { TYPE: 'Local' },
      enabled: false,
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
