import { useEffect, useRef, useSyncExternalStore } from "react"
import { useI18n } from "../i18n/I18nContext"
import { marketingTracking } from "../utils/marketingTracking"

const contact = "contact@cameleyondynamics.com"
const notices = {
  en: {
    title: "Privacy and marketing cookies",
    home: "Back to home",
    purpose: "Why we use marketing cookies",
    measurementText: "Accepting authorizes third-party advertising measurement services to store advertising identifiers and use advertising measurement data to attribute confirmed registrations to ad clicks. We use these tools for measurement, without enabling personalized advertising, separate analytics storage or automatic collection of registration fields.",
    purposeText: "With your permission, CAMELEYON Dynamics uses optional third-party marketing cookies and similar technologies to measure which advertising campaigns lead to visits and confirmed registrations on CAMELEYON ERP.",
    data: "What may be shared",
    internalText: "Separately from optional third-party cookies, CAMELEYON Dynamics measures visits and signup outcomes internally using a pseudonymous browser identifier, country and a broad acquisition channel inferred from campaign links. Only the channel category is retained, not the raw campaign URL or click identifiers. Internal statistics do not depend on your third-party cookie choice; Do Not Track is respected and Global Privacy Control prevents channel attribution.",
    dataText: "Third-party advertising measurement services may receive the public page address, campaign and cookie identifiers, browser and device information, IP address and measurement events, such as a visit or a confirmed registration. A registration measurement may include an opaque identifier used to prevent duplicate counting. We do not send names, email addresses, telephone numbers, business details, passwords, verification codes or payment details through this tracking. Enhanced conversions are not enabled.",
    choice: "Your choice",
    choiceText: "Marketing measurement is off unless you accept it. Refusing does not affect access to the service. Your choice lasts for the current tab session. To withdraw consent, open Privacy from the footer in the tab where you accepted. Withdrawal stops future tracking in that tab but does not undo data already sent.",
    withdraw: "Withdraw marketing consent",
    disabled: "Marketing measurement is off for this session.",
    questions: "Contact",
    questionsText: "For questions about marketing data, recipients, retention or your privacy choices, email us at",
  },
  fr: {
    title: "Confidentialité et cookies marketing",
    home: "Retour à l’accueil",
    purpose: "Pourquoi nous utilisons ces cookies",
    measurementText: "Votre accord autorise les services tiers de mesure publicitaire à conserver des identifiants publicitaires et à utiliser les données de mesure pour attribuer les inscriptions confirmées aux clics sur les annonces. Nous utilisons ces outils à des fins de mesure, sans activer la publicité personnalisée, le stockage distinct à des fins d’analyse ni la collecte automatique des champs d’inscription.",
    purposeText: "Avec votre accord, CAMELEYON Dynamics utilise des cookies marketing facultatifs de services tiers, ainsi que des technologies similaires, pour mesurer quelles campagnes publicitaires génèrent des visites et des inscriptions confirmées sur CAMELEYON ERP.",
    data: "Ce qui peut être partagé",
    internalText: "Indépendamment des cookies tiers facultatifs, CAMELEYON Dynamics mesure en interne les visites et les résultats d’inscription à l’aide d’un identifiant pseudonyme de navigateur, du pays et d’un canal d’acquisition général déduit des liens de campagne. Seule la catégorie du canal est conservée, sans l’URL de campagne ni les identifiants de clic bruts. Ces statistiques internes ne dépendent pas de votre choix concernant les cookies tiers; Do Not Track est respecté et Global Privacy Control empêche l’attribution du canal.",
    dataText: "Les services tiers de mesure publicitaire peuvent recevoir l’adresse de la page publique, les identifiants de campagne et de cookies, des informations sur le navigateur et l’appareil, l’adresse IP et des événements de mesure, comme une visite ou une inscription confirmée. La mesure d’une inscription peut inclure un identifiant opaque pour éviter les doublons. Ce suivi ne transmet ni nom, ni adresse e-mail, ni numéro de téléphone, ni informations sur l’entreprise, ni mot de passe, ni code de vérification, ni données de paiement. Les conversions améliorées ne sont pas activées.",
    choice: "Votre choix",
    choiceText: "La mesure marketing reste désactivée sans votre accord. Un refus ne change pas votre accès au service. Votre choix est conservé pendant la session de l’onglet. Pour retirer votre accord, ouvrez Confidentialité depuis le pied de page dans l’onglet où vous avez accepté. Le retrait arrête le suivi dans cet onglet, sans annuler les envois déjà effectués.",
    withdraw: "Retirer le consentement marketing",
    disabled: "La mesure marketing est désactivée pour cette session.",
    questions: "Contact",
    questionsText: "Pour toute question sur les données marketing, leurs destinataires, leur conservation ou vos choix de confidentialité, écrivez-nous à",
  },
  es: {
    title: "Privacidad y cookies de marketing",
    home: "Volver al inicio",
    purpose: "Por qué usamos estas cookies",
    measurementText: "Al aceptar, autoriza a los servicios de terceros de medición publicitaria a almacenar identificadores publicitarios y usar datos de medición para atribuir registros confirmados a clics en anuncios. Utilizamos estas herramientas para la medición, sin habilitar la publicidad personalizada, el almacenamiento separado para análisis ni la recopilación automática de campos de registro.",
    purposeText: "Con tu permiso, CAMELEYON Dynamics usa cookies de marketing opcionales de servicios de terceros y tecnologías similares para medir qué campañas publicitarias generan visitas y registros confirmados en CAMELEYON ERP.",
    data: "Qué información se puede compartir",
    internalText: "Independientemente de las cookies opcionales de terceros, CAMELEYON Dynamics mide internamente las visitas y los resultados del registro mediante un identificador seudónimo del navegador, el país y un canal general de adquisición inferido de los enlaces de campaña. Solo se conserva la categoría del canal, no la URL ni los identificadores de clic originales. Estas estadísticas internas no dependen de tu elección sobre las cookies de terceros; se respeta Do Not Track y Global Privacy Control impide la atribución del canal.",
    dataText: "Los servicios de terceros de medición publicitaria pueden recibir la dirección de la página pública, identificadores de campañas y cookies, datos del navegador y del dispositivo, la dirección IP y eventos como una visita o un registro confirmado. La medición de un registro puede incluir un identificador opaco para evitar duplicados. Este seguimiento no envía nombres, correos electrónicos, números de teléfono, información empresarial, contraseñas, códigos de verificación ni datos de pago. Las conversiones mejoradas no están activadas.",
    choice: "Tu elección",
    choiceText: "La medición de marketing está desactivada si no la aceptas. Rechazarla no afecta el acceso al servicio. Tu elección se mantiene durante la sesión de la pestaña. Para retirar tu consentimiento, abre Privacidad desde el pie de página en la pestaña donde lo aceptaste. Esto detiene el seguimiento en esa pestaña sin anular los datos ya enviados.",
    withdraw: "Retirar el consentimiento de marketing",
    disabled: "La medición de marketing está desactivada para esta sesión.",
    questions: "Contacto",
    questionsText: "Si tienes preguntas sobre los datos de marketing, sus destinatarios, su conservación o tus preferencias de privacidad, escríbenos a",
  },
}

function MarketingPrivacyChoice({ tracker, text }: {
  tracker: NonNullable<typeof marketingTracking>
  text: (typeof notices)[keyof typeof notices]
}) {
  const choice = useSyncExternalStore(tracker.subscribe, tracker.readConsent, () => null)
  const statusRef = useRef<HTMLParagraphElement>(null)
  return (
    <div className="marketing-privacy-choice">
      {choice === "accepted" && (
        <button type="button" onClick={() => {
          tracker.chooseConsent("refused")
          statusRef.current?.focus()
        }}>{text.withdraw}</button>
      )}
      <p role="status" tabIndex={-1} ref={statusRef}>{choice === "refused" ? text.disabled : ""}</p>
    </div>
  )
}

export default function MarketingPrivacyPage() {
  const { language } = useI18n()
  const text = notices[language]

  useEffect(() => {
    document.title = `${text.title} | CAMELEYON ERP`
  }, [text.title])

  return (
    <main className="public-page marketing-privacy-page">
      <header>
        <a className="public-brand-link" href={`/${language}`}>
          <img src="/icon.png" alt="" width={38} height={38} />
          <span>CAMELEYON ERP</span>
        </a>
      </header>
      <h1>{text.title}</h1>
      <section aria-labelledby="privacy-purpose">
        <h2 id="privacy-purpose">{text.purpose}</h2>
        <p>{text.purposeText}</p>
        <p>{text.measurementText}</p>
      </section>
      <section aria-labelledby="privacy-data">
        <h2 id="privacy-data">{text.data}</h2>
        <p>{text.dataText}</p>
        <p>{text.internalText}</p>
      </section>
      <section aria-labelledby="privacy-choice">
        <h2 id="privacy-choice">{text.choice}</h2>
        <p>{text.choiceText}</p>
        {marketingTracking?.isAvailable() && <MarketingPrivacyChoice tracker={marketingTracking} text={text} />}
      </section>
      <section aria-labelledby="privacy-contact">
        <h2 id="privacy-contact">{text.questions}</h2>
        <p>{text.questionsText} <a href={`mailto:${contact}`}>{contact}</a>.</p>
      </section>
      <a href={`/${language}`}>{text.home}</a>
    </main>
  )
}
