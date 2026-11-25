'use strict';
'require view';
'require form';

return view.extend({
	render: function() {
		var m, s, o;

		m = new form.Map('svxlink', _('SvxLink'),
			_('Configuration of the SvxLink amateur radio repeater software.'));

		s = m.section(form.NamedSection, 'general', 'svxlink');

		o = s.option(form.Flag, 'enabled', _('Enabled'));
		o.rmempty = false;

		o = s.option(form.Value, 'callsign', _('Callsign'),
			_('Your callsign. Written to <code>CALLSIGN</code> in each logic listed in <code>[GLOBAL] LOGICS</code> of <code>/etc/svxlink/svxlink.conf</code>.'));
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
