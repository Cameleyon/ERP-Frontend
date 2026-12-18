import { marketingConsent } from "./marketingConsent.ts"
import { metaPixel } from "./metaPixel.ts"
import { googleAds } from "./googleAds.ts"

export const marketingTracking = marketingConsent && {
  isAvailable: () => !!(metaPixel?.isAvailable() || googleAds?.isAvailable()),
  readConsent: marketingConsent.readConsent,
  chooseConsent: marketingConsent.chooseConsent,
  subscribe: marketingConsent.subscribe,
}

// Each provider listens to the same choice independently of the UI's lifetime.
if (metaPixel) metaPixel.subscribe(() => {})
