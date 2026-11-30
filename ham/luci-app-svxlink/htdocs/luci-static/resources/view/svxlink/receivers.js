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
  { block: 'audio', name: 'audio_dev', kind: 'audiodev' },
  { block: 'audio', name: 'audio_channel', title: _('Audio channel'),
    description: _('SvxLink can use the left and right channel as two mono channels.'),
    values: [ [ '0', _('0 (left)') ], [ '1', _('1 (right)') ] ], default: '0' },
  { block: 'audio', name: 'limiter_thresh', title: _('Limiter threshold'), datatype: 'float',
    description: _('dBFS. Keeps down the level of overmodulating stations.') },
  { block: 'audio', name: 'preamp', title: _('Preamplifier'), datatype: 'float',
    description: _('dB of extra gain, as a last resort if the input level is too low.') },
  { block: 'audio', name: 'deemphasis', title: _('De-emphasis'), kind: 'bool', svxDefault: false,
    description: _('Enable when taking audio directly from the discriminator.') },
  { block: 'audio', name: 'peak_meter', title: _('Peak meter'), kind: 'bool', svxDefault: false,
    description: _('Log a message when the input audio distorts. Useful when adjusting levels.') },

  // Squelch
  { block: 'squelch', name: 'sql_det', title: _('Squelch detector'),
    values: SQL_DETECTORS, default: 'VOX', required: true },
  { block: 'squelch', name: 'sql_start_delay', title: _('Start delay'), datatype: 'uinteger',
    description: _('Milliseconds after start-up before the squelch is used. Useful with VOX.') },
  { block: 'squelch', name: 'sql_delay', title: _('Open delay'), datatype: 'uinteger',
    description: _('Milliseconds to delay a squelch open indication.') },
  { block: 'squelch', name: 'sql_hangtime', title: _('Hang time'), datatype: 'uinteger',
    description: _('Milliseconds the squelch stays open after the detector closes.') },
  { block: 'squelch', name: 'sql_timeout', title: _('Timeout'), datatype: 'uinteger',
    description: _('Seconds before users are warned that they talk too long. Empty: no timeout.') },

  { block: 'squelch', name: 'vox_filter_depth', title: _('VOX filter depth'), datatype: 'uinteger',
    description: _('Milliseconds to average over. Smaller is quicker.'),
    depends: { sql_det: 'VOX' } },
  { block: 'squelch', name: 'vox_thresh', title: _('VOX threshold'), datatype: 'uinteger',
    description: _('Set as low as possible without false openings. Around 1000 is a good start.'),
    depends: { sql_det: 'VOX' } },

  { block: 'squelch', name: 'ctcss_mode', title: _('CTCSS mode'),
    description: _('Detection method, see svxlink.conf(5).'),
    values: [
      [ '', _('Default') ],
      [ '1', _('1: Neighbor bins') ],
      [ '2', _('2: Estimated SNR') ],
      [ '3', _('3: Estimated SNR + frequency estimation') ],
      [ '4', _('4: Overlap + estimated SNR + frequency estimation') ]
    ],
    depends: { sql_det: 'CTCSS' } },
  { block: 'squelch', name: 'ctcss_fq', title: _('CTCSS frequency'), datatype: 'ufloat',
    description: _('Hz, usually 67.0 to 254.1.'),
    depends: { sql_det: 'CTCSS' } },
  { block: 'squelch', name: 'ctcss_open_thresh', title: _('CTCSS open threshold'), datatype: 'float',
    description: _('Estimated SNR in dB.'),
    depends: { sql_det: 'CTCSS' } },
  { block: 'squelch', name: 'ctcss_close_thresh', title: _('CTCSS close threshold'), datatype: 'float',
    description: _('Estimated SNR in dB.'),
    depends: { sql_det: 'CTCSS' } },

  { block: 'squelch', name: 'serial_port', title: _('Serial port'), kind: 'serial',
    description: _('Serial port with the squelch (COS) input.'),
    depends: { sql_det: 'SERIAL' } },
  { block: 'squelch', name: 'serial_pin', title: _('Serial pin'),
    description: _('DCD, CTS, DSR or RI. Prefix with ! to invert.'),
    suggest: [ 'CTS', 'DCD', 'DSR', 'RI', '!CTS', '!DCD', '!DSR', '!RI' ],
    depends: { sql_det: 'SERIAL' } },

  { block: 'squelch', name: 'hid_device', kind: 'hiddev',
    description: _('hidraw device of the radio interface. The one on the same USB device as the sound card is usually right.'),
    depends: { sql_det: 'HIDRAW' } },
  { block: 'squelch', name: 'hid_sql_pin', title: _('HID squelch pin'),
    values: [ [ 'VOL_UP' ], [ 'VOL_DN' ], [ 'MUTE_PLAY' ], [ 'MUTE_REC' ] ],
    depends: { sql_det: 'HIDRAW' } },

  { block: 'squelch', name: 'sql_gpiod_chip', title: _('GPIO chip'), kind: 'gpiochip',
    depends: { sql_det: 'GPIOD' } },
  { block: 'squelch', name: 'sql_gpiod_line', title: _('GPIO line'),
    description: _('Line number or name. Prefix with ! for active low.'),
    depends: { sql_det: 'GPIOD' } },

  { block: 'squelch', name: 'gpio_sql_pin', title: _('GPIO pin'),
    description: _('E.g. <code>gpio4</code>. Prefix with ! to invert.'),
    depends: { sql_det: 'GPIO' } },

  { block: 'squelch', name: 'evdev_devname', title: _('Input device'),
    description: _('E.g. <code>/dev/input/by-id/...</code>. Use evtest to find it.'),
    depends: { sql_det: 'EVDEV' } },
  { block: 'squelch', name: 'evdev_open', title: _('Open event'),
    description: _('type,code,value, e.g. <code>1,163,1</code>.'),
    depends: { sql_det: 'EVDEV' } },
  { block: 'squelch', name: 'evdev_close', title: _('Close event'),
    description: _('type,code,value, e.g. <code>1,163,0</code>.'),
    depends: { sql_det: 'EVDEV' } },

  { block: 'squelch', name: 'pty_path', title: _('PTY path'), placeholder: '/tmp/rx1_sql',
    description: _('Path of the PTY symlink the external script uses.'),
    depends: { sql_det: 'PTY' } },

  { block: 'squelch', name: 'sql_siglev_open_thresh', title: _('Signal level open threshold'),
    datatype: 'float', depends: { sql_det: 'SIGLEV' } },
  { block: 'squelch', name: 'sql_siglev_close_thresh', title: _('Signal level close threshold'),
    datatype: 'float', depends: { sql_det: 'SIGLEV' } },

  // Signal level
  { block: 'siglev', name: 'siglev_det', title: _('Signal level detector'),
    description: _('Only needed for voting or the SIGLEV squelch.'),
    values: [ [ '', _('Default (NOISE)') ], [ 'NONE' ], [ 'NOISE' ], [ 'TONE' ], [ 'AFSK' ], [ 'SIM' ], [ 'CONST' ] ] },
  { block: 'siglev', name: 'siglev_slope', title: _('Slope'), datatype: 'float',
    description: _('See "Calibrating the signal level detector" in svxlink.conf(5).') },
  { block: 'siglev', name: 'siglev_offset', title: _('Offset'), datatype: 'float' },

  // DTMF
  { block: 'dtmf', name: 'dtmf_dec_type', title: _('DTMF decoder'), default: 'INTERNAL',
    values: [
      [ 'INTERNAL', _('Internal (software)') ],
      [ 'S54S', _('S54S hardware decoder') ],
      [ 'PTY', _('PTY (external script)') ]
    ] },
  { block: 'dtmf', name: 'dtmf_muting', title: _('Mute DTMF'), kind: 'bool',
    description: _('Mute the audio while DTMF digits are received.') },
  { block: 'dtmf', name: 'dtmf_hangtime', title: _('DTMF hang time'), datatype: 'uinteger',
    description: _('Milliseconds a digit is held after it disappears. Helps with weak signals.') },
  { block: 'dtmf', name: 'dtmf_serial', title: _('DTMF serial port'), kind: 'serial',
    description: _('Serial port of the hardware DTMF decoder.'),
    depends: { dtmf_dec_type: 'S54S' } },
  { block: 'dtmf', name: 'dtmf_pty', title: _('DTMF PTY path'), placeholder: '/tmp/rx1_dtmf',
    depends: { dtmf_dec_type: 'PTY' } }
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
      defaults: { type: 'Local' },
      enabled: true,
      blocks: BLOCKS,
      fields: FIELDS
    });
  }
});
