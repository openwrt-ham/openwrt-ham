'use strict';
'require view';
'require form';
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

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    var hw = data[1];
    var m, o;

    m = new form.Map(common.CONFIG);

    var top = common.instances(m, 'tx', {
      title: _('Transmitters'),
      description: _('Transmitters are referenced by the logics. Only the Local type is supported for now.'),
      enabled: true,
      defaults: { type: 'Local' },
      fields: function(s) {
        s.tab('audio', _('Audio'));
        s.tab('ptt', _('PTT'));
        s.tab('ctcss', _('CTCSS'));
        s.tab('dtmf', _('DTMF'));

        // --- Audio ---

        o = common.opt(s, 'audio', form.Value, 'tx_id', _('TX id'),
          _('A single character identifying this transmitter in state events.'));
        o.validate = function(section_id, value) {
          if (value != null && value.length > 1)
            return _('Expecting a single character');
          return true;
        };

        common.audioDevOption(s, 'audio', hw);

        o = common.opt(s, 'audio', form.ListValue, 'audio_channel', _('Audio channel'),
          _('SvxLink can use the left and right channel as two mono channels.'));
        o.value('0', _('0 (left)'));
        o.value('1', _('1 (right)'));
        o.default = '0';

        o = common.opt(s, 'audio', form.Value, 'limiter_thresh', _('Limiter threshold'),
          _('dBFS.'));
        o.datatype = 'float';

        o = common.opt(s, 'audio', form.Value, 'master_gain', _('Master gain'),
          _('dB applied to all transmitted audio, if the sound card gain is not enough.'));
        o.datatype = 'float';

        common.boolOption(s, 'audio', 'preemphasis', _('Pre-emphasis'),
          _('Enable when modulating the FM modulator directly, e.g. through a 9k6 input.'), false);

        // --- PTT ---

        o = s.taboption('ptt', form.ListValue, 'ptt_type', _('PTT type'));
        PTT_TYPES.forEach(function(t) {
          o.value(t[0], t[1]);
        });
        o.default = 'NONE';
        o.rmempty = false;

        o = common.opt(s, 'ptt', form.Value, 'tx_delay', _('TX delay'),
          _('Milliseconds (0-1000) between PTT on and audio start.'));
        o.datatype = 'range(0,1000)';

        o = common.opt(s, 'ptt', form.Value, 'ptt_hangtime', _('PTT hang time'),
          _('Milliseconds the PTT stays on after the transmitter is ordered off.'));
        o.datatype = 'uinteger';

        o = common.opt(s, 'ptt', form.Value, 'timeout', _('TX timeout'),
          _('Seconds before the transmitter is forced off. Empty: no timeout.'));
        o.datatype = 'uinteger';

        // SerialPin
        o = common.serialOption(s, 'ptt', hw, 'ptt_port', _('Serial port'));
        o.depends('ptt_type', 'SerialPin');

        o = common.opt(s, 'ptt', form.Value, 'ptt_pin', _('PTT pin'),
          _('Serial: RTS, DTR or both, e.g. <code>DTRRTS</code>; prefix with ! to invert. ' +
            'GPIO: e.g. <code>gpio3</code>.'));
        [ 'RTS', 'DTR', 'DTRRTS', '!RTS', '!DTR', '!DTR!RTS' ].forEach(function(p) {
          o.value(p);
        });
        o.depends('ptt_type', 'SerialPin');
        o.depends('ptt_type', 'GPIO');

        o = common.opt(s, 'ptt', form.Value, 'serial_set_pins', _('Static serial pins'),
          _('Pins to keep set (or cleared with !), e.g. <code>RTS!DTR</code>.'));
        o.depends('ptt_type', 'SerialPin');

        // Hidraw
        o = common.hidDeviceOption(s, 'ptt', hw,
          _('hidraw device of the radio interface. The one on the same USB device as the sound card is usually right.'));
        o.depends('ptt_type', 'Hidraw');

        o = common.opt(s, 'ptt', form.Value, 'hid_ptt_pin', _('HID PTT pin'),
          _('GPIO1-GPIO4, prefix with ! to invert. Some cards lack GPIO3 and GPIO4.'));
        [ 'GPIO1', 'GPIO2', 'GPIO3', 'GPIO4', '!GPIO1', '!GPIO2', '!GPIO3', '!GPIO4' ].forEach(function(p) {
          o.value(p);
        });
        o.depends('ptt_type', 'Hidraw');

        // GPIOD
        o = common.gpiochipOption(s, 'ptt', hw, 'ptt_gpiod_chip', _('GPIO chip'));
        o.depends('ptt_type', 'GPIOD');

        o = common.opt(s, 'ptt', form.Value, 'ptt_gpiod_line', _('GPIO line'),
          _('Line number or name. Prefix with ! for active low.'));
        o.depends('ptt_type', 'GPIOD');

        // PTY
        o = common.opt(s, 'ptt', form.Value, 'ptt_pty', _('PTY path'),
          _('Path of the PTY symlink the external script uses.'));
        o.depends('ptt_type', 'PTY');

        // --- CTCSS ---

        o = common.opt(s, 'ctcss', form.Value, 'ctcss_fq', _('CTCSS frequency'),
          _('Hz. When it is sent is set with TX CTCSS on the logic.'));
        o.datatype = 'ufloat';

        o = common.opt(s, 'ctcss', form.Value, 'ctcss_level', _('CTCSS level'),
          _('dBFS. 0 is the highest level.'));
        o.datatype = 'float';

        // --- DTMF ---

        o = common.opt(s, 'dtmf', form.Value, 'dtmf_tone_length', _('Tone length'),
          _('Milliseconds per transmitted DTMF digit. Default 100.'));
        o.datatype = 'uinteger';

        o = common.opt(s, 'dtmf', form.Value, 'dtmf_tone_spacing', _('Tone spacing'),
          _('Milliseconds between transmitted DTMF digits.'));
        o.datatype = 'uinteger';

        o = common.opt(s, 'dtmf', form.Value, 'dtmf_digit_pwr', _('Digit power'),
          _('dB relative to a full scale sine wave. Default -15.'));
        o.datatype = 'float';

      }
    });

    return common.render(m, false, top);
  }
});
