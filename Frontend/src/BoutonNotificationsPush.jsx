import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import { activerPush, desactiverPush, lireEtatPush } from './notificationsPush.js'

/*
 * "Activer les notifications" button, shown at the top of the notification list
 * (bell and Notifications page), for every role.
 * The browser notifications are an EXTRA: the bell remains the reference.
 */
// Last known state, kept for the tab: the button shows it at once instead of disappearing while checking
const cleEtat = 'meditrack-etat-push'
function etatMemorise() {
  try { return window.sessionStorage.getItem(cleEtat) } catch { return null }
}
function memoriserEtat(valeur) {
  try { window.sessionStorage.setItem(cleEtat, valeur) } catch { /* nothing to do */ }
}

export default function BoutonNotificationsPush({ token, idUtilisateur, afficherIndisponible = false }) {
  const { t } = useLangue()
  const [etat, setEtatBrut] = useState(etatMemorise) // null = reading the state
  const setEtat = (valeur) => {
    memoriserEtat(valeur)
    setEtatBrut(valeur)
  }
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let actif = true

    lireEtatPush(token, idUtilisateur)
      .then((valeur) => {
        if (!actif) return
        memoriserEtat(valeur)
        setEtatBrut(valeur)
      })
      .catch(() => { /* keep the last known state rather than flipping to "Activer" */ })

    return () => { actif = false }
  }, [token, idUtilisateur])

  async function basculer() {
    setEnCours(true)
    setMessage('')

    try {
      const nouvelEtat = etat === 'actif' ? await desactiverPush(token) : await activerPush(token, idUtilisateur)
      setEtat(nouvelEtat)
      if (nouvelEtat === 'actif') setMessage('Notifications activées sur ce navigateur.')
      if (etat === 'actif') setMessage('Notifications désactivées sur ce navigateur.')
    } catch (erreur) {
      setMessage(erreur.message || 'Activation impossible. Réessayez.')
    } finally {
      setEnCours(false)
    }
  }

  if (etat === 'indisponible' && afficherIndisponible) {
    return <p className="notifications-push">{t('Ce navigateur ne permet pas les notifications de MediTrack.')}</p>
  }
  if (etat === null || etat === 'indisponible') return null

  return (
    <div className="notifications-push">
      {etat === 'refuse' ? (
        <p>
          {t('Les notifications sont bloquées pour MediTrack. Autorisez-les dans les paramètres du navigateur (icône à gauche de l’adresse).')}
        </p>
      ) : (
        <>
          {etat === 'actif' && (
            <p className="notifications-push-etat">
              <span aria-hidden="true">●</span> {t('Notifications activées sur ce navigateur')}
            </p>
          )}
          <button
            type="button"
            className={`mt-btn mt-btn--petit ${etat === 'actif' ? 'mt-btn--discret' : 'mt-btn--primaire'}`}
            onClick={basculer}
            disabled={enCours}
          >
            {t(etat === 'actif' ? 'Désactiver les notifications du navigateur' : 'Activer les notifications')}
          </button>
        </>
      )}

      {message && <p role="status">{t(message)}</p>}
    </div>
  )
}
