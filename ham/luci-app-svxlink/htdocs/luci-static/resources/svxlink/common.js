'use strict';
'require baseclass';
'require form';
'require fs';
'require rpc';
'require uci';
'require ui';

// Shared code for the luci-app-svxlink views:
//   'require svxlink.common as common'

var CONFIG = 'svxlink';
var GENERATOR = '/usr/libexec/svxlink-uci2conf';
var HWINFO = '/usr/libexec/svxlink-hwinfo';

var hardwarePromise = null;

// general.section: the sections the generator writes, in order
function enabledSections() {
  return L.toArray(uci.get(CONFIG, 'general', 'section'));
}

function setEnabled(section_id, enabled) {
  var list = enabledSections();
  var idx = list.indexOf(section_id);

  if (enabled && idx < 0)
    list.push(section_id);
  else if (!enabled && idx >= 0)
    list.splice(idx, 1);
  else
    return;

  if (uci.get(CONFIG, 'general') == null)
    uci.add(CONFIG, 'svxlink', 'general');

  if (list.length)
    uci.set(CONFIG, 'general', 'section', list);
  else
    uci.unset(CONFIG, 'general', 'section');
}

// Parse the tab separated output of svxlink-hwinfo
function parseHardware(stdout) {
  var hw = { cards: [], hidraw: [], serial: [], gpiochip: [] };

  (stdout || '').split('\n').forEach(function(line) {
    var f = line.split('\t');

    switch (f[0]) {
    case 'card':
      hw.cards.push({ number: f[1], id: f[2], description: f[3] || '' });
      break;
    case 'hidraw':
      hw.hidraw.push({ device: f[1], card: f[2] || '', description: f[3] || '' });
      break;
    case 'serial':
      hw.serial.push(f[1]);
      break;
    case 'gpiochip':
      hw.gpiochip.push(f[1]);
      break;
    }
  });

  return hw;
}

return baseclass.extend({
  CONFIG: CONFIG,

  // Load the UCI config and the hardware list. Use as the view's load().
  load: function() {
    return Promise.all([ uci.load(CONFIG), this.hardware() ]);
  },

  isManaged: function() {
    return uci.get(CONFIG, 'general', 'mode') == 'managed';
  },

  // Render a map. The page title goes above the tab row, and the
  // managed-mode tabs get a note on top when their settings are not in use.
  render: function(map, isGeneral) {
    var managed = this.isManaged();
    var tabmenu = document.querySelector('#tabmenu');

    if (tabmenu) {
      if (!document.querySelector('#svxlink-title'))
        tabmenu.parentNode.insertBefore(
          E('h2', { 'id': 'svxlink-title', 'name': 'content' }, _('SvxLink')), tabmenu);
    }
    else {
      // Theme without a tab row in the page template
      map.title = _('SvxLink');
    }

    return map.render().then(function(el) {
      if (!managed && !isGeneral)
        el.insertBefore(E('div', { 'class': 'alert-message notice' }, [
          _('SvxLink is in <em>manual</em> mode and uses <code>/etc/svxlink/svxlink.conf</code>. ' +
            'These settings are only used in <em>managed</em> mode, see the SvxLink tab.')
        ]), el.firstChild);
      return el;
    });
  },

  // Add a modal-only option (not shown as a grid column)
  opt: function(s, tab, cls, name, title, description) {
    var o = s.taboption(tab, cls, name, title, description);
    o.modalonly = true;
    return o;
  },

  // Set up a GridSection for one section type
  gridSection: function(m, type, title, description, modaltitle) {
    var s = m.section(form.GridSection, type, title, description);

    s.addremove = true;
    s.anonymous = false;
    s.nodescriptions = true;
    s.modaltitle = function(section_id) {
      return modaltitle + ' » ' + section_id;
    };

    // Deleting a section also removes it from general.section, so the
    // generator never refers to a missing section
    s.handleRemove = function(section_id, ev) {
      setEnabled(section_id, false);
      return form.GridSection.prototype.handleRemove.apply(this, arguments);
    };

    return s;
  },

  // "Enabled" checkbox backed by general.section instead of an option
  enabledOption: function(s, tab) {
    var o = s.taboption(tab, form.Flag, '_enabled', _('Enabled'),
      _('Write this section to the generated configuration. ' +
        'The order is set on the SvxLink tab.'));

    o.editable = true;
    o.rmempty = false;
    o.cfgvalue = function(section_id) {
      return enabledSections().indexOf(section_id) >= 0 ? '1' : '0';
    };
    o.write = function(section_id, value) {
      setEnabled(section_id, value == '1');
    };
    o.remove = function(section_id) {
      setEnabled(section_id, false);
    };

    return o;
  },

  // ListValue with the names of all sections of <type>
  sectionRefOption: function(s, tab, name, title, type, description) {
    var o = s.taboption(tab, form.ListValue, name, title, description);

    o.rmempty = false;
    o.load = function(section_id) {
      this.keylist = [];
      this.vallist = [];
      uci.sections(CONFIG, type).forEach(L.bind(function(sec) {
        this.value(sec['.name']);
      }, this));
      return form.ListValue.prototype.load.apply(this, arguments);
    };

    return o;
  },

  // svxlink boolean (0/1) where "not set" means svxlink's own default
  boolOption: function(s, tab, name, title, description, svxDefault) {
    var o = this.opt(s, tab, form.ListValue, name, title, description);

    o.value('', svxDefault != null
      ? _('Default (%s)').format(svxDefault ? _('yes') : _('no'))
      : _('Default'));
    o.value('1', _('Yes'));
    o.value('0', _('No'));

    return o;
  },

  validateCallsign: function(section_id, value) {
    if (value == null || value == '')
      return true;
    if (!/^[A-Za-z0-9]{3,}(-[A-Za-z0-9]+)?$/.test(value))
      return _('Expecting a callsign like LA1ABC or LA1ABC-1');
    return true;
  },

  // --- Hardware ------------------------------------------------------------

  hardware: function() {
    if (!hardwarePromise)
      hardwarePromise = fs.exec(HWINFO).then(function(res) {
        return parseHardware(res.code == 0 ? res.stdout : '');
      }).catch(function() {
        return parseHardware('');
      });

    return hardwarePromise;
  },

  // Audio device: ALSA cards by name, which is stable across reboots
  audioDevOption: function(s, tab, hw) {
    var o = s.taboption(tab, form.Value, 'audio_dev', _('Audio device'),
      _('ALSA device. <code>alsa:plughw:CARD=&lt;name&gt;</code> keeps working when the card ' +
        'numbers change. Any other svxlink audio device can be typed in.'));

    o.rmempty = false;
    hw.cards.forEach(function(card) {
      o.value('alsa:plughw:CARD=' + card.id,
        '%s (%s, card %s)'.format(card.id, card.description, card.number));
    });

    return o;
  },

  hidDeviceOption: function(s, tab, hw, description) {
    var o = this.opt(s, tab, form.Value, 'hid_device', _('HID device'), description);

    hw.hidraw.forEach(function(h) {
      o.value(h.device, h.card
        ? _('%s (sound card %s)').format(h.device, h.card)
        : '%s (%s)'.format(h.device, h.description || _('no sound card')));
    });

    return o;
  },

  serialOption: function(s, tab, hw, name, title, description) {
    var o = this.opt(s, tab, form.Value, name, title, description);

    hw.serial.forEach(function(dev) {
      o.value(dev);
    });

    return o;
  },

  gpiochipOption: function(s, tab, hw, name, title, description) {
    var o = this.opt(s, tab, form.Value, name, title, description);

    hw.gpiochip.forEach(function(dev) {
      o.value(dev);
    });

    return o;
  },

  // --- Preview -------------------------------------------------------------

  // Show the generated svxlink.conf, including the form's unsaved changes
  preview: function(map) {
    // Stage the form into the session, like the Save button does, so the
    // generator sees it. This also validates the form.
    return map.save(null, true).then(function() {
      return fs.exec(GENERATOR, [ '--session', rpc.getSessionID() ]);
    }).then(function(res) {
      var body;

      if (res.code == 0) {
        body = E('pre', { 'style': 'max-height: 60vh; overflow: auto' }, res.stdout || '');
      }
      else {
        body = E('div', { 'class': 'alert-message danger' }, [
          E('p', _('Generating the configuration failed with code %d.').format(res.code)),
          res.stderr ? E('pre', {}, res.stderr) : ''
        ]);
      }

      ui.showModal(_('Generated configuration'), [
        E('p', _('Generated from the current settings, including changes that are not applied yet.')),
        body,
        E('div', { 'class': 'right' }, [
          E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Close'))
        ])
      ]);
    }).catch(function(err) {
      ui.addNotification(null, E('p', _('Unable to preview the configuration: %s').format(err.message || err)));
    });
  }
});
