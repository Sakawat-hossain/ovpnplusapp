// Run from ui with node --test tests/windows-audit.test.cjs. All IPC is simulated.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { transformSync } = require('esbuild');
const { parse } = require('@vue/compiler-sfc');
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

function load(file, imports = {}, ipcSender = {}, fetch = undefined) {
  let source = fs.readFileSync('src/' + file, 'utf8');
  if (file.endsWith('.vue')) source = parse(source).descriptor.script.content;
  const { code } = transformSync(source, {format:'cjs'});
  const mod = { exports: {} };
  new Function('module','require','window','crypto','fetch',code)(mod, name => imports[name] || {},
    { ipcSender }, require('node:crypto'), fetch);
  return mod.exports;
}
function view(file, sender, imports, extras = {}) {
  const c = load(file, imports, sender).default;
  return { ...c.data?.(), ...c.methods, $t: s => s, ...extras };
}
const settings = name => 'components/settings/' + name + '.vue';
const types = load('store/types.js');

test('Unhealthy, failed, paused and changed tunnels must lose exit verification', () => {
  const { mutations: m, getters: g } = load('store/module-vpn-state.js', { './types': types }).default;
  const state = {};
  const info = { VpnType:1, ClientIP:'10.0.0.1', ServerIP:'192.0.2.1', TimeSecFrom1970:1 };
  const pass = { dns:true, https:true, exitVerified:true };
  const verified = expected => assert.equal(g.isExitVerified(state), expected);
  m.connectionInfo(state, info);
  m.directHealth(state, pass);
  verified(true);
  m.tunnelIsUnhealthy(state, true);
  m.connectionInfo(state, { ...info });
  assert.equal(g.isConnectionUnhealthy(state), true);
  m.directHealth(state, pass);
  verified(false);
  m.tunnelIsUnhealthy(state, false);
  verified(false);
  m.directHealth(state, { ...pass, failed:true });
  verified(false);
  m.directHealth(state, { ...pass, exitVerified:false });
  verified(false);
  m.directHealth(state, pass);
  verified(true);
  m.connectionInfo(state, { ...info, IsPaused:true });
  m.connectionInfo(state, info);
  verified(false);
  m.directHealth(state, pass);
  m.splitTunnelling(state, { IsEnabled:true });
  m.splitTunnelling(state, { IsEnabled:false });
  verified(false);
  m.directHealth(state, pass);
  m.connectionInfo(state, { ...info, ServerIP:'192.0.2.2' });
  verified(false);
  m.connectionInfo(state, { ...info, IsPaused:true, TunnelIsUnhealthy:true });
  m.connectionInfo(state, { ...info, IsPaused:false, TunnelIsUnhealthy:true });
  m.directHealth(state, pass);
  verified(false);
  m.tunnelIsUnhealthy(state, false);
  verified(false);
  m.directHealth(state, pass);
  verified(true);
});

for (const dns of [true,false]) {
  const title = dns ? 'DNS' : 'Firewall';
  test(title + ' blocks navigation on rejected save, concurrent edits and duplicate submissions', async () => {
    const calls = [];
    const ipc = { showMessageBoxSync(){}, showMessageBox(){},
      [dns ? 'SetDNS' : 'KillSwitchSetUserExceptions'](data) {
        const call = deferred();
        calls.push({ ...call, data });
        return call.promise;
      },
    };
    const vm = view(settings(dns ? 'settings-dns' : 'settings-firewall'), ipc, { '@/store/types':types });
    const dirty = dns ? 'isDnsValueChanged' : 'isExceptionsValueChanged';
    const set = Address => {
      vm[dirty] = true;
      if (dns) {
        vm.draftCustom = true;
        vm.draftDns = { Servers: [{ Address, Encryption:0 }] };
      } else vm.firewallExceptions = Address;
    };
    const save = () => dns ? vm.applyChanges() : vm.applyUserExceptions();
    set('192.0.2.10');
    const pending = save();
    assert.equal(await save(), false);
    assert.equal(calls.length,1);
    calls[0].reject('simulated rejection');
    assert.equal(await pending, false);
    assert.equal(vm[dirty], true);
    const retry = save();
    set('192.0.2.11');
    calls[1].resolve();
    assert.equal(await retry, false);
    assert.equal(vm[dirty], true);
    const last = save();
    assert.equal(dns ? calls[2].data.config.Servers[0].Address : calls[2].data, '192.0.2.11');
    calls[2].resolve();
    assert.equal(await last, true);
    assert.equal(vm[dirty], false);
    assert.equal(await save(), true);
    assert.equal(calls.length,3);
  });
}

test('Re-selecting an active settings tab preserves the guard for back, route and tab changes', async () => {
  const c = load('views/Component-Settings.vue').default;
  const vm = { ...c.methods, view:'dns', onBeforeViewCloseHandler:async()=>false };
  assert.equal(await vm.onView('dns'),true);
  assert.equal(await vm.onView('general'),false);
  assert.equal(await c.beforeRouteLeave.call(vm), false);
  assert.equal(await c.beforeRouteUpdate.call(vm,{params:{view:'account'}}), false);
  vm.$store = { state: { settings: { minimizedUI:true } } };
  await vm.goBack();
  vm.$store.state.settings.minimizedUI = false;
  vm.$router = { push: async () => !(await c.beforeRouteLeave.call(vm)) };
  await vm.goBack();
  assert.equal(vm.view,'dns');
});

test('Device limit retry is explicitly approved, one-use, time-limited and never serializes secrets', async t => {
  const retry = load('helpers/device-retry.js');
  t.after(retry.clearRetry);
  const status = load('api/statuscode.js');
  const imports = { '@/config': { __esModule:true, default:{ SupportEmail:'help@example.invalid' } }, '@/helpers/device-retry':retry, '@/api/statuscode':status };
  const login = deferred();
  let route, count = 0;
  const vm = view('components/Component-Login.vue', { Login(){ count++; return login.promise; } }, imports,
    { $router:{push:async value=>{route=value;}}, accountID:'qa@example.invalid', password:'test-password', confirmation2FA:'test-otp' });
  const first = vm.Login();
  await vm.Login();
  assert.equal(count,1);
  login.resolve({ APIStatus:status.API_SESSION_LIMIT, Account:{ Limit:2 } });
  await first;
  assert.equal(route.name,'AccountLimit');
  assert.doesNotMatch(JSON.stringify(route),/test-password|test-otp|confirmation2FA|extraArgs/);
  assert.equal(vm.password,'');
  assert.equal(vm.confirmation2FA,'');
  const limit = view('views/AccountLimit.vue',{},imports,
    { accountID:vm.accountID, $router:{replace:async value=>{route=value;}} });
  await limit.onForceLogout();
  assert.deepEqual(route,{name:'Main'});
  const attempt = retry.consumeRetry();
  assert.equal(attempt.password,'test-password');
  assert.equal(attempt.confirmation2FA,undefined);
  assert.equal(retry.consumeRetry(),null);
  retry.prepareRetry(vm.accountID,'test');
  assert.equal(retry.consumeRetry(),null);
  retry.prepareRetry(vm.accountID,'test');
  t.mock.method(Date,'now',()=>Number.MAX_SAFE_INTEGER);
  assert.equal(retry.approveRetry(vm.accountID),false);
  assert.equal(retry.consumeRetry(),null);
});

test('Forced retry preserves consent for a new verification challenge, cancels cleanly', async () => {
  const status = load('api/statuscode.js');
  const sent = [];
  const vm = view('components/Component-Login.vue', { Login:async (...args)=>{
    sent.push(args);
    return { APIStatus:status.API_2FA_REQUIRED };
  } }, { '@/helpers/device-retry':load('helpers/device-retry.js'), '@/api/statuscode':status },
  { accountID:'qa@example.invalid', password:'test', isForceLogoutRequested:true });
  await vm.Login();
  vm.confirmation2FA = 'new-code';
  await vm.Login();
  assert.deepEqual(sent.map(args=>[args[2],args[5]]), [[true,''],[true,'new-code']]);
  vm.Cancel();
  assert.equal(vm.isForceLogoutRequested,false);
});

const batch = (ids, more = false) => ({ticket:1,tickets:[{id:1,status:'Open'}],messages:ids.map(id=>({id})),more});
test('Support keeps a single slow read, recovers, closes gaps and drops replies on exit', async () => {
  let count = 0, cancelled = false;
  const vm = view(settings('support-chat'), { CancelSupportRead:()=>{cancelled=true;} });
  vm.query = async () => { throw Error('offline'); };
  await vm.read();
  assert.ok(vm.readError);
  const first = deferred();
  vm.query = () => { count++; return first.promise; };
  const reading = vm.read();
  await vm.read();
  assert.equal(count,1);
  first.resolve(batch([1,2]));
  await reading;
  assert.equal(vm.readError,'');
  vm.query = async () => batch(Array.from({length:30},(_,i)=>5+i),true);
  await vm.read();
  assert.equal(vm.more,true);
  let before;
  vm.query = async (_,args) => { before=args.before; return batch([1,2,3,4]); };
  await vm.read(true);
  assert.equal(before,5);
  assert.equal(vm.messages.length,34);
  assert.equal(vm.more,false);
  const last = deferred();
  vm.query = () => last.promise;
  const pending = vm.read();
  vm.stopReading();
  last.resolve(batch([100]));
  await pending;
  assert.equal(cancelled,true);
  assert.equal(vm.messages.length,34);
});

test('Support retries the same message once per identifier, edits and changed screenshots get new IDs', async () => {
  const requests = [];
  const vm = view(settings('support-chat'),{}, {}, {
    $refs:{file:{files:['image A']}}, body:'first', screenshot:async f=>f,
    query:async (_,data)=>{ requests.push(data); if(requests.length<4) throw Error('lost reply'); return batch([1]); }
  });
  await vm.send();
  await vm.send();
  assert.equal(vm.body,'first');
  vm.body='updated';
  await vm.send();
  vm.$refs.file.files=['image B'];
  await vm.send();
  assert.equal(requests[0].nonce,requests[1].nonce);
  assert.notEqual(requests[1].nonce,requests[2].nonce);
  assert.notEqual(requests[2].nonce,requests[3].nonce);
  assert.equal(vm.body,'');
});

test('Help search indexes translated titles, body and original keywords', () => {
  const help = load('components/settings/settings-support.vue').default.computed;
  const labels = require('../src/helpers/translations.json');
  const topics = help.topics();
  for (const [i,query] of ['ডিভাইস','设备','устройств','الأجهزة'].entries()) {
    const vm = {topics,query,$t:key=>labels[key]?.[i] || key};
    assert.ok(help.matches.call(vm).some(topic=>topic.title==='Device limit reached'), query);
    vm.query='device';
    assert.ok(help.matches.call(vm).length);
    for (const { title,body } of topics) assert.ok(labels[title]?.[i] && labels[body]?.[i]);
  }
});

test('A late probe cannot verify another session, exit mismatch retries quickly, recovery needs a fresh result', async () => {
  const source = fs.readFileSync('src/ipc/main-listener.js', 'utf8');
  const watcher = source.slice(source.indexOf('  store.watch('), source.indexOf('ipcMain.on("ovpnplus:system-language"')).trim().replace(/}$/, '');
  const { createStore } = require('vuex');
  const vpnState = load('store/module-vpn-state.js', { './types':types }).default;
  const store = createStore({
    state: { daemonConnectionState: types.DaemonConnectionType.Connected },
    modules: { vpnState }
  });
  const requests = [], timers = [];
  const check = (_,options) => {
    const pending = deferred();
    requests.push({...pending, options});
    return pending.promise;
  };
  const tick = (delay) => {
    const timer = timers.shift();
    assert.equal(timer.delay,delay);
    return timer.run();
  };
  const schedule = (run,delay) => { const timer={run,delay}; timers.push(timer); return timer; };
  const clear = timer => { const i=timers.indexOf(timer); if(i>=0) timers.splice(i,1); };
  new Function('store','config','VpnTypeEnum','DaemonConnectionType','checkConnectivity','setTimeout','clearTimeout',watcher)(
    store,{},types.VpnTypeEnum,types.DaemonConnectionType,check,schedule,clear);
  const connect = ServerIP => store.commit('vpnState/connectionInfo',{VpnType:1, ClientIP:'10.0.0.1', ServerIP});
  const reply = detail => ({dns:{ok:true},https:{ok:true},exit:{ok:true,detail}});
  connect('192.0.2.1');
  const old = tick(3000);
  connect('192.0.2.2');
  assert.equal(requests[0].options.signal.aborted,true);
  requests[0].resolve(reply('192.0.2.2'));
  await old;
  assert.equal(store.state.vpnState.directHealth,null);
  for (const delay of [3000,15000]) {
    const start = tick(delay);
    requests.at(-1).resolve(reply('192.0.2.3'));
    await start;
    assert.equal(store.getters['vpnState/isExitVerified'],false);
  }
  assert.equal(store.getters['vpnState/isConnectionUnhealthy'],true);
  store.commit('vpnState/tunnelIsUnhealthy',true);
  assert.equal(timers.length,0);
  store.commit('vpnState/tunnelIsUnhealthy',false);
  assert.equal(store.getters['vpnState/isExitVerified'],false);
  const fresh = tick(3000);
  requests.at(-1).resolve(reply('192.0.2.2'));
  await fresh;
  assert.equal(store.getters['vpnState/isExitVerified'],true);
  assert.equal(timers[0].delay,120000);
  // The endpoint IP and timestamp can be identical during a transport fallback.
  store.commit('vpnState/connectionInfo',{...store.state.vpnState.connectionInfo,ServerPort:443,IsTCP:true});
  assert.equal(store.getters['vpnState/isExitVerified'],false);
  const switched = tick(3000);
  store.state.daemonConnectionState = types.DaemonConnectionType.NotConnected;
  assert.equal(requests.at(-1).options.signal.aborted,true);
  requests.at(-1).resolve(reply('192.0.2.2'));
  await switched;
  assert.equal(store.state.vpnState.directHealth,null);
  assert.equal(timers.length,0);
  store.state.daemonConnectionState = types.DaemonConnectionType.Connected;
  assert.equal(timers[0].delay,3000);
});

test('Native close is blocked before awaiting DNS and firewall IPC and retried only after success', async () => {
  for (const dns of [true,false]) {
    let closed=0, stopped=0;
    const pending=deferred();
    const vm=view(settings(dns?'settings-dns':'settings-firewall'),{closeCurrentWindow:()=>closed++});
    vm[dns?'isDnsValueChanged':'isExceptionsValueChanged']=true;
    vm[dns?'applyChanges':'applyUserExceptions']=()=>pending.promise;
    const event={preventDefault:()=>stopped++};
    const wait=vm.onWindowClose(event);
    assert.equal(stopped,1);
    assert.equal(closed,0);
    pending.resolve(false);
    await wait;
    assert.equal(closed,0);
    vm[dns?'applyChanges':'applyUserExceptions']=async()=>true;
    await vm.onWindowClose(event);
    assert.equal(closed,1);
  }
});

test('Invalid DNS and firewall values cannot silently become resets or broader rules', () => {
  const vm = view(settings('settings-dns'), {}, {'@/store/types':types}, {isEditingFinished:true});
  for (const ip of ['', '0.0.0.0','256.1.2.3','224.0.0.1','255.255.255.255','1.1.1.1/32'])
    assert.equal(vm.isIpAddressError(ip), true, ip);
  assert.equal(vm.isIpAddressError(' 1.1.1.1 '), false);
  for (const uri of ['http://example.org', 'https://', 'https://a b/', 'https://user@example.org/',
    'https://example.org:0/', 'https://example.org/#frag', 'example.org'])
    assert.equal(vm.isDohTemplateURIError(2, uri), true, uri);
  assert.equal(vm.isDohTemplateURIError(2, 'https://example.org:443/dns-query'), false);
  const { isValidIpOrMask } = load('helpers/helpers.js');
  for (const cidr of ['1.1.1.1/32x', '192.0.2.1/33', '::/0', '::1/129', '10.0.0.0/1.5'])
    assert.equal(isValidIpOrMask(cidr), false, cidr);
  for (const cidr of ['192.0.2.1/32', '2001:db8::/64', '::1'])
    assert.equal(isValidIpOrMask(cidr), true, cidr);
});

test('Pending firewall toggle cannot overwrite daemon state or be submitted twice', async () => {
  let calls=0;
  const ack=deferred();
  const vm=view(settings('settings-firewall'),{setLAN:value=>{
    calls++;
    assert.equal(value, true);
    return ack.promise;
  }});
  const event={target:{checked:true}};
  const wait=vm.changeFirewallFlag(event,'setLAN',false);
  assert.equal(event.target.checked,false);
  assert.equal(vm.changingFirewall,true);
  await vm.changeFirewallFlag({target:{checked:true}},'setLAN',false);
  ack.resolve();
  await wait;
  assert.equal(calls,1);
  assert.equal(vm.changingFirewall,false);
});

test('Rejected persistent firewall mode restores the previous radio and permits retry', async () => {
  const ack = deferred();
  let calls = 0;
  const errors = [];
  const state = { IsPersistent:false };
  const radio = { radioFWOnDemand:{checked:false}, radioFWPersistent:{checked:true} };
  const vm = view(settings('settings-firewall'),{
    KillSwitchSetIsPersistent: async value => {
      if (++calls === 1) return ack.promise;
      state.IsPersistent = value;
    },
    showMessageBox: options => errors.push(options.message)
  }, {}, { $refs:radio, IsPersistent:false, $store:{state:{vpnState:{firewallState:state}}} });
  const first = vm.onPersistentFWChange(true);
  await vm.onPersistentFWChange(true);
  assert.equal(calls, 1);
  assert.equal(radio.radioFWOnDemand.checked, true);
  ack.reject(new Error('Rejected firewall mode'));
  await first;
  assert.equal(errors.length, 1);
  assert.equal(radio.radioFWPersistent.checked, false);
  assert.equal(vm.changingFirewall, false);
  await vm.onPersistentFWChange(true);
  assert.equal(calls, 2);
  assert.equal(radio.radioFWPersistent.checked, true);
  assert.equal(radio.radioFWOnDemand.checked, false);
});

test('Closing, replacing or losing a daemon socket rejects pending work and isolates late replies', async () => {
  const sockets=[], commits=[];
  let disconnects=0;
  class FakeSocket extends require('node:events').EventEmitter {
    constructor() { super(); sockets.push(this); this.requests=[]; }
    setNoDelay() {}
    setEncoding(enc) { assert.equal(enc,'utf8'); }
    connect() { queueMicrotask(()=>this.emit('connect')); }
    write(raw) {
      if (this.failWrite) throw Error('write failed');
      const msg=JSON.parse(raw);
      this.requests.push(msg);
      if (msg.Command==='Hello') {
        this.reply({Command:'HelloResp',Idx:msg.Idx,Version:'1',Dns:{},ParanoidMode:{IsEnabled:false}});
        this.reply({Command:'ServerListResp',Idx:msg.Idx,VpnServers:{}});
      } else if (['ConnectSettings','CheckAccessiblePorts','PingServers'].includes(msg.Command)) {
        this.reply({Command:'EmptyResp',Idx:msg.Idx});
      }
    }
    reply(obj) { this.emit('data',JSON.stringify(obj)+'\n'); }
    destroy() {
      if (this.destroyed) return;
      this.destroyed=true;
      queueMicrotask(()=>this.emit('close'));
    }
  }
  const store={
    state:{settings:{},vpnState:{},daemonVersion:'1'},
    getters:{'vpnState/connectionPorts':[]},
    watch(){},commit(key,value){ commits.push([key,value]); },dispatch(){},subscribe(){return ()=>{};}
  };
  const client=load('daemon-client/index.js',{
    fs:{readFileSync:()=> '1234:abc'},net:{Socket:FakeSocket},
    'electron-log':{transports:{console:{}},debug(){},warn(){},error(){}},
    electron:{app:{getVersion:()=>'1'}},
    '@/store':{__esModule:true,default:store},'@/store/types':types,
    '@/config':{__esModule:true,default:{}},'@/app-updater/helper':{IsNewVersion:()=>false},
    '@/helpers/main_platform':{GetPortInfoFilePath:async()=>''},
    '@/daemon-client/connectionParams.js':{InitConnectionParamsObject:()=>({})}
  }).default;
  const connect=()=>client.ConnectToDaemon(()=>disconnects++);
  const save=()=>client.KillSwitchSetUserExceptions('192.0.2.1');
  await connect();
  const first=sockets[0];
  const closed=assert.rejects(save(),/closed/);
  first.emit('data','{"Command":"part');
  first.destroy();
  await closed;
  assert.equal(disconnects,1);
  await connect();
  const previous=sockets[1];
  const replaced=assert.rejects(save(),/closed/);
  await connect();
  await replaced;
  assert.equal(disconnects,1);
  const current=sockets[2];
  const attempt=assert.rejects(save(),/Daemon rejected request/);
  const Idx=current.requests.at(-1).Idx;
  previous.reply({Command:'EmptyResp',Idx});
  current.reply({Command:'EmptyResp',Idx:Idx-1});
  current.reply({Command:'ErrorResp',Idx,ErrorMessage:''});
  await attempt;
  current.failWrite=true;
  await assert.rejects(save(),/write failed/);
  store.getters['vpnState/isPaused']=true;
  await assert.rejects(client.ResumeConnection(),/write failed/);
  assert.deepEqual(commits.at(-1),['uiState/isPauseResumeInProgress',false]);
  current.failWrite=false;
  const retry=save();
  current.reply({Command:'EmptyResp',Idx:current.requests.at(-1).Idx});
  await retry;
  store.state.settings.isExpectedAccountToBeLoggedIn=true;
  for (const stillSignedIn of [true,false]) {
    store.getters['account/isLoggedIn']=stillSignedIn;
    const logout=assert.rejects(client.Logout(true,true,false),/cleanup failed/);
    assert.equal(current.requests.at(-1).Command,'SessionDelete');
    current.reply({Command:'ErrorResp',Idx:current.requests.at(-1).Idx,ErrorMessage:'cleanup failed'});
    await logout;
    assert.deepEqual(commits.at(-1),['settings/isExpectedAccountToBeLoggedIn',stillSignedIn]);
  }
  current.destroy();
});

test('Old support attachment responses do not change a different conversation', async () => {
  const vm = view(settings('support-chat'));
  const msg = {id:2};
  for (const success of [true,false]) {
    const pending=deferred();
    vm.query=()=>pending.promise;
    const viewing=vm.view(msg);
    vm.stopReading();
    vm.error='new conversation';
    if (success) pending.resolve({image:'old'});
    else pending.reject(Error('old request failed'));
    await viewing;
    assert.equal(vm.error,'new conversation');
    assert.equal(msg.image,undefined);
  }
});

test('Windows updater rejects incomplete or changed content and launches a verified update once', async () => {
  // Test-only signing pair. All streams are in memory, including the mock installer.
  const crypto = require('node:crypto');
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const { Readable, Writable } = require('node:stream');
  const bytes = Buffer.from('test payload');
  const item = { product:'OVPNPlus', arch:process.arch, channel:'stable', version:'2.0.0',
    sha256:crypto.createHash('sha256').update(bytes).digest('hex'), size:bytes.length };
  function manifest(data) {
    const payload = JSON.stringify(data);
    return {payload,signature:crypto.sign(null,Buffer.from(payload),privateKey).toString('base64')};
  }
  let served = bytes, local = bytes, launches = 0, removed = 0;
  const updater = load('app-updater/windows-release.js', {
    'node:crypto':crypto, 'node:path':require('node:path'), 'node:os':{tmpdir:()=>'mock'},
    'node:stream/promises':require('node:stream/promises'),
    'node:fs':{
      createReadStream:()=>Readable.from([local]),
      createWriteStream:()=>new Writable({write(chunk,enc,cb){ local=chunk; cb(); }})
    },
    'node:fs/promises':{mkdtemp:async()=> 'mock',rm:async()=>{removed++;}},
    electron:{shell:{openPath:async()=>{launches++;return '';}}},
    '@/config':{__esModule:true,default:{PanelURL:'https://test.invalid/'}},
    './windows-key.json':{publicKey:publicKey.export({type:'spki',format:'der'}).subarray(-32).toString('base64')}
  },{},async url=>({ok:true,status:200,json:async()=>manifest(item),
    body:url.pathname.includes('/files/')?Readable.from([served]):undefined}));
  const good=manifest(item);
  assert.throws(()=>updater.verifyRelease({...good,payload:good.payload+' '},'stable'),/signature/);
  assert.throws(()=>updater.verifyRelease(good,'beta'),/Invalid release/);
  assert.throws(()=>updater.verifyRelease(manifest({...item,version:['2.0.0']}),'stable'),/Invalid release/);
  const newer=()=>true;
  await updater.windowsRelease(false,newer);
  const download=()=>updater.downloadWindows(()=>{},'1.0.0',newer);
  served=bytes.subarray(1);
  await assert.rejects(download(),/size/);
  assert.equal(removed,1);
  served=bytes;
  const path=await download();
  local=Buffer.alloc(bytes.length);
  await assert.rejects(updater.launchWindows(path),/verification/);
  local=Buffer.concat([bytes,bytes]);
  await assert.rejects(updater.launchWindows(path),/size/);
  assert.equal(launches,0);
  local=bytes;
  const first=updater.launchWindows(path);
  await assert.rejects(updater.launchWindows(path),/again/);
  await first;
  await assert.rejects(updater.launchWindows(path),/again/);
  assert.equal(launches,1);
});



