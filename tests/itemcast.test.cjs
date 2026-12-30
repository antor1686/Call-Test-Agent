const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
function harness() {
  const listeners = [], posts = [];
  let topic = 'test-one', ok = true, now = 1000000;
  const context = vm.createContext({
    chrome: {
      tabs: { onRemoved: { addListener() {} } },
      runtime: { onMessage: { addListener: fn => listeners.push(fn) } },
      storage: { sync: { get: async () => ({ kmTopic: topic }) },
        session: { get: async () => ({}), set: async () => {}, remove: async () => {} } }
    },
    fetch: async (url, options) => { posts.push({ url, options }); return { ok, status: ok ? 200 : 503 }; },
    Date: class extends Date { static now() { return now; } }, AbortSignal
  });
  vm.runInContext(read('background.js').split('const lastCast = new Map();')[1].replace(/^/, 'const lastCast = new Map();'), context);
  return { context, posts, send: (item='travel__one', editor=false, frameId=0) => listeners[0]({ type: 'itemcast', item, editor }, { tab: { id: 1 }, frameId }),
    status: () => { let state; listeners[0]({type:'cast-status',tabId:1,topic}, {}, value=>state=value); return state; },
    topic: value => topic = value, ok: value => ok = value, advance: value => now += value };
}
test('editor selection wins over embedded scenarios and agent frames', async () => {
  const h = harness();
  h.send('retail__asterbyte_agent_a01'); await settle();
  h.send('retail__asterbyte_customer_aw155', true); await settle();
  h.send('travel__other', false, 2); await settle();
  assert.equal(h.posts.length, 1);
  assert.equal(h.status().item, 'retail__asterbyte_customer_aw155');
  assert.match(h.status().report, /accepted/);
  h.advance(16000); assert.equal(h.status().item, null);
});
test('customer popup distinguishes rejected and successful posts', async () => {
  const h = harness();
  h.ok(false); h.send(); await settle(); assert.match(h.status().report, /503/);
  h.ok(true); h.send(); await settle(); assert.match(h.status().report, /accepted/);
});
test('selected project value outranks unrelated text', () => {
  let tick, found;
  const value = { textContent: 'retail__asterbyte_customer_aw155', getClientRects: () => [1] };
  const control = { getClientRects: () => [1], querySelectorAll: () => [value] };
  vm.runInNewContext(read('itemcast.js'), {
    URL, location: { href: 'https://app.superannotate.com/editor', ancestorOrigins: [] },
    document: { body: { innerText: 'travel · travel__one' }, querySelectorAll: () => [control], querySelector: () => control },
    chrome: { runtime: { sendMessage: m => { found=m; return Promise.resolve(); } } },
    setInterval: fn => tick=fn
  });
  tick(); assert.equal(found.item, value.textContent); assert.equal(found.editor,true);
});
test('rate limited publisher skips heartbeats until the requested retry time', async () => {
  const h = harness();
  let calls = 0;
  h.context.fetch = async () => (++calls === 1 ? { status: 429, headers: { get: () => '90' } } : { ok: true });
  h.send(); await settle();
  h.advance(89000); h.send(); await settle(); assert.equal(calls, 1);
  h.advance(7000); h.send(); await settle(); assert.equal(calls, 2);
  h.send(); await settle(); assert.equal(calls, 2);
});
test('same item retries after HTTP failure and deduplicates only after success', async () => {
  const h = harness(); h.ok(false); h.send(); await settle();
  h.ok(true); h.send(); await settle(); h.send(); await settle();
  assert.equal(h.posts.length, 2);
});
test('topic change and one-minute freshness renewal republish unchanged item', async () => {
  const h = harness(); h.send(); await settle();
  h.topic('test-two'); h.send(); await settle();
  h.advance(60000); h.send(); await settle();
  assert.equal(h.posts.length, 3);
  assert.equal(h.posts[1].url, 'https://ntfy.sh/test-two');
});
test('content keeps heartbeating an unchanged item so background can retry', () => {
  let tick, calls = 0;
  vm.runInNewContext(read('itemcast.js'), {
    URL, location: { href: 'https://app.superannotate.com/editor', ancestorOrigins: [] },
    document: { body: { innerText: 'travel · travel__one' } },
    chrome: { runtime: { sendMessage: () => { calls++; return Promise.resolve(); } } },
    setInterval: fn => tick = fn
  });
  tick(); tick(); assert.equal(calls, 2);
});
