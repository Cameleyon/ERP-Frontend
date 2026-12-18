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
    sharing: "En acceptant, vous autorisez le partage de données de mesure publicitaire (identifiants de clic et de cookies, données de navigation et d’appareil) avec Google et Meta. La personnalisation des annonces Google et la transmission des champs d’inscription à Google ne sont pas activées.",
    allow: "Accepter", decline: "Refuser", privacy: "Confidentialité",
  } : language === "es" ? {
    title: "Preferencias de marketing",
    description: "Utilizamos cookies de marketing opcionales de Google Ads y Meta para medir el rendimiento de nuestros anuncios y mejorar nuestras campañas. Puede aceptar o rechazar estas cookies.",
    sharing: "Al aceptar, autoriza compartir con Google y Meta datos de medición publicitaria (identificadores de clics y cookies, datos de navegación y del dispositivo). La personalización de anuncios de Google y el envío de los campos de registro a Google no están habilitados.",
    allow: "Aceptar", decline: "Rechazar", privacy: "Privacidad",
  } : {
    title: "Marketing preferences",
    description: "We use optional marketing cookies from Google Ads and Meta to measure advertising performance and improve our campaigns. You can accept or decline these cookies.",
    sharing: "By accepting, you allow advertising measurement data (click and cookie identifiers, browsing and device information) to be shared with Google and Meta. Google Ads personalization and sending registration fields to Google are not enabled.",
    allow: "Accept", decline: "Decline", privacy: "Privacy details",
  }

  return (
    <aside className="marketing-preferences" aria-label={text.title}>
      <section className="marketing-preferences-panel" aria-labelledby="marketing-preferences-title">
        <h2 id="marketing-preferences-title">{text.title}</h2>
        <p>{text.description} {text.sharing} <a href={`/${language}/privacy`} target="_blank" rel="noopener noreferrer">{text.privacy}</a></p>
        <div className="marketing-preferences-actions">
          <button type="button" onClick={() => tracker.chooseConsent("refused")}>{text.decline}</button>
          <button type="button" onClick={() => tracker.chooseConsent("accepted")}>{text.allow}</button>
        </div>
      </section>
    </aside>
  )
}
