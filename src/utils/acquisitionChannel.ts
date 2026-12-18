export type AcquisitionChannel = "GOOGLE" | "META"

const googleSources = new Set(["google", "youtube", "adwords"])
const metaSources = new Set(["meta", "facebook", "instagram", "fb", "ig", "messenger", "msg", "an"])
const clickId = /^[A-Za-z0-9_-]{10,512}$/

// Keep only a coarse source category, never a URL, campaign name or click ID.
export function classifyAcquisitionChannel(search: string): AcquisitionChannel | null {
  const params = new URLSearchParams(search)
  const sources = params.getAll("utm_source").map(source => source.toLowerCase())
  const google = sources.some(source => googleSources.has(source)) ||
    ["gclid", "gbraid", "wbraid", "dclid"].some(key => params.getAll(key).some(value => clickId.test(value)))
  const meta = sources.some(source => metaSources.has(source)) ||
    params.getAll("fbclid").some(value => clickId.test(value))
  if (google === meta) return null
  return google ? "GOOGLE" : "META"
}

const storageKey = "cameleyon-acquisition-channel"
type Session = Pick<Storage, "getItem" | "setItem" | "removeItem">

export function createAcquisitionChannel(search: string, storage: Session) {
  const incoming = classifyAcquisitionChannel(search)
  // An explicit but ambiguous campaign must not inherit an earlier campaign.
  const explicit = [...new URLSearchParams(search).keys()].some(key =>
    ["utm_source", "gclid", "gbraid", "wbraid", "dclid", "fbclid"].includes(key))
  let current: AcquisitionChannel | null = null
  return {
    read(allowed: boolean): AcquisitionChannel | null {
      try {
        if (!allowed) {
          current = null
          storage.removeItem(storageKey)
          return null
        }
        if (explicit) current = incoming
        else {
          const saved = storage.getItem(storageKey)
          if (saved === "GOOGLE" || saved === "META") current = saved
        }
        if (current) storage.setItem(storageKey, current)
        else storage.removeItem(storageKey)
      } catch { if (allowed && explicit) current = incoming }
      return current
    },
  }
}
