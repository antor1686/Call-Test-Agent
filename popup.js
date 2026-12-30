const DEFAULTS = {
  runPrefix: 'Run ',
  callText: 'Call',
  triggerTexts: 'CustomerInCall',
  optionTexts: 'StartTranscription',
  uploadingTexts: 'Sending the agent recording, Collecting the agent',
  readyTexts: 'ready for transcription',
  noStepSeconds: '10'
};
const keys = Object.keys(DEFAULTS);
const $ = id => document.getElementById(id);
const readCfg = () => { const c = {}; keys.forEach(k => { c[k] = $(k).value; }); return c; };
const activeTab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];

chrome.storage.sync.get(DEFAULTS).then(cfg => keys.forEach(k => { $(k).value = cfg[k]; }));

const getShared = async () => { try { return await (await fetch(chrome.runtime.getURL('mappings.json'))).json(); } catch (e) { return {}; } };
async function showLearned() {
  const { taught } = await chrome.storage.local.get({ taught: {} });
  const shared = await getShared();
  for (const s of ['dropdown', 'option', 'endcall']) {
    const el = $('l_' + s);
    const d = taught[s] || shared[s];
    el.textContent = taught[s] ? 'learned ✓' : shared[s] ? 'shared ✓' : 'not set';
    el.className = d ? 'yes' : 'no';
    if (d) el.title = JSON.stringify(d, null, 1);
  }
}

// Writes the taught buttons into mappings.json in the extension folder (via the updater helper),
// so they ship to everyone with the next push + update.
$('share').onclick = async () => {
  const { taught } = await chrome.storage.local.get({ taught: {} });
  const all = {};
  for (const [slot, d] of Object.entries({ ...(await getShared()), ...taught })) {
    if (!['dropdown', 'option', 'endcall'].includes(slot)) continue;
    const { frame, path, ...rest } = d; // keep site addresses and page structure out of the public file
    all[slot] = rest;
  }
  if (!Object.keys(all).length) return ($('shareMsg').textContent = 'Nothing taught yet.');
  try {
    const r = await chrome.runtime.sendNativeMessage('com.calltestagent.updater', { cmd: 'save-mappings', data: all });
    $('shareMsg').textContent = r && r.ok
      ? 'Saved to mappings.json. Push it to GitHub (raise the version) and everyone gets it on their next update.'
      : 'Could not save: ' + ((r && r.error) || 'no reply');
  } catch (e) {
    $('shareMsg').textContent = 'One-click updates are not turned on yet - use the button under Updates first.'; showSetup();
  }
};
showLearned();

chrome.commands.getAll().then(cmds => {
  const get = n => { const c = cmds.find(x => x.name === n); return (c && c.shortcut) || 'not set'; };
  $('key').textContent = get('next-step');
  $('keyAuto').textContent = get('toggle-auto');
});

const showAuto = on => {
  $('auto').textContent = on ? 'Stop auto mode' : 'Start auto mode';
  $('auto').classList.toggle('on', on);
};
chrome.runtime.sendMessage({ type: 'auto-status' }).then(r => showAuto(r && r.on));
$('auto').onclick = async () => {
  const tab = await activeTab();
  const r = await chrome.runtime.sendMessage({ type: 'auto-toggle', tabId: tab.id });
  showAuto(r && r.on);
  if (r && r.on) window.close();
};

$('shortcuts').onclick = e => { e.preventDefault(); chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }); };

$('noStepSeconds').onchange = () => chrome.storage.sync.set({ noStepSeconds: $('noStepSeconds').value });
chrome.storage.sync.get({ kmTopic: '' }).then(c => { $('kmTopic').value = c.kmTopic; });
$('kmTopic').onchange = async () => {
  await chrome.storage.sync.set({ kmTopic: $('kmTopic').value.trim() });
  refreshCast();
};
async function refreshCast() {
  const tab = await activeTab();
  const { kmTopic } = await chrome.storage.sync.get({ kmTopic: '' });
  const state = await chrome.runtime.sendMessage({ type: 'cast-status', tabId: tab.id, topic: kmTopic });
  const wait = Math.ceil((state.until - Date.now()) / 1000);
  const note = !kmTopic ? 'Broadcast off. Enter the agent topic.' :
    wait > 0 ? 'Rate limited (HTTP 429). Retry in ' + wait + 's.' : state.report || 'Waiting for the next update…';
  $('castState').textContent = (state.item || 'No customer item detected. Open one customer task and refresh its tab.') + '\n' + note;
  $('copyItem').disabled = !state.item;
  $('copyItem').onclick = async () => {
    try { await navigator.clipboard.writeText(state.item); $('copyItem').textContent = 'Copied'; }
    catch { $('copyItem').textContent = 'Select the item above to copy'; }
  };
}
refreshCast();
setInterval(refreshCast, 3000);

$('save').onclick = async () => {
  await chrome.storage.sync.set(readCfg());
  $('saved').textContent = 'Saved.';
  setTimeout(() => { $('saved').textContent = ''; }, 1500);
};

async function startTeach(slots) {
  const tab = await activeTab();
  const r = await chrome.runtime.sendMessage({ type: 'teach', tabId: tab.id, slots });
  if (r && r.ok) window.close();
  else { $('out').hidden = false; $('out').textContent = 'Could not start teach mode: ' + (r && r.error); }
}
$('teachStatus').onclick = () => startTeach(['dropdown', 'option']);
$('teachEnd').onclick = () => startTeach(['endcall']);

$('forget').onclick = async () => { await chrome.storage.local.set({ taught: {} }); showLearned(); };

$('scan').onclick = async () => {
  const out = $('out');
  out.hidden = false;
  try {
    const tab = await activeTab();
    const { taught } = await chrome.storage.local.get({ taught: {} });
    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['lib.js'] });
    const res = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (c, t) => HV.scan(c, t),
      args: [readCfg(), taught]
    });
    out.textContent = res.filter(r => r.result)
      .map(r => `frame ${r.frameId}: ${JSON.stringify(r.result, null, 1)}`).join('\n\n');
  } catch (e) {
    out.textContent = 'Error: ' + e.message;
  }
};

document.querySelector('h1').textContent = 'Call Test Agent v' + chrome.runtime.getManifest().version;
$('ver').textContent = chrome.runtime.getManifest().version;
$('extId').textContent = chrome.runtime.id;
$('copyId').onclick = e => { e.preventDefault(); navigator.clipboard.writeText(chrome.runtime.id); $('copyId').textContent = 'copied'; };

// Update controls. Checking never installs code.
let offeredVersion = null;
async function updateControls(install = false) {
  const check = $('checkUpdate'), apply = $('update'), msg = $('updMsg');
  check.disabled = apply.disabled = true;
  msg.textContent = install ? 'Installing v' + offeredVersion + '...' : 'Checking GitHub...';
  try {
    const result = await chrome.runtime.sendMessage({ type: 'extension-update', version: install ? offeredVersion : null });
    if (!result?.ok) throw new Error(result?.error || 'No response from the updater.');
    if (result.installed) {
      msg.textContent = 'Updated to v' + result.version + '. Refresh the work tab when idle.';
      return;
    }
    offeredVersion = result.available ? result.version : null;
    apply.disabled = !offeredVersion || !result.ready;
    msg.textContent = offeredVersion ? 'Version ' + offeredVersion + ' is available. Update between calls.' :
      'Up to date. GitHub version ' + result.version + '.';
    if (!result.ready) msg.textContent += ' For direct updates, run setup.ps1 in the extension folder once.';
  } catch (e) {
    msg.textContent = 'Update error: ' + e.message;
    offeredVersion = null;
  } finally {
    check.disabled = false;
  }
}
$('checkUpdate').onclick = () => updateControls();
$('update').onclick = () => updateControls(true);
updateControls();
