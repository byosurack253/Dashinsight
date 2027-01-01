# DashInsight

Local earnings tracker for DoorDash drivers. DashInsight helps you track earnings, tips, time, and merchant performance from screenshots you import. On Android, you can also start a live screen share and OCR the frames. You can point the camera at another phone showing a live offer and score whether the deal is worth taking. It does not sign into DoorDash, launch DoorDash, or accept or decline offers. Data stays on device.

## Features

- Dashboard, Earnings, Orders, Merchants, and More
- Peak Times, Goals, Tip Insights, Time Optimization, and Reports
- Screenshot import with on-device / in-browser OCR
- One-tap offer score from Scan Offer or a photo: TAKE or SKIP, dollars per mile, and traffic when available (Pro)
- Live hotspot map from opted-in anonymous reports (Pro)
- Weekly profit kept after miles and time, plus a shareable recap (Free)
- Android live screen capture with MediaProjection, started by the driver (Pro)
- Free tier: dashboard, order history, screenshot import, and weekly profit. No ads.
- Compact layout for split screen beside another app
- Local persistence (SQLite on native, durable local storage on web)
- Account sign-in with email, Google, and Apple. First launch starts at zero until the driver imports or scans.
- Earnings stay on device and belong to the signed-in account
- Hotspots: optional anonymous area and time reports. The screen shows area, recent order count, and how fresh the report is. It does not show another driver's identity, account, or exact route.
- Screen headers sit below the status bar and camera cutout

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

On Android, DashInsight reads screenshots and camera photos of another phone with on-device text recognition. On web, it reads screenshots in the browser. It looks for dash totals, start and end times, active time, offers, deliveries, merchant lines, DoorDash base pay, and customer tips. If a photo cannot be read, the review screen says why. If a field is missed, you can correct it before saving. A missing date is left blank.

On Android live capture, DashInsight uses on-device ML Kit text recognition on frames from the share you started. The system capture indicator stays visible. iPhone cannot read another app's screen, so import is the path there. The browser also cannot read another app's screen.

## Offer scoring

Scan Offer reads pay, miles, estimated time, merchant, and pickup or dropoff if visible. It scores dollars per mile, dollars per hour, and your stored earnings history. When `TOMTOM_API_KEY` is set on the server and pickup and dropoff can be geocoded, DashInsight asks TomTom for a traffic-aware route, then scores with the traffic-adjusted time and dollars per hour. The traffic route requires a signed-in server session. The key is read only from that server environment variable. If the key is unset, or geocoding or routing fails, the score uses the offer's own time and says traffic was not included. You still accept or decline in DoorDash.

## Pro subscription

DashInsight Pro is `$7.99` a month or `$59.99` a year, with a 7-day trial. There are no ads.

Store product ids:

- `app.dashinsight.local.pro.monthly`
- `app.dashinsight.local.pro.yearly`

The app checks a local entitlement. Apple and Google billing are not connected, because real charges need store accounts and the subscription products in App Store Connect and Play Console. Until then, the Pro screen has a development unlock and a development trial. Those buttons do not charge a card. Free features stay available when Pro is off.

No payment secret, store key, or `TOMTOM_API_KEY` belongs in the client.

What a store listing still needs before real charges can run is in [STORE.md](STORE.md).

## Privacy

No DoorDash login. No marketplace automation. Imported screenshots, camera photos, live frames, and extracted earnings stay in local storage for the signed-in account.

## Accounts

Email accounts are created on the DashInsight server when that server is reachable. The password is hashed before it is stored. A wrong password does not sign in. If the server cannot be reached, the installed app can still create a local email account for on-device earnings.

Google sign-in uses the real Google authorization flow and verifies the identity token on the server. It needs `GOOGLE_CLIENT_ID` on the auth server. The client id is not a password, and it is not bundled into the app.

Apple sign-in uses Sign in with Apple on iPhone when that device supports it, and the Apple web flow elsewhere. The server verifies Apple's identity token. Web and Android need `APPLE_SERVICE_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_PRIVATE_KEY` on the auth server. The private key stays on the server.

If those credentials are missing, DashInsight does not create a Google or Apple session. The installed Android APK can create and use an email account offline. Google and Apple on that APK also need a reachable auth server, because the phone cannot verify those providers by itself.

## Hotspots

Sharing is off until the driver turns it on. A report contains a neighborhood or area name, a time rounded to 15 minutes, and a rounded device location. DashInsight rejects street addresses and does not send the account, email, merchant, pay, or route. Shared writes need a signed-in server session.

The web preview stores those reports through `/hotspot-feed` on the local DashInsight server, and the Hotspots screen reads them back. The installed Android APK cannot reach this development server. Live hotspots on a phone still need that shared service hosted at a public HTTPS URL the app can call. Until then, the Hotspots screen says the service is not reachable, and a report stays on the device.
