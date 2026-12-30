# Call Test Agent

Chrome extension for the paired call test: one hotkey does the next step (Call → your Run steps → End call → status change), or auto mode does the whole loop.

## Install and update on Windows

1. Extract the ZIP to a permanent folder. For an existing unpacked install, use the same folder to keep the extension ID and settings.
2. Open chrome://extensions and enable Developer mode. Choose Load unpacked and select this folder, or click Reload on your existing extension.
3. Open PowerShell in that folder and run `./setup.ps1 -ChromeOnly` once to register the included Windows helper for Chrome.
4. Open the popup and click **Check for updates**. It checks the main branch of `antor1686/Call-Test-Agent`. When a newer version appears, finish any call, click **Update now** and wait for the extension to reload.
5. Refresh the work tab between calls to activate the updated page scripts. Your pairing topic stays in Chrome storage.

## Use
- **Alt+Q**: do the next step. **Alt+W**: start / stop auto mode.
- Buttons are already mapped for everyone. If one isn't found, teach it under **Advanced** in the popup.
- Calls where you have no steps end automatically after the seconds set in the popup (default 10).
- If a call fails and its audio can't be saved, it ends it without saving, discards the audio, returns to calls and calls again.
- **Key Mapper link:** paste your agent's topic into **Key Mapper topic** in the popup. The extension then posts your current item name to `https://ntfy.sh/<topic>`, so the agent's [Key Mapper](https://github.com/emransm877/Key-Mapper) can switch to the same item when it's idle. Leave it empty to turn this off.
- When an update is out, the extension icon shows **NEW**: open the popup and click **Update now**.

## For the maintainer
- **Share taught buttons:** teach them under **Advanced** in the popup on the real page, click **Share with everyone** (writes `mappings.json`), then push. Users get them with the update; anyone who taught their own keeps theirs.
- **Ship an update:** change the code, **raise `version` in `manifest.json`**, and push to `main`.

## Optional Key Mapper link

The Key Mapper topic is off when empty. Successful broadcasts renew once a minute. After HTTP 429, publishing pauses for at least one minute, then two minutes on repeated limits, plus a small random delay. Longer Retry-After instructions take precedence. The next eligible three-second heartbeat retries with the current item. Only the item name/company and a timestamp are sent, never call audio. Anyone knowing the topic can read it. Use a random private topic.

The matching Key Mapper 2.0.1 accepts only broadcasts received by ntfy within two minutes, based on the server timestamp. Closing the caller page therefore expires its current-item broadcast.

Run `node --test tests/itemcast.test.cjs tests/native-host.test.cjs` for synthetic relay retry and native framing regressions. The native messaging test requires Windows. No real paired call or live dropdown was validated by these tests.

The updater follows the upstream main branch. A build pushed only to a fork becomes available through the updater once the upstream maintainer merges it.

Keep one active caller work tab per topic. Different caller tabs can otherwise publish competing current items to the same relay topic.
