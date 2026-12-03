Stamp: 2026-12-03 18:40 by Codex-t1
Goal: Keep the Call Test Agent checkout ready for the next extension update.
Done: The v1.4.2 extension passed all four local tests and all three JavaScript syntax checks. Verified that background.js and lib.js match the committed bytes.
Next: Push only after Sir approves. Setup and the updater fetch from main, so pushing publishes the current checkout for those users.
Files touched: HANDOFF.md and clone-local Git attributes and excludes. LF is explicit for background.js and lib.js. Claude autoharness locks are locally ignored. The backup is call-test-local-backup-*.zip.
Open problems: A live paired call and dropdown check still need the authorized target page. The HQ manifest commit 8d2ba5c is local.
How to test: Run node --test tests/itemcast.test.cjs tests/native-host.test.cjs. Run node --check for background.js, lib.js and popup.js.
