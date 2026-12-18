import { googleAdsConfig, resolveGoogleAdsDestination } from "./googleAdsConfig.ts"

const LEGACY_KEY = "cameleyon-marketing-consent-session-v1"
const GOOGLE_KEY = "cameleyon-marketing-consent-session-v2"
const MEASUREMENT_KEY = "cameleyon-marketing-consent-session-v3"
const CONSENT_EVENT = "cameleyon:marketing-consent"
export type MarketingChoice = "accepted" | "refused"
type ConsentWindow = Pick<Window, "sessionStorage" | "addEventListener" | "removeEventListener" | "dispatchEvent">

export function createMarketingConsent(browser: ConsentWindow, renewForGoogle = false) {
  let memory: MarketingChoice | null = null
  function saved(key: string): MarketingChoice | null {
    try {
      const value = browser.sessionStorage.getItem(key)
      return value === "accepted" || value === "refused" ? value : null
    } catch { return null }
  }

  function readConsent(): MarketingChoice | null {
    if (memory) return memory
    const updated = saved(MEASUREMENT_KEY)
    if (updated) return updated
    const legacy = saved(GOOGLE_KEY) ?? saved(LEGACY_KEY)
    return renewForGoogle && legacy === "accepted" ? null : legacy
  }

  return {
    readConsent,
    isRefusalPersisted: () => (saved(MEASUREMENT_KEY) ?? saved(GOOGLE_KEY) ?? saved(LEGACY_KEY)) === "refused",
    chooseConsent(choice: MarketingChoice) {
      memory = choice
      try {
        const key = renewForGoogle || saved(MEASUREMENT_KEY) ? MEASUREMENT_KEY :
          saved(GOOGLE_KEY) ? GOOGLE_KEY : LEGACY_KEY
        browser.sessionStorage.setItem(key, choice)
        if (browser.sessionStorage.getItem(key) === choice) memory = null
      } catch { /* Current-document choice remains effective. */ }
      browser.dispatchEvent(new Event(CONSENT_EVENT))
    },
    subscribe(listener: () => void) {
      const storage = (event: StorageEvent) => {
        if (event.key === null || event.key === LEGACY_KEY || event.key === GOOGLE_KEY || event.key === MEASUREMENT_KEY) listener()
      }
      const pageshow = (event: PageTransitionEvent) => { if (event.persisted) listener() }
      browser.addEventListener("storage", storage as EventListener)
      browser.addEventListener("pageshow", pageshow as EventListener)
      browser.addEventListener(CONSENT_EVENT, listener)
      return () => {
        browser.removeEventListener("storage", storage as EventListener)
        browser.removeEventListener("pageshow", pageshow as EventListener)
        browser.removeEventListener(CONSENT_EVENT, listener)
      }
    },
  }
}

export type MarketingConsentStore = ReturnType<typeof createMarketingConsent>
export const marketingConsent = typeof window === "undefined" ? null : createMarketingConsent(window,
  !!googleAdsConfig && !!resolveGoogleAdsDestination(googleAdsConfig, new URL(window.location.href)))
