'use strict';
'require view';
'require form';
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

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    var hw = data[1];
    var m, o;

    m = new form.Map(common.CONFIG);

    var top = common.instances(m, 'rx', {
      title: _('Receivers'),
      description: _('Receivers are referenced by the logics. Only the Local type is supported for now.'),
      enabled: true,
      defaults: { type: 'Local' },
      fields: function(s) {
        s.tab('audio', _('Audio'));
        s.tab('squelch', _('Squelch'));
        s.tab('siglev', _('Signal level'));
        s.tab('dtmf', _('DTMF'));

        // --- Audio ---

        common.audioDevOption(s, 'audio', hw);

        o = common.opt(s, 'audio', form.ListValue, 'audio_channel', _('Audio channel'),
          _('SvxLink can use the left and right channel as two mono channels.'));
        o.value('0', _('0 (left)'));
        o.value('1', _('1 (right)'));
        o.default = '0';

        o = common.opt(s, 'audio', form.Value, 'limiter_thresh', _('Limiter threshold'),
          _('dBFS. Keeps down the level of overmodulating stations.'));
        o.datatype = 'float';

        o = common.opt(s, 'audio', form.Value, 'preamp', _('Preamplifier'),
          _('dB of extra gain, as a last resort if the input level is too low.'));
        o.datatype = 'float';

        common.boolOption(s, 'audio', 'deemphasis', _('De-emphasis'),
          _('Enable when taking audio directly from the discriminator.'), false);

        common.boolOption(s, 'audio', 'peak_meter', _('Peak meter'),
          _('Log a message when the input audio distorts. Useful when adjusting levels.'), false);

        // --- Squelch ---

        o = s.taboption('squelch', form.ListValue, 'sql_det', _('Squelch detector'));
        SQL_DETECTORS.forEach(function(d) {
          o.value(d[0], d[1]);
        });
        o.default = 'VOX';
        o.rmempty = false;

        o = common.opt(s, 'squelch', form.Value, 'sql_start_delay', _('Start delay'),
          _('Milliseconds after start-up before the squelch is used. Useful with VOX.'));
        o.datatype = 'uinteger';

        o = common.opt(s, 'squelch', form.Value, 'sql_delay', _('Open delay'),
          _('Milliseconds to delay a squelch open indication.'));
        o.datatype = 'uinteger';

        o = common.opt(s, 'squelch', form.Value, 'sql_hangtime', _('Hang time'),
          _('Milliseconds the squelch stays open after the detector closes.'));
        o.datatype = 'uinteger';

        o = common.opt(s, 'squelch', form.Value, 'sql_timeout', _('Timeout'),
          _('Seconds before users are warned that they talk too long. Empty: no timeout.'));
        o.datatype = 'uinteger';

        // VOX
        o = common.opt(s, 'squelch', form.Value, 'vox_filter_depth', _('VOX filter depth'),
          _('Milliseconds to average over. Smaller is quicker.'));
        o.datatype = 'uinteger';
        o.depends('sql_det', 'VOX');

        o = common.opt(s, 'squelch', form.Value, 'vox_thresh', _('VOX threshold'),
          _('Set as low as possible without false openings. Around 1000 is a good start.'));
        o.datatype = 'uinteger';
        o.depends('sql_det', 'VOX');

        // CTCSS
        o = common.opt(s, 'squelch', form.ListValue, 'ctcss_mode', _('CTCSS mode'),
          _('Detection method, see svxlink.conf(5).'));
        o.value('', _('Default'));
        o.value('1', _('1: Neighbor bins'));
        o.value('2', _('2: Estimated SNR'));
        o.value('3', _('3: Estimated SNR + frequency estimation'));
        o.value('4', _('4: Overlap + estimated SNR + frequency estimation'));
        o.depends('sql_det', 'CTCSS');

        o = common.opt(s, 'squelch', form.Value, 'ctcss_fq', _('CTCSS frequency'),
          _('Hz, usually 67.0 to 254.1.'));
        o.datatype = 'ufloat';
        o.depends('sql_det', 'CTCSS');

        o = common.opt(s, 'squelch', form.Value, 'ctcss_open_thresh', _('CTCSS open threshold'),
          _('Estimated SNR in dB.'));
        o.datatype = 'float';
        o.depends('sql_det', 'CTCSS');

        o = common.opt(s, 'squelch', form.Value, 'ctcss_close_thresh', _('CTCSS close threshold'),
          _('Estimated SNR in dB.'));
        o.datatype = 'float';
        o.depends('sql_det', 'CTCSS');

        // SERIAL
        o = common.serialOption(s, 'squelch', hw, 'serial_port', _('Serial port'),
          _('Serial port with the squelch (COS) input.'));
        o.depends('sql_det', 'SERIAL');

        o = common.opt(s, 'squelch', form.Value, 'serial_pin', _('Serial pin'),
          _('DCD, CTS, DSR or RI. Prefix with ! to invert.'));
        [ 'CTS', 'DCD', 'DSR', 'RI', '!CTS', '!DCD', '!DSR', '!RI' ].forEach(function(p) {
          o.value(p);
        });
        o.depends('sql_det', 'SERIAL');

        // HIDRAW
        o = common.hidDeviceOption(s, 'squelch', hw,
          _('hidraw device of the radio interface. The one on the same USB device as the sound card is usually right.'));
        o.depends('sql_det', 'HIDRAW');

        o = common.opt(s, 'squelch', form.ListValue, 'hid_sql_pin', _('HID squelch pin'));
        [ 'VOL_UP', 'VOL_DN', 'MUTE_PLAY', 'MUTE_REC' ].forEach(function(p) {
          o.value(p);
        });
        o.depends('sql_det', 'HIDRAW');

        // GPIOD
        o = common.gpiochipOption(s, 'squelch', hw, 'sql_gpiod_chip', _('GPIO chip'));
        o.depends('sql_det', 'GPIOD');

        o = common.opt(s, 'squelch', form.Value, 'sql_gpiod_line', _('GPIO line'),
          _('Line number or name. Prefix with ! for active low.'));
        o.depends('sql_det', 'GPIOD');

        // GPIO (sysfs)
        o = common.opt(s, 'squelch', form.Value, 'gpio_sql_pin', _('GPIO pin'),
          _('E.g. <code>gpio4</code>. Prefix with ! to invert.'));
        o.depends('sql_det', 'GPIO');

        // EVDEV
        o = common.opt(s, 'squelch', form.Value, 'evdev_devname', _('Input device'),
          _('E.g. <code>/dev/input/by-id/...</code>. Use evtest to find it.'));
        o.depends('sql_det', 'EVDEV');

        o = common.opt(s, 'squelch', form.Value, 'evdev_open', _('Open event'),
          _('type,code,value, e.g. <code>1,163,1</code>.'));
        o.depends('sql_det', 'EVDEV');

        o = common.opt(s, 'squelch', form.Value, 'evdev_close', _('Close event'),
          _('type,code,value, e.g. <code>1,163,0</code>.'));
        o.depends('sql_det', 'EVDEV');

        // PTY
        o = common.opt(s, 'squelch', form.Value, 'pty_path', _('PTY path'),
          _('Path of the PTY symlink the external script uses.'));
        o.placeholder = '/tmp/rx1_sql';
        o.depends('sql_det', 'PTY');

        // SIGLEV
        o = common.opt(s, 'squelch', form.Value, 'sql_siglev_open_thresh', _('Signal level open threshold'));
        o.datatype = 'float';
        o.depends('sql_det', 'SIGLEV');

        o = common.opt(s, 'squelch', form.Value, 'sql_siglev_close_thresh', _('Signal level close threshold'));
        o.datatype = 'float';
        o.depends('sql_det', 'SIGLEV');

        // --- Signal level ---

        o = common.opt(s, 'siglev', form.ListValue, 'siglev_det', _('Signal level detector'),
          _('Only needed for voting or the SIGLEV squelch.'));
        o.value('', _('Default (NOISE)'));
        [ 'NONE', 'NOISE', 'TONE', 'AFSK', 'SIM', 'CONST' ].forEach(function(d) {
          o.value(d);
        });

        o = common.opt(s, 'siglev', form.Value, 'siglev_slope', _('Slope'),
          _('See "Calibrating the signal level detector" in svxlink.conf(5).'));
        o.datatype = 'float';

        o = common.opt(s, 'siglev', form.Value, 'siglev_offset', _('Offset'));
        o.datatype = 'float';

        // --- DTMF ---

        o = common.opt(s, 'dtmf', form.ListValue, 'dtmf_dec_type', _('DTMF decoder'));
        o.value('INTERNAL', _('Internal (software)'));
        o.value('S54S', _('S54S hardware decoder'));
        o.value('PTY', _('PTY (external script)'));
        o.default = 'INTERNAL';

        common.boolOption(s, 'dtmf', 'dtmf_muting', _('Mute DTMF'),
          _('Mute the audio while DTMF digits are received.'));

        o = common.opt(s, 'dtmf', form.Value, 'dtmf_hangtime', _('DTMF hang time'),
          _('Milliseconds a digit is held after it disappears. Helps with weak signals.'));
        o.datatype = 'uinteger';

        o = common.serialOption(s, 'dtmf', hw, 'dtmf_serial', _('DTMF serial port'),
          _('Serial port of the hardware DTMF decoder.'));
        o.depends('dtmf_dec_type', 'S54S');

        o = common.opt(s, 'dtmf', form.Value, 'dtmf_pty', _('DTMF PTY path'));
        o.placeholder = '/tmp/rx1_dtmf';
        o.depends('dtmf_dec_type', 'PTY');

      }
    });

    return common.render(m, false, top);
  }
});
