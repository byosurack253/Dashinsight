# Earnings import fixes and verification

This branch reconciles import recovery with the versioned storage architecture. Saves go through the account storage service, generation guards, and transactional backends. All accepted drafts from one action are reduced against the latest persisted snapshot and committed together. A second overlapping write is rejected. Failed loads, rejected writes, and unconfirmed writes pause edits. Reopen and inspect the stored totals before retrying. Never clear data or uninstall to troubleshoot.

## Fix list

- [x] Keep versioned schema, transactional writes, account isolation, generation guards, corruption archives, explicit migration, and backup/restore.
- [x] Use the edited total for one merchant. For multiple merchants, edit each amount and require the exact sum in cents. Mismatched drafts stay in review.
- [x] Keep unsuccessful drafts after a partial save. Keep every draft after a failed save.
- [x] Publish earnings only after write and readback. A failed readback means the outcome is unknown.
- [x] Restrict restore to the destination account and reject mixed-account backup content.
- [x] Restore into a missing, empty, or goals-only account after confirmation. Occupied accounts keep both originals.
- [ ] Verify on a spare Android device, including persistence after force-stop.

## Regression checks

From the repository root, run `npm ci`, `npm run typecheck`, and `npm test`. Browser IndexedDB checks run with `node tests/p0-01-idb-browser.mjs`. Import recovery checks live in `tests/import-storage.test.mjs` and exercise the reconciled storage service.

## Spare Android acceptance test

Use only an isolated test device with no needed records. Stop on package or signature conflict. Do not uninstall a real installation. Test the branch build, not the public APK.

1. Start with zero earnings. Select three screenshots of distinct dashes in one action. Confirm $10, $20 and $30 with distinct times. Log once. Expect three sessions and $60, including after force-stop and reopen.
2. Repeat the same batch. Expect no increase. Log a new single-merchant dash corrected from $10 to $12. Expect $72 after reopen.
3. For a new $30 dash enter $10 and $15. Expect no increase and an editable draft. Correct the second amount to $20. Expect $102 after reopen.
4. Record the device, revision and observed results. If a save cannot be confirmed, inspect the account after restart before retrying.

Rollback before merge by leaving `main` unchanged and closing the draft pull request. Preserve app data and avoid older builds against converted `.v2` records.
