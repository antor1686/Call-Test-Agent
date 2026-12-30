// Item broadcast for Key Mapper (agent side): tells background.js which item this tab is on,
// so it can publish it to the shared ntfy topic. Read-only: never clicks anything.
(() => {
  const isSA = (url) => {
    try { const host = new URL(url).hostname; return host === 'superannotate.com' || host.endsWith('.superannotate.com'); }
    catch (_) { return false; }
  };
  const anc = Array.from(location.ancestorOrigins || []);
  if (!isSA(location.href) && !anc.some(isSA)) return;

  const ITEM_RE = /\b[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*\b/gi;
  function detectItem() {
    // Prefer the selected editor value over menus, embedded scenarios and old text.
    const controls = [...(document.querySelectorAll?.('sn-select[data-qa-id="project-items-select"]') || [])]
      .filter(el => el.getClientRects().length);
    if (controls.length) {
      const names = controls.flatMap(el => [...el.querySelectorAll('.sn-value .project-item-name')])
        .filter(el => el.getClientRects().length).map(el => el.textContent.trim())
        .filter(name => /^[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/i.test(name));
      return new Set(names).size === 1 ? names[0] : null;
    }
    const text = (document.body && document.body.innerText) || '';
    // Header line "travel_hospitality · travel_hospitality__tideglass_passage" wins.
    const h = text.match(/([a-z0-9_]+)\s*·\s*(\1__[a-z0-9_]+)/i);
    if (h) return h[2];
    const names = [...new Set(text.match(ITEM_RE) || [])];
    return names.length === 1 ? names[0] : null;
  }

  setInterval(() => {
    const item = detectItem();
    if (!item || /_agent_[a-z]+\d+$/i.test(item)) return;
    try { chrome.runtime.sendMessage({ type: 'itemcast', item, editor: !!document.querySelector?.('sn-select[data-qa-id="project-items-select"]') }).catch(() => {}); } catch (e) { /* reloaded */ }
  }, 3000);
})();
