// Tests the rpcd plugin luci.svxlink (root/usr/share/rpcd/ucode/svxlink.uc)
// by calling its methods directly.

'use strict';

let plugin = loadfile(ARGV[0])()['luci.svxlink'];
let failed = 0;

function check(name, got, expected) {
  if (sprintf('%J', got) != sprintf('%J', expected)) {
    warn(sprintf('FAIL %s:\n  got      %J\n  expected %J\n', name, got, expected));
    failed++;
  }
}

// Config as LuCI sends it: sections with '.type', options as strings/arrays
let config = {
  general: { '.type': 'svxlink', enabled: '1', section: [ 'GLOBAL', 'SimplexLogic', 'Rx1' ] },
  GLOBAL: { '.type': 'global', card_sample_rate: '48000' },
  SimplexLogic: { '.type': 'logic', type: 'Simplex', callsign: 'LA1ABC', modules: [ 'ModuleHelp', 'ModuleParrot' ] },
  Rx1: { '.type': 'rx', audio_dev: 'alsa:plughw:CARD=Device', note: 'say "hi"' },
  ModuleHelp: { '.type': 'module', name: 'Help', id: '0' },
  ModuleParrot: { '.type': 'module', name: 'Parrot', id: '1' }
};

check('preview', plugin.preview.call({ args: { config } }), {
  files: {
    'svxlink.conf': '# Generated from /etc/config/svxlink. Do not edit.\n' +
      '\n[GLOBAL]\nCARD_SAMPLE_RATE=48000\nLOGICS=SimplexLogic\n' +
      '\n[SimplexLogic]\nTYPE=Simplex\nCALLSIGN=LA1ABC\nMODULES=ModuleHelp,ModuleParrot\n' +
      '\n[Rx1]\nAUDIO_DEV=alsa:plughw:CARD=Device\nNOTE=say \\"hi\\"\n' +
      '\n[ModuleHelp]\nNAME=Help\nID=0\n' +
      '\n[ModuleParrot]\nNAME=Parrot\nID=1\n'
  }
});

check('preview error', plugin.preview.call({ args: { config: { general: { '.type': 'svxlink' } } } }),
  { error: 'general.section is empty' });

check('preview without config', plugin.preview.call({ args: {} }), { error: 'missing config' });

check('sysinfo keys', sort(keys(plugin.sysinfo.call({}))),
  [ 'cards', 'gpiochips', 'hidraw', 'languages', 'serial', 'sound_packages' ]);

// install_sounds / install_sounds_status (tests/run.sh sets up a fake
// voice archive and a temp state dir, if curl and bzip2 are available)
if (getenv('SVXLINK_TEST_INSTALL')) {
  check('install status before', plugin.install_sounds_status.call({}).state, 'none');

  let started = plugin.install_sounds.call({});
  check('install started', started.started, true);
  check('install again while running', plugin.install_sounds.call({}).started, false);

  let status;
  for (let i = 0; i < 30; i++) {
    status = plugin.install_sounds_status.call({});
    if (status.state != 'running')
      break;
    system('sleep 1');
  }

  check('install status after', [ status.state, status.code ], [ 'finished', 0 ]);
  check('install log', match(status.log, /Installed .*en_US-heather-16k/) != null, true);
}
else {
  print('install_sounds: curl or bzip2 missing, not tested\n');
}

if (failed)
  exit(1);

print('rpcd plugin luci.svxlink: ok\n');
