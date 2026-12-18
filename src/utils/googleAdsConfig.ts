declare const __VERCEL_ENV__: string

export const PRODUCTION_ADS_ID = "AW-18641747658"
const PRODUCTION_LABEL = "jTlYCIOf-84dEMr9iblF"
const PRODUCTION_ORIGIN = "https://erp.cameleyondynamics.com"

export type GoogleAdsConfig = {
  built: boolean
  deployment: string
  enabled?: string
  customerDataDisabledConfirmed?: string
  id?: string
  label?: string
  testId?: string
  testLabel?: string
  testHost?: string
}

export function resolveGoogleAdsDestination(config: GoogleAdsConfig, url: URL) {
  if (!config.built || config.enabled !== "true" || config.customerDataDisabledConfirmed !== "true" ||
      url.protocol !== "https:" || url.port) return null
  if (config.deployment === "production" && url.origin === PRODUCTION_ORIGIN &&
      config.id === PRODUCTION_ADS_ID && config.label === PRODUCTION_LABEL) {
    return { id: config.id, label: config.label }
  }
  if (config.deployment === "preview" && url.hostname === config.testHost &&
      url.hostname.endsWith(".vercel.app") && config.testId !== PRODUCTION_ADS_ID &&
      /^AW-\d{5,24}$/.test(config.testId ?? "") && /^[A-Za-z0-9_-]{1,100}$/.test(config.testLabel ?? "")) {
    return { id: config.testId!, label: config.testLabel! }
  }
  return null
}

export const googleAdsConfig: GoogleAdsConfig | null = typeof window === "undefined" ? null : {
  built: import.meta.env.PROD && import.meta.env.MODE === "production",
  deployment: __VERCEL_ENV__,
  enabled: import.meta.env.VITE_GOOGLE_ADS_ENABLED,
  customerDataDisabledConfirmed: import.meta.env.VITE_GOOGLE_ADS_CUSTOMER_DATA_DISABLED_CONFIRMED,
  id: import.meta.env.VITE_GOOGLE_ADS_ID,
  label: import.meta.env.VITE_GOOGLE_ADS_CONVERSION_LABEL,
  testId: import.meta.env.VITE_GOOGLE_ADS_TEST_ID,
  testLabel: import.meta.env.VITE_GOOGLE_ADS_TEST_CONVERSION_LABEL,
  testHost: import.meta.env.VITE_GOOGLE_ADS_TEST_HOST,
}
