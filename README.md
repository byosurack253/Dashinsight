# DashInsight

Local earnings tracker for DoorDash drivers. DashInsight helps you track earnings, tips, time, and merchant performance from screenshots you import. On Android, you can also start a live screen share and OCR the frames. It does not sign into DoorDash, launch DoorDash, or accept or decline offers. Data stays on device.

## Features

- Dashboard, Earnings, Orders, Merchants, and More
- Peak Times, Goals, Tip Insights, Time Optimization, and Reports
- Screenshot import with on-device / in-browser OCR
- Android live screen capture with MediaProjection, started by the driver
- Compact layout for split screen beside another app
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

Live screen capture needs an Android development or release build (`npx expo run:android`). Expo Go cannot load the MediaProjection module.

## OCR

On web, DashInsight runs Tesseract.js in the browser against screenshots you pick. It looks for merchant names, dates, times, DoorDash pay, tips, and totals. If OCR misses a field, you can correct it on the review screen before saving.

On Android live capture, DashInsight uses on-device ML Kit text recognition on frames from the share you started. The system capture indicator stays visible. iPhone cannot read another app's screen, so import is the path there. The browser also cannot read another app's screen.

## Privacy

No DoorDash login. No marketplace automation. Imported screenshots, live frames, and extracted earnings stay in local storage.
