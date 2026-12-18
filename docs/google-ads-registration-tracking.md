# Google Ads registration conversion

## Production activation

Set the following public build-time variables in the frontend hosting dashboard, scoped to Production. No backend deployment or migration is required.

| Variable | Value |
|---|---|
| `VITE_GOOGLE_ADS_ENABLED` | `true` (omit or use `false` to disable) |
| `VITE_GOOGLE_ADS_ID` | `AW-18641747658` |
| `VITE_GOOGLE_ADS_CONVERSION_LABEL` | `jTlYCIOf-84dEMr9iblF` |

Redeploy the frontend for build-time settings to take effect. The destination was checked against the owner's downloaded sign-up snippet. The code requires the exact ID, label, HTTPS production origin and production deployment. It cannot initialize by default locally or in tests.

An optional preview setup uses `VITE_GOOGLE_ADS_ENABLED=true`, `VITE_GOOGLE_ADS_TEST_HOST` (an exact Vercel preview hostname), `VITE_GOOGLE_ADS_TEST_ID` (a different, dedicated test Ads ID) and `VITE_GOOGLE_ADS_TEST_CONVERSION_LABEL`. Never use the production destination for testing. Existing Meta environment variables do not change.

## Behavior and boundaries

- A single shared, tab-session consent choice covers optional Google Ads and Meta measurement. An old Meta-only acceptance must be renewed before either tracker runs when Google Ads is configured. Prior refusals remain refusals. The user's explicit choice remains effective if session storage is unavailable.
- The Google tag loads only after opt-in on a supported public page. No enhanced conversion payload, personalized advertising, automatic page-view events, or customer fields are configured. Advertising storage may be granted; ad-user-data, personalization and analytics storage remain denied. Existing first-party application analytics are separate.
- Only a verified signup response can enqueue a conversion. The event includes the configured destination, a value of CAD 1.00, and a random transaction ID reserved locally against the confirmed company and destination. The company ID is not sent. Local storage failure suppresses conversion to avoid counting a registration twice. This is a browser-level reservation, not a backend delivery ledger; blocking or clearing storage, losing connectivity, and interrupted deliveries can cause undercounting.
- The signup-to-login transition stays in the existing SPA, so queued events are not lost just because login is displayed. After successful login, if a Google script was started, the app revokes its consent and reloads before mounting authenticated content. An authenticated reload has no marketing tag. A persisted withdrawal also discards an earlier document restored from the browser cache if it loaded the Google tag. A fresh document boundary prevents the already-executed SDK from remaining in the ERP UI; the Google script is still trusted third-party code on the same public origin.
- Supported URL parameters include Google click IDs (gclid, gbraid, wbraid, dclid), standard numeric Google campaign IDs, approved source/medium values and numeric UTM IDs. Arbitrary query values (including text campaign names and search terms) or unsafe referrers fail closed. Prefer numeric campaign macros. This conservative policy can reduce reported conversions.

## Verification before relying on attribution

1. In Google Ads, confirm the Sign-up conversion action has the specified destination, CAD 1.00 and the intended counting settings. Leave enhanced conversions, automatic user-provided data detection and remarketing/personalization disabled. Confirm the tag is not connected to other analytics or advertising destinations that would override these privacy choices.
2. With Google Ads disabled or in an isolated test account/preview, use [Tag Assistant](https://tagassistant.google.com/) and DevTools Network (Preserve log). Decline and verify that no Google tag request is made; accept and verify a single initialization on a supported public URL. Inspect consent mode defaults and updates and verify that no real conversion is sent from page visits, validation errors or failed confirmation.
3. Use a synthetic registration with the test destination, not the production action. Verify one conversion, its random transaction ID, CAD 1.00, and no personally identifying fields. Navigate to login immediately, refresh, then sign in and verify no tag remains in authenticated content. Check withdrawal via the privacy page in the same tab, with a fresh visit after withdrawal.
4. Use the browser's network inspector to check both providers and confirm that the production tag is not installed twice. SDK/Tag Assistant verification requires an actual authorized Google Ads test destination or a separately approved live smoke test; simulated browser tests cannot establish Google-side attribution or diagnostics.

Official technical references: [basic consent mode](https://developers.google.com/tag-platform/security/guides/consent?consentmode=basic), [conversion measurement](https://developers.google.com/tag-platform/devguides/conversions), [transaction IDs](https://support.google.com/google-ads/answer/6386790), [consent debugging](https://developers.google.com/tag-platform/security/guides/consent-debugging).
