const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function fixture() {
  const source = read('background.js');
  const calls = [];
  const ctx = vm.createContext({
    AbortSignal, auto: { on: false }, HOST: 'fixture', REPO_MANIFEST: 'fixture',
    fetch: async () => ({ok:true,json:async()=>({name:'Example',version:'2.0.1'})}),
    chrome: {runtime: {
      getManifest: () => ({name:'Example',version:'2.0.0'}),
      sendNativeMessage: async (host, m) => {
        calls.push(m.cmd);
        return m.cmd === 'ping' ? {protocol:2,version:'2.0.0'} : {ok:true,version:m.version};
      },
      reload: () => calls.push('reload')
    }},
    setTimeout: fn => fn()
  });
  vm.runInContext(source.slice(source.indexOf('const newer ='),source.indexOf('async function checkForUpdate()')),ctx);
  return {ctx,calls};
}
test('check only probes and explicit update reloads after success',async()=>{
  const {ctx,calls} = fixture();
  assert.equal((await ctx.directUpdate(null)).available,true);
  assert.deepEqual(calls,['ping']);
  assert.equal((await ctx.directUpdate('2.0.1')).installed,true);
  assert.deepEqual(calls,['ping','ping','update','reload']);
});
test('stale offer, missing helper, older release and HTTP failure never install',async()=>{
  const {ctx,calls}=fixture();
  await assert.rejects(ctx.directUpdate('2.0.2'),/changed/);
  ctx.chrome.runtime.sendNativeMessage=async()=>{throw Error('missing')};
  await assert.rejects(ctx.directUpdate('2.0.1'),/setup/);
  ctx.fetch=async()=>({ok:true,json:async()=>({name:'Example',version:'1.9.9'})});
  assert.equal((await ctx.directUpdate('1.9.9')).available,false);
  ctx.fetch=async()=>({ok:false,status:503});
  await assert.rejects(ctx.directUpdate(null),/503/);
  assert.deepEqual(calls,['ping']);
});

test('popup enables installation only when a newer build and matching helper are both available', async () => {
  for (const ready of [false, true]) {
    const controls = {checkUpdate:{},update:{},updMsg:{}};
    const ctx = vm.createContext({
      $: id => controls[id],
      chrome: {runtime: {sendMessage: async () => ({ ok:true, ready, available:true, version:'3.0.0' })}}
    });
    const js = read('popup.js');
    await vm.runInContext(js.slice(js.indexOf('let offeredVersion')),ctx);
    assert.equal(controls.update.disabled, !ready);
    assert.equal(controls.checkUpdate.disabled, false);
  }
});
