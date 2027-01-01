# Earnings import fixes and verification

The provider keeps the last confirmed snapshot per mounted account. All accepted drafts from one action are saved together. A second overlapping write is rejected. Failed loads, rejected writes and unconfirmed writes pause edits. Reopen and inspect the stored totals before retrying. Never clear data or uninstall to troubleshoot.

## Fix list

- [x] Block provider saves after a failed read on native and web. Preserve unreadable strings and old samples.
- [x] Prevent a later draft from replacing an earlier draft. Check duplicates within the batch.
- [x] Use the edited total for one merchant. For multiple merchants, edit each amount and require the exact sum in cents. Mismatched drafts stay in review.
- [x] Publish earnings only after write and readback. A failed readback means the outcome is unknown.
- [ ] Verify on a spare Android device, including persistence after force-stop.
- [ ] Separate follow-ups for backup/recovery, full legacy schema validation, concurrent writers across tabs, offer scoring and incomplete mileage.

## Regression checks

From the repository root in PowerShell or Bash with Node 24, run `node --test tests/import-storage.test.mjs`. The tests extract TypeScript function bodies and use simulated storage and hooks. They do not exercise React rendering or native bridges. For the app, install locked dependencies with `npm ci` in a fresh checkout and run `npm run typecheck`.

## Spare Android acceptance test

Use only an isolated test device with no needed records. Stop on package or signature conflict. Do not uninstall a real installation. Test the branch build, not the public APK. From the repository root with the Android SDK and a compatible development build, run `npm run android`. Use synthetic screenshots and a test account.

1. Start with zero earnings. Select three screenshots of distinct dashes in one action. Confirm $10, $20 and $30 with distinct times. Log once. Expect three sessions and $60, including after force-stop and reopen.
2. Repeat the same batch. Expect no increase. Log a new single-merchant dash corrected from $10 to $12. Expect $72 after reopen.
3. For a new $30 dash enter $10 and $15. Expect no increase and an editable draft. Correct the second amount to $20. Expect $102 after reopen.
4. Record the device, revision and observed results. If a save cannot be confirmed, inspect the account after restart before retrying.

Rollback before merge by switching the development checkout back to main. No schema or key migration is performed. Preserve app data and avoid older builds against damaged records.
