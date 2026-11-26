'use strict';
'require view';
'require form';
'require fs';
'require rpc';
'require ui';

var GENERATOR = '/usr/libexec/svxlink-uci2conf';

// Show the generated svxlink.conf, including the form's unsaved changes
function showPreview(map) {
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

return view.extend({
  render: function() {
    var m, s, o;

    m = new form.Map('svxlink', _('SvxLink'),
      _('Configuration of the SvxLink amateur radio repeater software.'));

    s = m.section(form.NamedSection, 'general', 'svxlink', _('General'));

    o = s.option(form.Flag, 'enabled', _('Enabled'));
    o.rmempty = false;

    o = s.option(form.ListValue, 'mode', _('Configuration mode'),
      _('<em>Manual</em>: use <code>/etc/svxlink/svxlink.conf</code> as is. ' +
        '<em>Managed</em>: generate <code>/var/etc/svxlink/svxlink.conf</code> from these settings.'));
    o.value('manual', _('Manual'));
    o.value('managed', _('Managed'));
    o.default = 'manual';
    o.rmempty = false;

    o = s.option(form.Button, '_preview', _('Generated configuration'),
      _('Shows the configuration managed mode would generate from the current settings. ' +
        'Pending changes are saved, but not applied.'));
    o.inputtitle = _('Preview');
    o.inputstyle = 'action';
    o.onclick = function() {
      return showPreview(m);
    };

    o = s.option(form.Value, 'spool_dir', _('Spool directory'),
      _('Persistent storage for voice mail and QSO recordings, e.g. on a USB disk. ' +
        '<code>/var/spool/svxlink</code> becomes a link to it. ' +
        'Leave empty to keep them in RAM; they are lost on reboot.'));
    o.validate = function(section_id, value) {
      if (value != '' && !/^\/[^\s]*$/.test(value))
        return _('Expecting an absolute path without spaces');
      return true;
    };
    o.placeholder = _('RAM (/var/spool/svxlink)');

    s = m.section(form.NamedSection, 'SimplexLogic', 'logic', _('Simplex logic'));

    o = s.option(form.Value, 'callsign', _('Callsign'));
    o.rmempty = false;
    o.placeholder = 'MYCALL';
    o.validate = function(section_id, value) {
      if (!/^[A-Za-z0-9]{3,}(-[A-Za-z0-9]+)?$/.test(value))
        return _('Expecting a callsign like LA1ABC or LA1ABC-1');
      return true;
    };
    o.write = function(section_id, value) {
      return form.Value.prototype.write.call(this, section_id, value.toUpperCase());
    };

    return m.render();
  }
});
