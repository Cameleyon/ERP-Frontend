import { useSyncExternalStore } from "react"
import { useAuth } from "../../auth/AuthContext"
import { useI18n } from "../../i18n/I18nContext"
import { marketingTracking } from "../../utils/marketingTracking"

const tracker = marketingTracking

export default function MarketingConsent() {
  if (!tracker?.isAvailable()) return null
  return <ConsentControls tracker={tracker} />
}

function ConsentControls({ tracker }: { tracker: NonNullable<typeof marketingTracking> }) {
  const { isAuthenticated, isLoading } = useAuth()
  const { language } = useI18n()
  const choice = useSyncExternalStore(tracker.subscribe, tracker.readConsent, () => null)
  if (isLoading || isAuthenticated || choice !== null) return null
  const text = language === "fr" ? {
    title: "Préférences marketing",
    description: "Nous utilisons des cookies marketing facultatifs de Google Ads et de Meta pour mesurer les performances de nos publicités et améliorer nos campagnes. Vous pouvez accepter ou refuser ces cookies.",
    allow: "Accepter", decline: "Refuser", privacy: "Confidentialité",
  } : language === "es" ? {
    title: "Preferencias de marketing",
    description: "Utilizamos cookies de marketing opcionales de Google Ads y Meta para medir el rendimiento de nuestros anuncios y mejorar nuestras campañas. Puede aceptar o rechazar estas cookies.",
    allow: "Aceptar", decline: "Rechazar", privacy: "Privacidad",
  } : {
    title: "Marketing preferences",
    description: "We use optional marketing cookies from Google Ads and Meta to measure advertising performance and improve our campaigns. You can accept or decline these cookies.",
    allow: "Accept", decline: "Decline", privacy: "Privacy details",
  }

  return (
    <aside className="marketing-preferences" aria-label={text.title}>
      <section className="marketing-preferences-panel" aria-labelledby="marketing-preferences-title">
        <h2 id="marketing-preferences-title">{text.title}</h2>
        <p>{text.description} <a href={`/${language}/privacy`} target="_blank" rel="noopener noreferrer">{text.privacy}</a></p>
        <div className="marketing-preferences-actions">
          <button type="button" onClick={() => tracker.chooseConsent("refused")}>{text.decline}</button>
          <button type="button" onClick={() => tracker.chooseConsent("accepted")}>{text.allow}</button>
        </div>
      </section>
    </aside>
  )
}
