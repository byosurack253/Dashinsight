# DashInsight

Local earnings tracker for DoorDash drivers. DashInsight helps you track earnings, tips, time, and merchant performance from screenshots you import. On Android, you can also start a live screen share and OCR the frames. You can point the camera at another phone showing a live offer and score whether the deal is worth taking. It does not sign into DoorDash, launch DoorDash, or accept or decline offers. Data stays on device.

## Features

- Dashboard, Earnings, Orders, Merchants, and More
- Peak Times, Goals, Tip Insights, Time Optimization, and Reports
- Screenshot import with on-device / in-browser OCR
- Camera offer scan with good / borderline / skip scoring (Pro)
- Android live screen capture with MediaProjection, started by the driver (Pro)
- Weekly profit reports (Pro)
- Free tier: dashboard, order history, and screenshot import. No ads.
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

Phone install steps are in [INSTALL.md](INSTALL.md). The Android sideload APK is built with `npx expo prebuild --platform android` and `./gradlew assembleRelease`. A signed iPhone IPA needs a Mac, Xcode, and an Apple developer account.

## OCR

On web, DashInsight runs Tesseract.js in the browser against screenshots you pick. It looks for merchant names, dates, times, DoorDash pay, tips, and totals. If OCR misses a field, you can correct it on the review screen before saving.

On Android live capture, DashInsight uses on-device ML Kit text recognition on frames from the share you started. The system capture indicator stays visible. iPhone cannot read another app's screen, so import is the path there. The browser also cannot read another app's screen.

## Offer scoring

Scan Offer reads pay, miles, estimated time, merchant, and pickup or dropoff if visible. It scores dollars per mile, dollars per hour, and your stored earnings history. When `TOMTOM_API_KEY` is set on the server and pickup and dropoff can be geocoded, DashInsight asks TomTom for a traffic-aware route, then scores with the traffic-adjusted time and dollars per hour. The key is read only from that server environment variable. If the key is unset, or geocoding or routing fails, the score uses the offer's own time and says traffic was not included. You still accept or decline in DoorDash.

## Pro subscription

DashInsight Pro is `$7.99` a month or `$59.99` a year, with a 7-day trial. There are no ads.

Store product ids:

- `app.dashinsight.local.pro.monthly`
- `app.dashinsight.local.pro.yearly`

The app checks a local entitlement. Apple and Google billing are not connected, because real charges need store accounts and the subscription products in App Store Connect and Play Console. Until then, the Pro screen has a development unlock and a development trial. Those buttons do not charge a card. Free features stay available when Pro is off.

No payment secret, store key, or `TOMTOM_API_KEY` belongs in the client.

What a store listing still needs before real charges can run is in [STORE.md](STORE.md).

## Privacy

No DoorDash login. No marketplace automation. Imported screenshots, camera photos, live frames, and extracted earnings stay in local storage.
