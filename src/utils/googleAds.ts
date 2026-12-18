import { googleAdsConfig, resolveGoogleAdsDestination, type GoogleAdsConfig } from "./googleAdsConfig.ts"
import { marketingConsent, type MarketingConsentStore } from "./marketingConsent.ts"

type PublicView = "landing" | "signup" | "login"
type Verification = { verified: boolean; signup: { companyId: number } | null }
type Tag = (...args: unknown[]) => void
type AdsWindow = Window & {
  dataLayer?: unknown[]
  gtag?: Tag
  navigator: Navigator & { globalPrivacyControl?: boolean }
}

const denied = {
  ad_storage: "denied", analytics_storage: "denied",
  ad_user_data: "denied", ad_personalization: "denied",
}
const measurementConsent = { ...denied, ad_storage: "granted", ad_user_data: "granted" }

function safePageUrl(url: URL) {
  if (url.username || url.password || !/^\/(en\/?|fr\/?|es\/?)?$/.test(url.pathname) ||
    !["", "#features", "#plans", "#platform-preview"].includes(url.hash)) return false
  for (const [key, value] of url.searchParams) {
    if (["gclid", "dclid", "gbraid", "wbraid", "fbclid"].includes(key) && /^[A-Za-z0-9_-]{10,512}$/.test(value)) continue
    if (["gad_source", "gad_campaignid", "utm_id", "utm_campaign", "utm_content", "utm_term"].includes(key) && /^\d{1,24}$/.test(value)) continue
    if (key === "gclsrc" && /^(aw|ds|aw\.ds|3p\.ds)$/.test(value)) continue
    if (key === "utm_source" && /^(google|youtube|adwords|fb|ig|facebook|instagram|meta)$/i.test(value)) continue
    if (key === "utm_medium" && /^(cpc|ppc|paid|video|paid_video|display|paid_social|social|ads)$/i.test(value)) continue
    return false
  }
  return true
}

function safeReferrer(referrer: string, origin: string) {
  if (!referrer) return true
  const url = new URL(referrer)
  return url.origin === origin ? safePageUrl(url) :
    url.protocol === "https:" && url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password
}

export function createGoogleAds(config: GoogleAdsConfig, browser: AdsWindow, doc: Document, consent: MarketingConsentStore) {
  let view: PublicView | null = null
  let tag: Tag | null = null
  let script: HTMLScriptElement | null = null
  let layer: unknown[] | null = null
  let status: "idle" | "loading" | "loaded" | "failed" = "idle"
  let started = false
  let granted = false

  function destination() {
    if (browser.navigator.globalPrivacyControl || browser.navigator.doNotTrack === "1") return null
    return resolveGoogleAdsDestination(config, new URL(browser.location.href))
  }

  function revoke() {
    if (!tag || !granted) return
    granted = false
    if (status === "loading") {
      // Remove unsent commands before the asynchronous script can process them.
      if (layer) layer.length = 0
      tag("consent", "default", denied)
      script?.remove()
      status = "failed"
    } else if (status === "loaded") {
      tag("consent", "update", denied)
    }
  }

  function initialize(id: string) {
    if (status === "failed") return null
    if (tag) return tag
    if (browser.gtag || browser.dataLayer) return null
    const queue: unknown[] = []
    layer = browser.dataLayer = queue
    // Google's bootstrap uses an arguments object rather than an ordinary array.
    // eslint-disable-next-line prefer-rest-params
    const gtag: Tag = function () { queue.push(arguments) }
    tag = browser.gtag = gtag
    gtag("consent", "default", denied)
    gtag("consent", "update", measurementConsent)
    gtag("set", "allow_ad_personalization_signals", false)
    gtag("set", "user_data", {})
    gtag("js", new Date())
    gtag("config", id, { send_page_view: false, allow_enhanced_conversions: false })
    granted = true
    script = doc.createElement("script")
    script.async = true
    script.referrerPolicy = "no-referrer"
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`
    script.onload = () => { if (status === "loading") status = "loaded" }
    script.onerror = () => { status = "failed"; granted = false; queue.length = 0 }
    status = "loading"
    started = true
    try { doc.head.appendChild(script) }
    catch { status = "failed"; granted = false; queue.length = 0; return null }
    return gtag
  }

  function context() {
    const target = destination()
    const url = new URL(browser.location.href)
    if (!target || !view || consent.readConsent() !== "accepted" ||
      browser.localStorage.getItem("camelyon_token") || !safePageUrl(url) || !safeReferrer(doc.referrer, url.origin)) {
      revoke()
      return null
    }
    const tracker = initialize(target.id)
    if (!tracker) return null
    if (!granted) {
      tracker("consent", "update", measurementConsent)
      granted = true
    }
    return { tracker, ...target }
  }

  function sync() {
    try { context() } catch { /* Never block business workflows. */ }
  }

  const unsubscribe = consent.subscribe(sync)
  return {
    isAvailable: () => destination() !== null,
    setPublicView(next: PublicView | null) { view = next; sync() },
    // A script cannot be unloaded safely after execution. Use a fresh document before ERP rendering.
    leavePublicDocument() {
      view = null
      try { revoke() } catch { /* A failed SDK must not block authentication. */ }
      return started
    },
    confirmedRegistration(response: Verification) {
      try {
        const companyId = response.signup?.companyId
        if (response.verified !== true || !companyId || !Number.isSafeInteger(companyId) || companyId < 1 || view !== "signup") return
        const active = context()
        if (!active) return
        const key = `cameleyon-google-registration:${active.id}/${active.label}:${companyId}`
        if (browser.localStorage.getItem(key)) return
        const transactionId = browser.crypto.randomUUID()
        browser.localStorage.setItem(key, transactionId)
        if (browser.localStorage.getItem(key) !== transactionId) return
        active.tracker("event", "conversion", {
          send_to: `${active.id}/${active.label}`, value: 1.0, currency: "CAD", transaction_id: transactionId, user_data: {},
        })
      } catch { /* Delivery is best effort and registration remains successful. */ }
    },
    dispose: unsubscribe,
  }
}

export const googleAds = googleAdsConfig && marketingConsent && typeof window !== "undefined"
  ? createGoogleAds(googleAdsConfig, window, document, marketingConsent) : null

// Returning from the privacy page may restore the earlier document from the back/forward cache.
// Once refusal is stored, discard a document that previously loaded the Google script.
if (googleAds && marketingConsent) {
  const consent = marketingConsent
  const tracker = googleAds
  consent.subscribe(() => {
    if (consent.readConsent() === "refused" && consent.isRefusalPersisted()
      && tracker.leavePublicDocument()) window.location.reload()
  })
}
