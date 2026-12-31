# DashInsight

Local earnings tracker for DoorDash drivers. DashInsight helps you track earnings, tips, time, and merchant performance from screenshots you import. It does not sign into DoorDash or automate any marketplace. Data stays on device.

## Features

- Dashboard, Earnings, Orders, Merchants, and More
- Peak Times, Goals, Tip Insights, Time Optimization, and Reports
- Screenshot import with on-device / in-browser OCR
- Local persistence (SQLite on native, durable local storage on web)
- Sample week seeded on first launch so every screen has data

## Run

```bash
npm install
npx expo start --web
```

Then open the local web URL Expo prints. Native:

```bash
npx expo start
```

## OCR

On web, DashInsight runs Tesseract.js in the browser against screenshots you pick. It looks for merchant names, dates, times, DoorDash pay, tips, and totals. If OCR misses a field, you can correct it on the review screen before saving. Native uses the same review flow; if OCR cannot run, enter the fields manually.

## Privacy

No DoorDash login. No marketplace automation. Imported screenshots and extracted earnings stay in local storage.
