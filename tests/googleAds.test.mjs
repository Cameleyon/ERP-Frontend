import assert from "node:assert/strict"
import { test } from "node:test"
import { createGoogleAds } from "../src/utils/googleAds.ts"
import { createMetaPixel } from "../src/utils/metaPixel.ts"
import { createMarketingConsent } from "../src/utils/marketingConsent.ts"
import { resolveGoogleAdsDestination } from "../src/utils/googleAdsConfig.ts"

const origin = "https://erp.cameleyondynamics.com"
const config = { built: true, deployment: "production", enabled: "true",
  customerDataDisabledConfirmed: "true",
  id: "AW-18641747658", label: "jTlYCIOf-84dEMr9iblF" }
const success = { verified: true, signup: { companyId: 47, adminEmail: "private@example.invalid" } }
const uuid = "12345678-1234-4234-8234-123456789012"
const legacy = "cameleyon-marketing-consent-session-v1"
const priorGoogle = "cameleyon-marketing-consent-session-v2"
const renewed = "cameleyon-marketing-consent-session-v3"

function storage(values = new Map()) {
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}
function fixture(overrides = {}, sessionStorage = storage(), localStorage = storage()) {
  const scripts = []
  const browser = Object.assign(new EventTarget(), {
    location: { href: origin + "/fr" }, navigator: {}, sessionStorage, localStorage,
    crypto: { randomUUID: () => uuid },
  })
  const doc = { referrer: "", createElement: () => ({ remove() { this.removed = true } }),
    head: { appendChild: script => scripts.push(script) } }
  const consent = createMarketingConsent(browser, true)
  const tracker = createGoogleAds({ ...config, ...overrides }, browser, doc, consent)
  const commands = () => (browser.dataLayer ?? []).map(args => Array.from(args))
  const conversions = () => commands().filter(args => args[0] === "event" && args[1] === "conversion")
  return { browser, doc, scripts, consent, tracker, commands, conversions }
}

test("production and preview configurations are explicitly enabled and isolated", () => {
  assert.deepEqual(resolveGoogleAdsDestination(config, new URL(origin)), { id: config.id, label: config.label })
  for (const changes of [{ built: false }, { deployment: "" }, { enabled: "false" }, { enabled: undefined },
    { customerDataDisabledConfirmed: undefined }, { customerDataDisabledConfirmed: "false" },
    { label: undefined }, { label: "wrong" }, { id: "AW-123456789" }]) {
    assert.equal(resolveGoogleAdsDestination({ ...config, ...changes }, new URL(origin)), null)
  }
  const preview = { ...config, deployment: "preview", testHost: "ads-test.vercel.app", testId: "AW-12345678901", testLabel: "synthetic" }
  assert.equal(resolveGoogleAdsDestination(preview, new URL("https://ads-test.vercel.app")).id, preview.testId)
  assert.equal(resolveGoogleAdsDestination({ ...preview, testId: config.id }, new URL("https://ads-test.vercel.app")), null)
  for (const url of ["http://127.0.0.1:5173", "https://other.vercel.app", "https://erp.cameleyondynamics.com:444"]) {
    assert.equal(resolveGoogleAdsDestination(config, new URL(url)), null)
  }
})

test("older consent is not consent for the expanded measurement scope; refusals are respected", () => {
  for (const key of [legacy, priorGoogle]) {
    const { tracker, scripts, consent, browser } = fixture({}, storage(new Map([[key, "accepted"]])))
    tracker.setPublicView("landing")
    assert.equal(consent.readConsent(), null)
    assert.equal(scripts.length, 0)
    consent.chooseConsent("accepted")
    assert.equal(browser.sessionStorage.getItem(renewed), "accepted")
    assert.equal(scripts.length, 1)
    const reload = fixture({}, browser.sessionStorage)
    reload.tracker.setPublicView("landing")
    assert.equal(reload.scripts.length, 1)
    const refused = fixture({}, storage(new Map([[key, "refused"]])))
    refused.tracker.setPublicView("signup")
    assert.equal(refused.consent.readConsent(), "refused")
    assert.equal(refused.scripts.length, 0)
  }
  const saved = storage(new Map([[legacy, "accepted"], [priorGoogle, "accepted"], [renewed, "refused"]]))
  const refused = fixture({}, saved)
  refused.tracker.setPublicView("landing")
  assert.equal(refused.scripts.length, 0)
  assert.equal(createMarketingConsent(refused.browser, false).readConsent(), "refused")
  const metaOnly = fixture({}, storage(new Map([[priorGoogle, "accepted"]])))
  assert.equal(createMarketingConsent(metaOnly.browser, false).readConsent(), "accepted")
})

test("no Google requests or conversion without consent, in development, or with GPC", () => {
  for (const changes of [{}, { built: false }, { enabled: "false" }]) {
    const { tracker, consent, browser, scripts, conversions } = fixture(changes)
    tracker.setPublicView("signup")
    tracker.confirmedRegistration(success)
    consent.chooseConsent("refused")
    tracker.confirmedRegistration(success)
    browser.navigator.globalPrivacyControl = true
    consent.chooseConsent("accepted")
    tracker.confirmedRegistration(success)
    assert.equal(scripts.length, 0)
    assert.deepEqual(conversions(), [])
  }
})

test("initialize once, disable automatic page views/personalization, and convert only on verified signup", () => {
  const { tracker, consent, scripts, commands, conversions } = fixture()
  tracker.setPublicView("landing")
  consent.chooseConsent("accepted")
  tracker.confirmedRegistration(success)
  tracker.setPublicView("signup")
  tracker.setPublicView("signup")
  tracker.confirmedRegistration({ ...success, verified: false })
  tracker.confirmedRegistration({ verified: true, signup: null })
  assert.equal(scripts.length, 1)
  assert.equal(scripts[0].src, `https://www.googletagmanager.com/gtag/js?id=${config.id}`)
  assert.equal(scripts[0].referrerPolicy, "no-referrer")
  assert.equal(commands().filter(args => args[0] === "config").length, 1)
  assert.deepEqual(commands().find(args => args[0] === "config"),
    ["config", config.id, { send_page_view: false, allow_enhanced_conversions: false }])
  assert.deepEqual(commands()[0], ["consent", "default", {
    ad_storage: "denied", analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
  }])
  assert.deepEqual(commands()[1], ["consent", "update", {
    ad_storage: "granted", analytics_storage: "denied", ad_user_data: "granted", ad_personalization: "denied",
  }])
  assert.deepEqual(commands().find(args => args[1] === "user_data"), ["set", "user_data", {}])
  assert.deepEqual(commands().find(args => args[1] === "allow_ad_personalization_signals"),
    ["set", "allow_ad_personalization_signals", false])
  tracker.confirmedRegistration(success)
  tracker.confirmedRegistration(success)
  tracker.setPublicView("login") // In-page navigation retains the queued event.
  tracker.confirmedRegistration(success)
  assert.deepEqual(conversions(), [["event", "conversion", {
    send_to: `${config.id}/${config.label}`, value: 1, currency: "CAD", transaction_id: uuid, user_data: {},
  }]])
})

test("duplicate confirmed response after reload and storage failures fail closed", () => {
  const original = fixture()
  original.consent.chooseConsent("accepted")
  original.tracker.setPublicView("signup")
  original.tracker.confirmedRegistration(success)
  const reload = fixture({}, original.browser.sessionStorage, original.browser.localStorage)
  reload.tracker.setPublicView("signup")
  reload.tracker.confirmedRegistration(success)
  assert.deepEqual(reload.conversions(), [])
  const deniedStorage = fixture()
  deniedStorage.consent.chooseConsent("accepted")
  deniedStorage.tracker.setPublicView("signup")
  deniedStorage.browser.localStorage.setItem = () => { throw Error("blocked") }
  deniedStorage.tracker.confirmedRegistration(success)
  assert.deepEqual(deniedStorage.conversions(), [])
})

test("withdrawal removes pending commands, and loaded tags are denied before authentication", () => {
  const pending = fixture()
  pending.tracker.setPublicView("signup")
  pending.consent.chooseConsent("accepted")
  pending.tracker.confirmedRegistration(success)
  pending.consent.chooseConsent("refused")
  assert.equal(pending.scripts[0].removed, true)
  assert.deepEqual(pending.conversions(), [])
  assert.equal(pending.commands().length, 1)
  assert.equal(pending.commands()[0][2].ad_storage, "denied")
  assert.equal(pending.commands()[0][2].ad_user_data, "denied")
  const loaded = fixture()
  loaded.consent.chooseConsent("accepted")
  loaded.tracker.setPublicView("signup")
  loaded.scripts[0].onload()
  assert.equal(loaded.tracker.leavePublicDocument(), true)
  loaded.browser.localStorage.setItem("camelyon_token", "synthetic")
  loaded.tracker.setPublicView("signup")
  loaded.tracker.confirmedRegistration(success)
  assert.equal(loaded.commands().at(-1)[2].ad_storage, "denied")
  assert.equal(loaded.commands().at(-1)[2].ad_user_data, "denied")
  assert.deepEqual(loaded.conversions(), [])
  const internal = fixture()
  internal.browser.localStorage.setItem("camelyon_token", "synthetic")
  internal.consent.chooseConsent("accepted")
  internal.tracker.setPublicView(null)
  assert.equal(internal.scripts.length, 0)
})

test("withdrawal from another document in the same tab revokes a restored public document", () => {
  const active = fixture()
  active.tracker.setPublicView("signup")
  active.consent.chooseConsent("accepted")
  active.scripts[0].onload()
  const privacy = fixture({}, active.browser.sessionStorage, active.browser.localStorage)
  privacy.consent.chooseConsent("refused")
  active.browser.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }))
  active.tracker.confirmedRegistration(success)
  assert.deepEqual(active.conversions(), [])
  assert.equal(active.commands().at(-1)[2].ad_storage, "denied")
  assert.equal(active.commands().at(-1)[2].ad_user_data, "denied")
})

const campaignSuffix = "utm_source=youtube&utm_medium=paid_video&utm_id=12345678901234567890"

test("resolved Demand Gen campaign URLs allow Google click and campaign identifiers after consent", () => {
  for (const extras of ["", "&gclid=CjwKCAiABC123456789", "&gbraid=0AAAAABC123456789",
    "&wbraid=0AAAAxyz123456789", "&dclid=AbCdEf123456789&gclsrc=aw.ds",
    "&gclid=CjwKCAiABC123456789&gbraid=0AAAAABC123456789&wbraid=0AAAAxyz123456789&gad_source=1&gad_campaignid=12345678901234567890"]) {
    for (const language of ["en", "fr", "es"]) {
      const { browser, doc, tracker, consent, scripts, conversions } = fixture()
      const url = origin + "/" + language + "?" + campaignSuffix + extras
      browser.location.href = url
      doc.referrer = "https://www.youtube.com/"
      tracker.setPublicView("landing")
      assert.equal(scripts.length, 0)
      consent.chooseConsent("accepted")
      assert.equal(scripts.length, 1, url)
      tracker.setPublicView("signup")
      tracker.confirmedRegistration(success)
      assert.equal(conversions().length, 1)
      assert.equal(browser.location.href, url)
      assert.deepEqual(conversions()[0][2].user_data, {})
    }
  }
})

test("text campaign values, unresolved macros and unsafe advertising URL values still fail closed", () => {
  for (const query of [
    "utm_source=youtube&utm_medium=paid_video&utm_campaign=erp_ghana_en_v1&utm_content=video_01",
    "utm_source=youtube&utm_medium=paid_video&utm_id=%7Bcampaignid%7D",
    campaignSuffix + "&utm_content=video_01",
    campaignSuffix + "&gclid=bad%40example.invalid",
    campaignSuffix + "&gclid=CjwKCAiABC123456789&email=private%40example.invalid",
    campaignSuffix.replace("12345678901234567890", "not-numeric"),
  ]) {
    const { browser, tracker, consent, scripts, conversions } = fixture()
    browser.location.href = origin + "/en?" + query
    tracker.setPublicView("signup")
    consent.chooseConsent("accepted")
    tracker.confirmedRegistration(success)
    assert.equal(scripts.length, 0, query)
    assert.deepEqual(conversions(), [])
  }
})

test("safe public campaign URLs only, and a failed Google script cannot prevent Meta", () => {
  const { browser, doc, tracker, consent, scripts, conversions } = fixture()
  const meta = createMetaPixel({ built: true, deployment: "production", productionId: "1882145179608617" }, browser, doc, consent)
  const unsub = meta.subscribe(() => {})
  tracker.setPublicView("signup")
  meta.setPublicView("signup")
  browser.location.href = origin + "/fr?email=private%40example.invalid"
  consent.chooseConsent("accepted")
  assert.equal(scripts.length, 0)
  browser.location.href = origin + "/fr?gclid=abcDEFGHIJK123&utm_source=youtube&utm_campaign=123"
  tracker.setPublicView("signup")
  assert.equal(scripts.length, 1)
  scripts[0].onerror()
  tracker.confirmedRegistration(success)
  assert.deepEqual(conversions(), [])
  browser.location.href = origin + "/fr"
  meta.setPublicView("signup")
  meta.confirmedRegistration(success)
  assert.equal(browser.fbq.queue.filter(c => c[2] === "CompleteRegistration").length, 1)
  unsub()
})
