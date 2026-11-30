'use strict';
'require baseclass';
'require form';
'require rpc';
'require uci';
'require ui';

// Shared code for the luci-app-svxlink views:
//   'require svxlink.common as common'

var CONFIG = 'svxlink';

// rpcd plugin luci.svxlink, /usr/share/rpcd/ucode/svxlink.uc
var callPreview = rpc.declare({
  object: 'luci.svxlink',
  method: 'preview',
  params: [ 'config' ]
});

var callSysinfo = rpc.declare({
  object: 'luci.svxlink',
  method: 'sysinfo'
});

var callInstallSounds = rpc.declare({
  object: 'luci.svxlink',
  method: 'install_sounds'
});

var callInstallSoundsStatus = rpc.declare({
  object: 'luci.svxlink',
  method: 'install_sounds_status'
});

var hardwarePromise = null;

// One instance (UCI section) as a tab of a tabbed map. LuCI names map tabs
// after the section type, so all instances would share one tab; this names
// the tab after the instance instead.
var InstanceSection = form.NamedSection.extend({
  render: function() {
    var section = this.section;
    // A function, so the title is up to date when the map re-renders,
    // e.g. after saving
    var title = (typeof(this.tabtitle) == 'function' ? this.tabtitle() : this.tabtitle) || section;

    return form.NamedSection.prototype.render.apply(this, arguments).then(function(el) {
      el.setAttribute('data-tab', section);
      el.setAttribute('data-tab-title', title);
      return el;
    });
  }
});

// The svxlink config as LuCI currently has it, including changes that are
// not saved yet: { <section name>: { '.type': ..., <option>: <value> } }.
// Values are read with uci.get(), which also honours deleted options.
function currentConfig() {
  var config = {};

  uci.sections(CONFIG).forEach(function(s) {
    var name = s['.name'];
    var section = { '.type': s['.type'] };

    Object.keys(s).forEach(function(opt) {
      if (opt.charAt(0) == '.')
        return;

      var value = uci.get(CONFIG, name, opt);
      if (value != null)
        section[opt] = value;
    });

    config[name] = section;
  });

  return config;
}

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

// Normalize the reply of luci.svxlink sysinfo (svxlink-sysinfo -j). Missing
// lists become empty, so the views can use them unconditionally.
function parseSysinfo(reply) {
  var info = L.isObject(reply) ? reply : {};

  [ 'cards', 'hidraw', 'serial', 'gpiochips', 'languages', 'sound_packages' ].forEach(function(k) {
    if (!Array.isArray(info[k]))
      info[k] = [];
  });

  return info;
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
  // Render a map. The page title goes above the tab row. The elements in
  // <top> and the manual mode note go above the map, outside of it, so they
  // survive the map re-rendering itself after saving.
  render: function(map, isGeneral, top) {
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

    return map.render().then(function(mapEl) {
      return E('div', { 'class': 'svxlink-page' }, [
        // Themes that draw a line between rows skip it on the last row, but
        // count rows hidden by depends(). Skip it when no visible row follows.
        E('style', {}, '.svxlink-page .cbi-value:not(:has(~ .cbi-value:not(.hidden))) { border-bottom: 0 }'),
        (!managed && !isGeneral) ? E('div', { 'class': 'alert-message notice' }, [
          _('SvxLink is in <em>manual</em> mode and uses <code>/etc/svxlink/svxlink.conf</code>. ' +
            'These settings are only used in <em>managed</em> mode, see the SvxLink tab.')
        ]) : '',
        top || '',
        mapEl
      ]);
    });
  },

  // Add an option.
  //
  // retain: keep the value when the option is hidden by depends(), e.g.
  // the serial port settings while the squelch detector is VOX. The config
  // can contain settings from before, and switching back must not lose them.
  opt: function(s, tab, cls, name, title, description) {
    var o = s.taboption(tab, cls, name, title, description);
    o.retain = true;
    return o;
  },

  // A page with one tab per instance (UCI section) of <type>. Returns the
  // top part of the page (title, description, adding instances), to pass to
  // render(). Options:
  //
  //   title, description  Of the page
  //   enabled             The instances can be enabled in general.section;
  //                       disabled ones are marked in their tab title
  //   defaults            Options set on new instances, e.g. { type: 'Local' }.
  //                       A default "type" is shown read-only, it decides
  //                       which form is shown.
  //   iniFields(s, sid)   Adds fields to the first block, "Ini Section"
  //   fields(s, sid)      Adds the fields of instance <sid>. <s> works like a
  //                       section with tabs: s.tab(name, title) starts a block
  //                       with a heading, s.taboption(block, ...) adds to it.
  //
  // The first block, "Ini Section", has the type, Enabled (with opts.enabled),
  // opts.iniFields and the Delete button.
  instances: function(m, type, opts) {
    var self = this;

    m.tabbed = true;

    uci.sections(CONFIG, type).forEach(function(sec) {
      var sid = sec['.name'];
      var s = m.section(InstanceSection, sid, type);
      var blocks = {};
      var o;

      s.addremove = false;
      s.tabtitle = function() {
        return (opts.enabled && enabledSections().indexOf(sid) < 0)
          ? _('%s (disabled)').format(sid) : sid;
      };

      var blockSection = {
        section: sid,
        tab: function(name, title) {
          var b = s.option(form.SectionValue, '_block_' + name, form.NamedSection, sid, type, title);
          b.subsection.addremove = false;
          blocks[name] = b.subsection;
        },
        taboption: function(block, cls, name, title, description) {
          return blocks[block].option(cls, name, title, description);
        }
      };

      blockSection.tab('_ini', _('Ini Section'));

      if (opts.defaults && opts.defaults.type != null)
        blockSection.taboption('_ini', form.DummyValue, 'type', _('Type'));

      if (opts.enabled)
        self.enabledOption(blockSection, '_ini');

      if (opts.iniFields)
        opts.iniFields(blockSection, sid);

      o = blockSection.taboption('_ini', form.Button, '_delete', _('Delete'),
        _('Removes %s from the configuration.').format(sid));
      o.inputtitle = _('Delete %s').format(sid);
      o.inputstyle = 'remove';
      o.onclick = function() {
        return self.deleteInstance(m, sid);
      };

      opts.fields(blockSection, sid);
    });

    return E('div', { 'class': 'cbi-section' }, [
      opts.title ? E('h3', {}, opts.title) : '',
      opts.description ? E('div', { 'class': 'cbi-section-descr' }, opts.description) : '',
      this.renderAddInstance(m, type, opts.defaults || {})
    ]);
  },

  renderAddInstance: function(m, type, defaults) {
    var input = E('input', {
      'type': 'text',
      'class': 'cbi-input-text',
      'placeholder': _('Name of the new section')
    });

    var add = function() {
      var name = input.value.trim();

      if (!/^[A-Za-z0-9_]+$/.test(name)) {
        ui.addNotification(null, E('p', _('Invalid name, use letters, digits and _ only.')));
        return;
      }
      if (uci.get(CONFIG, name) != null) {
        ui.addNotification(null, E('p', _('A section named %s already exists.').format(name)));
        return;
      }

      // Keep the form's unsaved changes, then add the section. The page is
      // reloaded to get a tab for it; LuCI keeps the unsaved changes.
      return m.save(null, true).then(function() {
        uci.add(CONFIG, type, name);
        Object.keys(defaults).forEach(function(k) {
          uci.set(CONFIG, name, k, defaults[k]);
        });
        return uci.save();
      }).then(function() {
        window.location.reload();
      });
    };

    return E('div', { 'class': 'cbi-section-create' }, [
      input, ' ',
      E('button', {
        'class': 'cbi-button cbi-button-add',
        'click': ui.createHandlerFn(this, add)
      }, _('Add'))
    ]);
  },

  deleteInstance: function(m, sid) {
    ui.showModal(_('Delete %s').format(sid), [
      E('p', _('Remove %s from the configuration? The change is applied with Save & Apply.').format(sid)),
      E('div', { 'class': 'right' }, [
        E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')), ' ',
        E('button', {
          'class': 'btn cbi-button-negative important',
          'click': ui.createHandlerFn(this, function() {
            return m.save(null, true).then(function() {
              // Also remove it from general.section, so the generator never
              // refers to a missing section
              setEnabled(sid, false);
              uci.remove(CONFIG, sid);
              return uci.save();
            }).then(function() {
              ui.hideModal();
              window.location.reload();
            });
          })
        }, _('Delete'))
      ])
    ]);
  },

  // "Enabled" checkbox backed by general.section instead of an option
  enabledOption: function(s, tab) {
    var o = s.taboption(tab, form.Flag, '_enabled', _('Enabled'),
      _('Write this section to the generated configuration. ' +
        'The order is set on the SvxLink tab.'));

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
      hardwarePromise = callSysinfo().then(function(res) {
        return parseSysinfo(res);
      }).catch(function() {
        return parseSysinfo(null);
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
        : '%s (%s)'.format(h.device, h.usb || _('no sound card')));
    });

    return o;
  },

  // Language: the installed sound languages (directories and links in
  // /usr/share/svxlink/sounds). Other values can be typed in.
  languageOption: function(s, tab, hw, name, description, placeholder) {
    var o = this.opt(s, tab, form.Value, name, _('Language'),
      (description ? description + ' ' : '') + (hw.languages.length
        ? _('The installed languages are listed.')
        : _('No sounds are installed, see Install on the SvxLink tab.')));

    hw.languages.forEach(function(l) {
      o.value(l.name, l.target ? '%s (%s)'.format(l.name, l.target) : l.name);
    });

    // svxlink's default when not set
    o.placeholder = placeholder;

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

    hw.gpiochips.forEach(function(dev) {
      o.value(dev);
    });

    return o;
  },

  // --- Detected hardware ---------------------------------------------------

  // Show svxlink-sysinfo in a modal. Fetches fresh data, not the cached
  // hardware() result, so newly plugged devices show up.
  showSysinfo: function() {
    return callSysinfo().then(function(reply) {
      var info = parseSysinfo(reply);

      function table(headers, rows) {
        if (!rows.length)
          return E('p', {}, E('em', {}, _('None')));

        return E('table', { 'class': 'table' }, [
          E('tr', { 'class': 'tr table-titles' }, headers.map(function(h) {
            return E('th', { 'class': 'th' }, h);
          }))
        ].concat(rows.map(function(row) {
          return E('tr', { 'class': 'tr' }, row.map(function(cell) {
            return E('td', { 'class': 'td' }, [ document.createTextNode(cell || '') ]);
          }));
        })));
      }

      ui.showModal(_('Detected hardware'), [
        E('h4', {}, _('Sound cards')),
        table([ _('Number'), _('Name'), _('Description') ], info.cards.map(function(c) {
          return [ String(c.number), c.id, c.description ];
        })),
        E('h4', {}, _('HID devices')),
        table([ _('Device'), _('Sound card'), _('USB device') ], info.hidraw.map(function(h) {
          return [ h.device, h.card || _('none'), h.usb || _('none') ];
        })),
        E('h4', {}, _('Serial ports')),
        table([ _('Device') ], info.serial.map(function(d) { return [ d ]; })),
        E('h4', {}, _('GPIO chips')),
        table([ _('Device') ], info.gpiochips.map(function(d) { return [ d ]; })),
        E('h4', {}, _('Sound languages')),
        table([ _('Language'), _('Voice') ], info.languages.map(function(l) {
          return [ l.name, l.target || '' ];
        })),
        E('h4', {}, _('Sound packages')),
        table([ _('Package') ], info.sound_packages.map(function(p) { return [ p ]; })),
        E('div', { 'class': 'right' }, [
          E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Close'))
        ])
      ]);
    }).catch(function(err) {
      ui.addNotification(null, E('p', _('Unable to get the hardware list: %s').format(err.message || err)));
    });
  },

  // --- Sound installation --------------------------------------------------

  // Ask, then start svxlink-install-sounds in the background and follow its
  // log until it finishes
  installSounds: function() {
    var self = this;

    ui.showModal(_('Install sounds'), [
      E('p', _('Downloads the en_US "heather" voice from GitHub and installs it into ' +
        '<code>/usr/share/svxlink/sounds</code> as the en_US language. ' +
        'It takes about 20 MB of flash and needs the <code>curl</code> and ' +
        '<code>bzip2</code> packages. An existing installation is replaced.')),
      E('div', { 'class': 'right' }, [
        E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Cancel')), ' ',
        E('button', {
          'class': 'btn cbi-button-action important',
          'click': ui.createHandlerFn(self, 'startInstallSounds')
        }, _('Install'))
      ])
    ]);
  },

  startInstallSounds: function() {
    var self = this;

    return callInstallSounds().then(function(res) {
      if (!res || !res.started) {
        ui.showModal(_('Install sounds'), [
          E('div', { 'class': 'alert-message danger' }, [
            E('p', _('Unable to start the installation:')),
            E('pre', {}, [ document.createTextNode((res && res.message) || _('no reply')) ])
          ]),
          E('div', { 'class': 'right' }, [
            E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Close'))
          ])
        ]);
        return;
      }

      self.followInstallSounds();
    });
  },

  followInstallSounds: function() {
    var state = E('p', { 'class': 'spinning' }, _('Installing…'));
    var log = E('pre', { 'style': 'max-height: 40vh; overflow: auto' });
    var close = E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Close'));
    var dialog = ui.showModal(_('Install sounds'), [
      state,
      log,
      E('div', { 'class': 'right' }, [ close ])
    ]);

    function poll() {
      // Stop when the dialog was closed. LuCI reuses the modal element and
      // only hides it, so check that it's open and still shows our log.
      if (!document.body.classList.contains('modal-overlay-active') || !dialog.contains(log))
        return;

      callInstallSoundsStatus().then(function(res) {
        log.textContent = (res && res.log) || '';
        log.scrollTop = log.scrollHeight;

        if (res && res.state == 'running') {
          window.setTimeout(poll, 2000);
          return;
        }

        state.classList.remove('spinning');
        if (res && res.state == 'finished' && res.code == 0) {
          state.textContent = _('The sounds are installed. Reload the page to see the new language.');
          // The language lists come from sysinfo
          hardwarePromise = null;
        }
        else {
          state.textContent = _('The installation failed, see the log.');
          state.classList.add('alert-message', 'danger');
        }
      }).catch(function(err) {
        state.classList.remove('spinning');
        state.textContent = _('Unable to get the installation status: %s').format(err.message || err);
      });
    }

    poll();
  },

  // --- Preview -------------------------------------------------------------

  // Show the generated svxlink.conf, including the form's unsaved changes
  preview: function(map) {
    // Move the form's values into LuCI's in-memory UCI state, without
    // saving them to the session. This also validates the form.
    return map.parse().then(function() {
      return callPreview(currentConfig());
    }).then(function(res) {
      var body;

      if (res && res.files) {
        body = Object.keys(res.files).map(function(name) {
          return E('div', {}, [
            E('h4', {}, name),
            E('pre', { 'style': 'max-height: 60vh; overflow: auto' }, [ document.createTextNode(res.files[name]) ])
          ]);
        });
      }
      else {
        body = E('div', { 'class': 'alert-message danger' }, [
          E('p', _('Generating the configuration failed:')),
          E('pre', {}, [ document.createTextNode((res && res.error) || _('no reply')) ])
        ]);
      }

      ui.showModal(_('Generated configuration'), [
        E('p', _('Generated from the current settings, including changes that are not saved yet.')),
        E('div', {}, body),
        E('div', { 'class': 'right' }, [
          E('button', { 'class': 'btn', 'click': ui.hideModal }, _('Close'))
        ])
      ]);
    }).catch(function(err) {
      ui.addNotification(null, E('p', _('Unable to preview the configuration: %s').format(err.message || err)));
    });
  }
});
