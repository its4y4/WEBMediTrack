import { useCallback, useEffect, useRef, useState } from 'react'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'
import BoutonNotificationsPush from './BoutonNotificationsPush.jsx'
import { lireEtatPush } from './notificationsPush.js'
import './ClocheNotifications.css'
import { useConfirmer } from './Confirmation.jsx'

/*
 * The notifications (in-app). Two display modes:
 *   affichage="cloche" : the bell in the header, with the unread count and a drop-down list
 *   affichage="page"   : the same list as a full page (tutor "Notifications" page)
 *
 * The buttons shown come from Laravel ("actions" of each notification),
 * and Laravel checks the permissions again on every action.
 */

const intervalleActualisation = 30_000 // the engine runs every minute: 30 s is enough

const statutsPrise = {
  taken: 'Confirmée',
  skipped: 'Non prise',
  missed: 'Sans réponse',
  pending: 'À confirmer',
}

function afficherHeure(dateIso, locale) {
  const date = new Date(dateIso)
  const memeJour = date.toDateString() === new Date().toDateString()

  return new Intl.DateTimeFormat(locale, memeJour
    ? { timeStyle: 'short' }
    : { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

export default function ClocheNotifications({ token, role, affichage = 'cloche', ouvrirPatients, ouvrirNotification, idUtilisateur }) {
  const confirmer = useConfirmer()
  const { t, locale } = useLangue()
  const [notifications, setNotifications] = useState(null)
  const [nonLues, setNonLues] = useState(0)
  const [ouvert, setOuvert] = useState(false)
  const [enCours, setEnCours] = useState(null)
  const [message, setMessage] = useState('')
  const zoneRef = useRef(null)

  const appeler = useCallback((chemin, options = {}) => fetch(`${urlApi}${chemin}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  }), [token])

  // Increase "version" to reload the list right away (after an answer, for example)
  const [version, setVersion] = useState(0)
  const recharger = () => setVersion((valeur) => valeur + 1)

  // Load now, then every 30 s (and again whenever "version" changes)
  useEffect(() => {
    const controleur = new AbortController()

    async function charger() {
      try {
        const reponse = await appeler('/notifications', { signal: controleur.signal, cache: 'no-store' })
        if (!reponse.ok || controleur.signal.aborted) return

        const resultat = await reponse.json()
        if (controleur.signal.aborted) return

        setNotifications(Array.isArray(resultat?.data) ? resultat.data : [])
        setNonLues(Number(resultat?.unread_count) || 0)
      } catch {
        // network error: keep the last list, the next refresh will try again
      }
    }

    charger()
    const minuterie = window.setInterval(charger, intervalleActualisation)

    return () => {
      controleur.abort()
      window.clearInterval(minuterie)
    }
  }, [appeler, version])

  // As soon as the space opens (the bell is in every header): if this browser still
  // receives the notifications of ANOTHER user, stop them (see lireEtatPush)
  useEffect(() => {
    lireEtatPush(token).catch(() => {})
  }, [token])

  // Messages from the service worker (public/sw.js): a push arrived, or a dose was
  // answered from a push button -> reload the list (and today's doses) right away
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    function surMessage(event) {
      const type = event.data?.type
      if (type !== 'meditrack:push-received' && type !== 'meditrack:dose-answered') return

      if (type === 'meditrack:dose-answered') {
        window.dispatchEvent(new Event('meditrack:dose-answered'))
      }
      setVersion((valeur) => valeur + 1)
    }

    navigator.serviceWorker.addEventListener('message', surMessage)
    return () => navigator.serviceWorker.removeEventListener('message', surMessage)
  }, [])

  // Bell mode: close with Escape or a click outside
  useEffect(() => {
    if (affichage !== 'cloche' || !ouvert) return

    function fermerSiExterieur(event) {
      if (!zoneRef.current?.contains(event.target)) setOuvert(false)
    }
    function fermerAvecEchap(event) {
      if (event.key === 'Escape') setOuvert(false)
    }

    document.addEventListener('mousedown', fermerSiExterieur)
    document.addEventListener('keydown', fermerAvecEchap)
    return () => {
      document.removeEventListener('mousedown', fermerSiExterieur)
      document.removeEventListener('keydown', fermerAvecEchap)
    }
  }, [affichage, ouvert])

  async function marquerLue(notification) {
    if (notification.read_at) return

    const reponse = await appeler(`/notifications/${notification.id}/read`, { method: 'PATCH' })
    if (reponse.ok) {
      const resultat = await reponse.json()
      setNonLues(Number(resultat?.unread_count) || 0)
      setNotifications((liste) => liste?.map((element) => element.id === notification.id
        ? { ...element, read_at: new Date().toISOString() }
        : element))
    }
  }

  async function toutMarquerLu() {
    const reponse = await appeler('/notifications/read-all', { method: 'PATCH' })
    if (reponse.ok) {
      setNonLues(0)
      setNotifications((liste) => liste?.map((element) => ({
        ...element,
        read_at: element.read_at ?? new Date().toISOString(),
      })))
    }
  }

  // Answer the dose from the notification (POST /api/doses, same rules as the dashboard)
  async function repondre(notification, statut) {
    // A tutor answers on the patient's behalf: ask first
    if (role === 'tutor') {
      const question = statut === 'taken'
        ? 'Confirmer que cette prise a été effectuée ?'
        : 'Confirmer que cette prise n’a pas été effectuée ?'
      const accord = await confirmer({
        titre: 'Répondre à la place du patient',
        message: t(question),
        confirmer: statut === 'taken' ? 'Oui, prise effectuée' : 'Oui, non prise',
      })
      if (!accord) return
    }

    setEnCours(notification.id)
    setMessage('')

    try {
      const reponse = await appeler('/doses', {
        method: 'POST',
        body: JSON.stringify({ dose_record_id: notification.dose_record_id, status: statut }),
      })
      const resultat = await reponse.json().catch(() => ({}))

      if (!reponse.ok) {
        setMessage(resultat.message ?? 'Enregistrement impossible.')
        recharger()
        return
      }

      if (statut === 'taken' && resultat?.stock?.needs_correction) {
        setMessage('Prise enregistrée. Le stock enregistré était insuffisant : pensez à le mettre à jour dans « Mes médicaments ».')
      }

      await marquerLue(notification)
      // Tell the dashboard to reload today's doses right away
      window.dispatchEvent(new Event('meditrack:dose-answered'))
      recharger()
    } catch {
      setMessage('Impossible de joindre Laravel.')
    } finally {
      setEnCours(null)
    }
  }

  // "Voir": the space decides where to go (the patient's file on the alert,
  // the invitations, Mes médicaments…); otherwise the patients page
  function voir(notification) {
    marquerLue(notification)
    setOuvert(false)
    if (ouvrirNotification) ouvrirNotification(notification)
    else ouvrirPatients?.()
  }

  // Tutor: accept or decline an invitation right from the notification
  async function repondreInvitation(notification, decision) {
    if (decision === 'decline') {
      const accord = await confirmer({
        titre: 'Refuser l’invitation',
        message: t('Vous ne pourrez pas suivre ce patient, sauf s’il vous invite à nouveau.'),
        confirmer: 'Oui, refuser',
      })
      if (!accord) return
    }

    setEnCours(notification.id)
    setMessage('')

    try {
      const reponse = await appeler(`/care-links/${notification.care_relationship_id}/${decision}`, { method: 'POST' })
      const resultat = await reponse.json().catch(() => ({}))
      setMessage(resultat.message ?? (reponse.ok ? '' : 'Réponse impossible.'))

      if (reponse.ok) {
        await marquerLue(notification)
        // The home page (invitations + patients) reloads right away
        window.dispatchEvent(new Event('meditrack:invitation-answered'))
      }
      recharger()
    } catch {
      setMessage('Impossible de joindre Laravel.')
    } finally {
      setEnCours(null)
    }
  }

  const liste = (
    <div className="notifications-liste-zone">
      <div className="notifications-entete">
        <h2 id={`notifications-titre-${affichage}`}>{t('Notifications')}</h2>
        {nonLues > 0 && (
          <button type="button" className="notifications-lien" onClick={toutMarquerLu}>
            {t('Tout marquer comme lu')}
          </button>
        )}
      </div>

      <BoutonNotificationsPush token={token} idUtilisateur={idUtilisateur} />

      {message && <p className="notifications-message" role="status">{t(message)}</p>}

      {notifications === null && <p className="notifications-vide">{t('Chargement…')}</p>}
      {notifications?.length === 0 && <p className="notifications-vide">{t('Aucune notification.')}</p>}

      {notifications?.length > 0 && (
        <ul className="notifications-liste">
          {notifications.map((notification) => {
            const peutRepondre = notification.actions.includes('answer_dose') && notification.dose_open
            const reponseDejaDonnee = notification.actions.includes('answer_dose') && !notification.dose_open
            const peutVoir = ['view_patient', 'view_alert', 'view_invitation', 'view_medications']
              .some((action) => notification.actions.includes(action))
            const invitationOuverte = notification.actions.includes('answer_invitation') && notification.invitation_pending

            return (
              <li key={notification.id} data-non-lue={!notification.read_at}>
                <div className="notifications-texte">
                  <strong>{t(notification.title)}</strong>
                  <p>{notification.message}</p>
                  <time dateTime={notification.created_at}>
                    {afficherHeure(notification.created_at, locale)}
                  </time>
                </div>

                <div className="notifications-actions">
                  {peutRepondre && (
                    <>
                      <button
                        type="button"
                        className="notifications-principal"
                        disabled={enCours === notification.id}
                        onClick={() => repondre(notification, 'taken')}
                      >
                        <IconeMediTrack nom="confirmee" />
                        {t(role === 'tutor' ? 'Confirmer la prise' : 'Je l’ai prise')}
                      </button>
                      <button
                        type="button"
                        disabled={enCours === notification.id}
                        onClick={() => repondre(notification, 'skipped')}
                      >
                        <IconeMediTrack nom="croix" />
                        {t('Pas prise')}
                      </button>
                    </>
                  )}

                  {reponseDejaDonnee && notification.dose_status && (
                    <span className="notifications-etat">
                      {t('Prise')} : {t(statutsPrise[notification.dose_status] ?? notification.dose_status)}
                    </span>
                  )}

                  {invitationOuverte && (
                    <>
                      <button
                        type="button"
                        className="notifications-principal"
                        disabled={enCours === notification.id}
                        onClick={() => repondreInvitation(notification, 'accept')}
                      >
                        {t('Accepter')}
                      </button>
                      <button
                        type="button"
                        disabled={enCours === notification.id}
                        onClick={() => repondreInvitation(notification, 'decline')}
                      >
                        {t('Refuser')}
                      </button>
                    </>
                  )}

                  {peutVoir && (ouvrirNotification || ouvrirPatients) && (
                    <button type="button" onClick={() => voir(notification)}>
                      {t('Voir')}
                    </button>
                  )}

                  {!notification.read_at && !peutRepondre && !invitationOuverte && (
                    <button type="button" className="notifications-lien" onClick={() => marquerLue(notification)}>
                      {t('Marquer comme lu')}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )

  if (affichage === 'page') {
    return (
      <section className="tableau-carte notifications-page" aria-labelledby="notifications-titre-page">
        {liste}
      </section>
    )
  }

  return (
    <div className="notifications-cloche" ref={zoneRef}>
      <button
        type="button"
        className="notifications-bouton"
        aria-label={nonLues > 0
          ? t('Notifications ({nombre} non lues)', { nombre: nonLues })
          : t('Notifications')}
        aria-expanded={ouvert}
        aria-haspopup="dialog"
        onClick={() => setOuvert((valeur) => !valeur)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
          <path
            d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"
            fill="currentColor"
          />
        </svg>
        {nonLues > 0 && (
          <span className="notifications-badge" aria-hidden="true">
            {nonLues > 9 ? '9+' : nonLues}
          </span>
        )}
      </button>

      {ouvert && (
        <div className="notifications-panneau" role="dialog" aria-labelledby="notifications-titre-cloche">
          {liste}
        </div>
      )}
    </div>
  )
}
