# Store listing before real charges

DashInsight Pro is priced at `$7.99` a month or `$59.99` a year, with a 7-day trial and no ads. The app already uses these subscription product ids:

- `app.dashinsight.local.pro.monthly`
- `app.dashinsight.local.pro.yearly`

This build checks a local entitlement and includes a development unlock. It does not complete Apple or Google billing. Do not put store shared secrets, App Store Connect API keys, Play service-account JSON, or `TOMTOM_API_KEY` in the client.

Real charges still need all of the following.

## Accounts and agreements

- Apple Developer Program membership, with the Paid Apps agreement, tax, and banking completed in App Store Connect
- Google Play Console developer account, with the payments profile, tax, and merchant details completed
- A public support URL and a public privacy policy URL. The draft policy is `release/privacy_policy.md` and still uses the placeholder `privacy@dashinsight.local`

## App records

- An App Store Connect app whose bundle id matches the iOS build
- A Play Console app whose package name matches `app.dashinsight.local`, or a decided production package name used in both the app and the store
- Store listing copy, screenshots, age rating, and content rating
- A subscription disclosure that states the price, billing period, 7-day trial, and how to cancel

## Subscription products

Create auto-renewing subscriptions with the product ids above.

Apple:

- One subscription group containing the monthly and yearly products
- Price `$7.99` monthly and `$59.99` yearly in the intended countries
- A 7-day free introductory offer on each product
- Localized display names and descriptions
- Sandbox tester accounts

Google Play:

- Subscriptions with base plans for monthly and yearly
- Price `$7.99` and `$59.99`
- A 7-day free trial offer
- License testers

## App billing work still required

- Native StoreKit and Google Play Billing, through a store billing library
- Purchase, restore, and entitlement refresh from the store receipt or purchase token
- Server-side receipt or purchase-token validation. Keep store secrets on the server
- Hide or remove the development unlock from the store build
- Handle trial, renewal, grace period, billing retry, cancel, refund, and expiry
- Show the store price from the product query, and keep the listed `$7.99` / `$59.99` prices in sync

Until those store steps are done, Subscribe explains that billing is not connected, and the development unlock is the way to try Pro on this device.
