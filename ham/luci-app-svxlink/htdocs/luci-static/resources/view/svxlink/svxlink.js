'use strict';
'require view';
'require ui';
'require svxlink.common as common';
'require svxlink.general as generalPage';
'require svxlink.global as globalPage';
'require svxlink.logics as logicsPage';
'require svxlink.modules as modulesPage';
'require svxlink.receivers as receiversPage';
'require svxlink.transmitters as transmittersPage';

// One page with a tab for each part of the configuration, like
// Network -> DHCP. Each tab is its own form; Save & Apply saves them all.
var PAGES = [
  [ 'general', _('General'), generalPage ],
  [ 'global', _('Global'), globalPage ],
  [ 'logics', _('Logics'), logicsPage ],
  [ 'modules', _('Modules'), modulesPage ],
  [ 'receivers', _('Receivers'), receiversPage ],
  [ 'transmitters', _('Transmitters'), transmittersPage ]
];

return view.extend({
  load: function() {
    return common.load();
  },

  render: function(data) {
    return Promise.all(PAGES.map(function(p) {
      return p[2].render(data);
    })).then(function(contents) {
      var tabs = E('div', {}, contents.map(function(content, i) {
        return E('div', { 'data-tab': PAGES[i][0], 'data-tab-title': PAGES[i][1] }, content);
      }));
      // A fragment, like the package manager's view: the title must be a
      // direct child of #view for themes to draw it as the page's header.
      // Text in a .cbi-map-descr directly after the title joins that header.
      var page = E([], [ E('h2', {}, _('SvxLink')), tabs ]);

      ui.tabs.initTabGroup(tabs.childNodes);
      return page;
    });
  }
});
