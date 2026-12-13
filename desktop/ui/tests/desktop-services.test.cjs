// Run from ui with node --test tests/desktop-services.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
function load(entry) {
  const build = buildSync({entryPoints: [entry], format:'cjs', bundle:true, write:false,
    platform:'node', alias:{'@':path.resolve('src')}});
  const mod = {exports:{}};
  new Function('module', 'require', build.outputFiles[0].text)(mod, require);
  return mod.exports;
}
const { healthyAlternative } = load('src/helpers/node-health.js');
const { resolveLanguage, labelFor } = load('src/helpers/language.js');
const labels = require('../src/helpers/translations.json');

test('General groups the text-only language selector with the other View controls', () => {
  const { parse } = require('@vue/compiler-sfc');
  const { descriptor, errors } = parse(fs.readFileSync('src/components/settings/settings-general.vue','utf8'));
  assert.deepEqual(errors, []);
  function elements(node) {
    return [node, ...(node.children || []).flatMap(elements)].filter(n => n.tag);
  }
  const attr = (node, name) => node.props.find(p => p.name === name)?.value?.content;
  const nodes = elements(descriptor.template.ast);
  const view = nodes.find(n => attr(n, 'class') === 'viewControls');
  const selects = elements(view).filter(n => n.tag === 'select');
  assert.deepEqual(selects.map(n => attr(n, 'id')), ['colorTheme', 'trayTheme', 'language']);
  const options = elements(selects[2]).filter(n => n.tag === 'option');
  assert.deepEqual(options.map(n => attr(n, 'value')), ['system', 'en', 'bn', 'zh', 'ru', 'ar']);
  assert.deepEqual(options.slice(1).map(n => n.children[0].content), ['English', 'বাংলা', '中文', 'Русский', 'العربية']);
});

test('Language detection and four translations per key', () => {
  for (const [key, translations] of Object.entries(labels)) {
    assert.equal(labelFor(key,'en'),key);
    for (const [i,code] of ['bn','zh','ru','ar'].entries()) {
      assert.ok(translations[i]?.trim(), key);
      assert.equal(labelFor(key,code), translations[i]);
      assert.equal(resolveLanguage('system',code+'-XX'),code);
    }
  }
  assert.equal(resolveLanguage('system','fr-FR'),'en');
  assert.equal(labelFor('Settings','ar',{ar:{Settings:'override'}}),'override');
});

for (const protocol of ['server','wg']) {
  test(protocol + ' failover honours tier, health, geography, port and manual selection', () => {
    const h = (n,premium=false) => ({host:'192.0.2.'+n, hostname:protocol+'-'+n+'.gw',is_premium:premium,ms:5*n});
    const city = (country,...hosts) => ({gateway:hosts[0].hostname,country_code:country,hosts});
    const a=h(1), b=h(2,true), c=h(3), d=h(4);
    const current=city('BD',a,b), other=city('SG',c), nearby=city('BD',d);
    const settings={serverEntry:current,serverEntryHostId:protocol+'-1'};
    const nodes=Object.fromEntries([a,b,c,d].map(host=>[host.hostname,{state:'online'}]));
    const choose=(paid=false) => healthyAlternative(settings,[current,other,nearby],nodes,paid,x=>x.ms,{type:0,port:1194})?.host;
    assert.equal(choose(),undefined);
    nodes[a.hostname].state='offline';
    assert.equal(choose(),d);
    assert.equal(choose(true),b);
    nodes[a.hostname].state='maintenance';
    assert.equal(choose(),d);
    nodes[d.hostname].state='unknown';
    assert.equal(choose(),c);
    c.ports=[{type:'TCP',port:443}];
    assert.equal(choose(),undefined);
    settings.ovpnAutoTransport=true;
    assert.equal(choose(),c);
    settings.isMultiHop=true;
    assert.equal(choose(true),undefined);
    settings.isMultiHop=false;
    nodes[a.hostname].state='unknown';
    assert.equal(choose(),undefined);
  });
}

function loadSettings(name, ipcSender) {
  const filename = 'src/components/settings/' + name + '.vue';
  const { descriptor, errors } = require('@vue/compiler-sfc').parse(fs.readFileSync(filename, 'utf8'));
  assert.deepEqual(errors, []);
  const { outputFiles } = buildSync({
    stdin: { contents: descriptor.script.content },
    platform: 'node', format: 'cjs', write: false,
  });
  const mod = { exports: {} };
  // Component imports are not needed to exercise the IPC methods.
  new Function('module', 'require', 'window', outputFiles[0].text)(mod, () => ({}), { ipcSender });
  return mod.exports.default;
}

test('WireGuard regeneration allows one pending request and clears busy state on both paths', async t => {
  const pending = [];
  const alerts = [];
  const connection = loadSettings('settings-connection', {
    WgRegenerateKeys: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
    showMessageBoxSync: options => alerts.push(options.type),
  });
  const vm = { ...connection.data(), ...connection.methods };
  assert.equal(vm.section, 'Protocol');
  const first = vm.onWgKeyRegenerate();
  assert.equal(vm.isProcessing, true);
  await vm.onWgKeyRegenerate();
  assert.equal(pending.length, 1);
  pending[0].resolve();
  await first;
  assert.equal(vm.isProcessing, false);
  t.mock.method(console, 'log', () => {});
  const retry = vm.onWgKeyRegenerate();
  pending[1].reject(new Error('simulated failure'));
  await retry;
  assert.equal(vm.isProcessing, false);
  assert.deepEqual(alerts, ['error']);
});

test('Connection check clears stale results on retry and recovers after failure', async () => {
  let calls = 0;
  const check = loadSettings('connection-check', {
    CheckWindowsConnectivity: async () => {
      if (++calls === 2) throw new Error('offline');
      return 'report ' + calls;
    },
  });
  const vm = { ...check.data(), ...check.methods };
  await vm.run();
  assert.equal(vm.report, 'report 1');
  await vm.run();
  assert.equal(vm.error, 'offline');
  assert.equal(vm.report, '');
  assert.equal(vm.checking, false);
  await vm.run();
  assert.equal(vm.report, 'report 3');
  assert.equal(vm.error, '');
});
