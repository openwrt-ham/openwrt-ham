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
    // .index: the generator writes the sections in UCI order
    var section = { '.type': s['.type'], '.index': s['.index'] };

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

// The INI section name of a UCI section
function iniName(section_id) {
  return uci.get(CONFIG, section_id, 'ini_section') || section_id;
}

// A svxlink list option (LOGICS, MODULES): a UCI list, or a comma separated
// option
function getList(section_id, option) {
  var value = uci.get(CONFIG, section_id, option);

  if (value == null)
    return [];
  if (Array.isArray(value))
    return value.slice();
  return String(value).split(',').map(function(v) { return v.trim(); })
    .filter(function(v) { return v != ''; });
}

function setList(section_id, option, list) {
  if (list.length)
    uci.set(CONFIG, section_id, option, list);
  else
    uci.unset(CONFIG, section_id, option);
}

// Add or remove <value> in a list option
function setInList(section_id, option, value, present) {
  var list = getList(section_id, option);
  var idx = list.indexOf(value);

  if (present && idx < 0)
    list.push(value);
  else if (!present && idx >= 0)
    list.splice(idx, 1);
  else
    return;

  setList(section_id, option, list);
}

// A logic is enabled when GLOBAL.LOGICS lists it, like in svxlink.conf
function isEnabled(section_id) {
  return getList('GLOBAL', 'LOGICS').indexOf(iniName(section_id)) >= 0;
}

function setEnabled(section_id, enabled) {
  if (uci.get(CONFIG, 'GLOBAL') == null)
    uci.add(CONFIG, 'global', 'GLOBAL');

  setInList('GLOBAL', 'LOGICS', iniName(section_id), enabled);
}

// Remove all references to a section that is deleted: GLOBAL.LOGICS and
// the logics' MODULES
// A drop-down can only show values among its choices; any other value would
// show as the first choice and be replaced on save. Add the current value
// as a choice, so it's shown and kept.
function keepCurrentValue(o) {
  var load = o.load;

  o.load = function(section_id) {
    var result = load.apply(this, arguments);
    var value = uci.get(CONFIG, section_id, this.option);

    if (value != null && this.keylist.indexOf(value) < 0)
      this.value(value);

    return result;
  };
}

function removeReferences(section_id) {
  var name = iniName(section_id);

  if (uci.get(CONFIG, 'GLOBAL') != null)
    setInList('GLOBAL', 'LOGICS', name, false);

  uci.sections(CONFIG, 'logic').forEach(function(s) {
    setInList(s['.name'], 'MODULES', name, false);
  });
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

  // --- Pages built from field lists ----------------------------------------
  //
  // page(data, p) builds a whole page. data is the view's load() result.
  //
  //   type          UCI section type
  //   section       Optional: a single section (e.g. 'GLOBAL') instead of one
  //                 tab per instance of <type>, without Add and Delete
  //   title, description
  //   defaults      Options set on new instances, e.g. { type: 'Local' }. A
  //                 default "type" is shown read-only in "Ini Section"; it
  //                 decides which form is shown.
  //   enabled       Show Enabled (logics: listed in GLOBAL.LOGICS)
  //   typeOption    The option that holds an instance's type, default 'TYPE'.
  //                 Modules use 'NAME'.
  //   types         Instance types to choose from when adding:
  //                 [ [ value, label, defaults ], ... ]. Without it, the only
  //                 type is defaults.type. '' is a type without a value.
  //   namePrefix    Name of a new instance when none is given: prefix + type,
  //                 e.g. 'Module' gives ModuleEchoLink
  //   blocks        [ [ key, heading ], ... ] in order, after "Ini Section"
  //   fields        Field definitions, see field(). block 'ini' puts a field
  //                 into "Ini Section". "for" limits a field to instances of
  //                 the listed types; '*' means any type except ''.
  //
  // "Ini Section" always has: type, Enabled, the 'ini' fields, Delete.
  page: function(data, p) {
    var self = this;
    var hw = data[1];
    var m = new form.Map(CONFIG);
    var typeOption = p.typeOption || 'TYPE';

    // The fields for an instance of the given type
    var fieldsFor = function(sid, ini) {
      var type = (sid != null ? uci.get(CONFIG, sid, typeOption) : null) || '';

      return p.fields.filter(function(f) {
        if ((f.block == 'ini') != ini)
          return false;
        if (!f.for)
          return true;
        return f.for.indexOf(type) >= 0 || (type != '' && f.for.indexOf('*') >= 0);
      });
    };

    var opts = {
      title: p.title,
      description: p.description,
      enabled: p.enabled,
      defaults: p.defaults,
      typeOption: typeOption,
      namePrefix: p.namePrefix,
      types: p.types || (p.defaults && p.defaults.type != null
        ? [ [ p.defaults.type, p.defaults.type, p.defaults ] ] : null),
      fields: function(s, sid) {
        var fields = fieldsFor(sid, false);

        // Only blocks with fields for this instance get a heading
        (p.blocks || []).forEach(function(b) {
          if (fields.some(function(f) { return f.block == b[0]; }))
            s.tab(b[0], b[1]);
        });
        fields.forEach(function(f) {
          self.field(s, f, hw);
        });
      },
      iniFields: function(s, sid) {
        fieldsFor(sid, true).forEach(function(f) {
          self.field(s, f, hw);
        });
      }
    };

    var top = p.section
      ? this.single(m, p.section, p.type, opts)
      : this.instances(m, p.type, opts);

    return this.render(m, false, top);
  },

  // field(s, f, hw): add one field definition to a block section. f:
  //
  //   name, title, description, block
  //   datatype      LuCI datatype, e.g. 'uinteger', 'float', 'range(0,1000)'
  //   values        Fixed choices [ [ value, label ], ... ] (drop-down);
  //                 [ '', _('Default') ] for "not set"
  //   suggest       Suggestions, other values can be typed: [ value, ... ]
  //                 or [ [ value, label ], ... ]
  //   choices       Function returning [ [ value, label ], ... ], evaluated
  //                 when the form loads (e.g. the module sections)
  //   placeholder
  //   depends       { option: value, ... } (all), or an array of those (any)
  //   kind          'bool' (+ svxDefault: true/false if verified), 'textarea',
  //                 'password', 'dynlist', 'ref' (+ ref: section type),
  //                 'callsign', 'language', 'audiodev', 'hiddev', 'serial',
  //                 'gpiochip'
  //   validate, write   Functions, for special cases
  field: function(s, f, hw) {
    var block = f.block;
    var o;

    switch (f.kind) {
    case 'bool':
      o = this.boolOption(s, block, f.name, f.title, f.description, f.svxDefault);
      break;
    case 'textarea':
      o = this.opt(s, block, form.TextValue, f.name, f.title, f.description);
      break;
    case 'password':
      o = this.opt(s, block, form.Value, f.name, f.title, f.description);
      o.password = true;
      break;
    case 'dynlist':
      o = this.opt(s, block, form.DynamicList, f.name, f.title, f.description);
      break;
    case 'ref':
      o = this.sectionRefOption(s, block, f.name, f.title, f.ref, f.description);
      break;
    case 'callsign':
      o = this.callsignOption(s, block, f.name, f.title, f.description);
      break;
    case 'language':
      o = this.languageOption(s, block, hw, f.name, f.description, f.placeholder);
      break;
    case 'audiodev':
      o = this.audioDevOption(s, block, hw);
      break;
    case 'hiddev':
      o = this.hidDeviceOption(s, block, hw, f.description);
      break;
    case 'serial':
      o = this.serialOption(s, block, hw, f.name, f.title, f.description);
      break;
    case 'gpiochip':
      o = this.gpiochipOption(s, block, hw, f.name, f.title, f.description);
      break;
    default:
      o = this.opt(s, block, f.values ? form.ListValue : form.Value, f.name, f.title, f.description);
    }

    // A drop-down shows a missing option as "Not set", and choosing it
    // removes the option. Without it, LuCI would write the first choice.
    if (f.values && !f.values.some(function(v) { return v[0] == ''; }))
      o.value('', _('Not set'));

    (f.values || []).forEach(function(v) {
      o.value(v[0], v[1]);
    });

    (f.suggest || []).forEach(function(v) {
      if (Array.isArray(v))
        o.value(v[0], v[1]);
      else
        o.value(v);
    });

    if (f.choices) {
      var load = o.load;
      o.load = function(section_id) {
        this.keylist = [];
        this.vallist = [];
        f.choices().forEach(L.bind(function(c) {
          this.value(c[0], c[1]);
        }, this));
        return load.apply(this, arguments);
      };
    }

    if (f.datatype)
      o.datatype = f.datatype;
    if (f.placeholder != null && f.kind != 'language')
      o.placeholder = f.placeholder;
    if (f.validate)
      o.validate = f.validate;
    if (f.write)
      o.write = f.write;

    var deps = f.depends ? (Array.isArray(f.depends) ? f.depends : [ f.depends ]) : [];
    deps.forEach(function(d) {
      o.depends(d);
    });

    o.retain = true;

    if (o instanceof form.ListValue)
      keepCurrentValue(o);

    return o;
  },

  // One section with blocks. <cls> is the section class, <deletable> adds
  // the Delete button. See page() for opts.
  buildSection: function(m, cls, sid, type, opts, deletable) {
    var self = this;
    var s = m.section(cls, sid, type);
    var blocks = {};
    var o;

    s.addremove = false;

    // Works like a section with tabs: tab() starts a block with a heading,
    // taboption() adds to a block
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

    blockSection.tab('ini', _('Ini Section'));

    // The type is read-only: it decides which form is shown
    if (opts.types) {
      o = blockSection.taboption('ini', form.DummyValue, opts.typeOption, _('Type'));
      o.cfgvalue = function(section_id) {
        var value = uci.get(CONFIG, section_id, opts.typeOption) || '';
        var type = opts.types.filter(function(t) { return t[0] == value; })[0];
        return type ? type[1] : value;
      };
    }

    if (opts.enabled)
      self.enabledOption(blockSection, 'ini');

    if (opts.iniFields)
      opts.iniFields(blockSection, sid);

    if (deletable) {
      o = blockSection.taboption('ini', form.Button, '_delete', _('Delete'),
        _('Removes %s from the configuration.').format(sid));
      o.inputtitle = _('Delete %s').format(sid);
      o.inputstyle = 'remove';
      o.onclick = function() {
        return self.deleteInstance(m, sid);
      };
    }

    opts.fields(blockSection, sid);

    return s;
  },

  // One tab per instance of <type>. Returns the top part of the page (title,
  // description, adding instances) for render().
  instances: function(m, type, opts) {
    var self = this;

    m.tabbed = true;

    uci.sections(CONFIG, type).forEach(function(sec) {
      var sid = sec['.name'];
      var s = self.buildSection(m, InstanceSection, sid, type, opts, true);

      s.tabtitle = function() {
        return (opts.enabled && !isEnabled(sid))
          ? _('%s (disabled)').format(sid) : sid;
      };
    });

    return E('div', { 'class': 'cbi-section' }, [
      opts.title ? E('h3', {}, opts.title) : '',
      opts.description ? E('div', { 'class': 'cbi-section-descr' }, opts.description) : '',
      this.renderAddInstance(m, type, opts)
    ]);
  },

  // A single section, e.g. GLOBAL. Returns the top part of the page.
  single: function(m, sid, type, opts) {
    this.buildSection(m, form.NamedSection, sid, type, opts, false);

    return E('div', { 'class': 'cbi-section' }, [
      opts.title ? E('h3', {}, opts.title) : '',
      opts.description ? E('div', { 'class': 'cbi-section-descr' }, opts.description) : ''
    ]);
  },

  // The Add row: a name and, with several types, the type of the new
  // instance. A new instance gets the type's defaults. Without a name, the
  // name is the type's name prefix + its value, e.g. ModuleEchoLink.
  renderAddInstance: function(m, type, opts) {
    var types = opts.types || [ [ '', '', opts.defaults || {} ] ];
    var input = E('input', {
      'type': 'text',
      'class': 'cbi-input-text',
      'placeholder': opts.namePrefix != null
        ? _('Name, default %s<type>').format(opts.namePrefix) : _('Name of the new section')
    });
    var select = E('select', { 'class': 'cbi-input-select' }, types.map(function(t, i) {
      return E('option', { 'value': i }, t[1]);
    }));

    var add = function() {
      var t = types[+select.value] || types[0];
      var defaults = Object.assign({}, t[2] || {});
      var name = input.value.trim();

      if (t[0] != '')
        defaults[opts.typeOption] = t[0];

      if (name == '' && opts.namePrefix != null && t[0] != '')
        name = opts.namePrefix + t[0];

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

    var children = [ input, ' ' ];

    if (types.length > 1)
      children.push(select, ' ');

    children.push(E('button', {
      'class': 'cbi-button cbi-button-add',
      'click': ui.createHandlerFn(this, add)
    }, _('Add')));

    return E('div', { 'class': 'cbi-section-create' }, children);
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
              // Also remove it from GLOBAL.LOGICS and the logics' MODULES,
              // so nothing refers to a missing section
              removeReferences(sid);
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

  // "Enabled" checkbox of a logic: listed in GLOBAL.LOGICS
  enabledOption: function(s, tab) {
    var o = s.taboption(tab, form.Flag, '_enabled', _('Enabled'),
      _('Start this logic: it is listed in LOGICS in the GLOBAL section.'));

    o.rmempty = false;
    o.cfgvalue = function(section_id) {
      return isEnabled(section_id) ? '1' : '0';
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

    o.load = function(section_id) {
      this.keylist = [];
      this.vallist = [];
      this.value('', _('Not set'));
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

  // Callsign: validated, and written in upper case
  callsignOption: function(s, tab, name, title, description) {
    var o = this.opt(s, tab, form.Value, name, title || _('Callsign'), description);

    o.placeholder = 'MYCALL';
    o.validate = this.validateCallsign;
    o.write = function(section_id, value) {
      return form.Value.prototype.write.call(this, section_id, value.toUpperCase());
    };

    return o;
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
    var o = s.taboption(tab, form.Value, 'AUDIO_DEV', _('Audio device'),
      _('ALSA device. <code>alsa:plughw:CARD=&lt;name&gt;</code> keeps working when the card ' +
        'numbers change. Any other svxlink audio device can be typed in.'));

    hw.cards.forEach(function(card) {
      o.value('alsa:plughw:CARD=' + card.id,
        '%s (%s, card %s)'.format(card.id, card.description, card.number));
    });

    return o;
  },

  hidDeviceOption: function(s, tab, hw, description) {
    var o = this.opt(s, tab, form.Value, 'HID_DEVICE', _('HID device'), description);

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
