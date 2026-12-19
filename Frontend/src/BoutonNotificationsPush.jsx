import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import { activerPush, desactiverPush, lireEtatPush } from './notificationsPush.js'

/*
 * "Activer les notifications" button, shown at the top of the notification list
 * (bell and Notifications page), for every role.
 * The browser notifications are an EXTRA: the bell remains the reference.
 */
export default function BoutonNotificationsPush({ token }) {
  const { t } = useLangue()
  const [etat, setEtat] = useState(null) // null = reading the state
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let actif = true

    lireEtatPush(token)
      .then((valeur) => { if (actif) setEtat(valeur) })
      .catch(() => { if (actif) setEtat('inactif') })

    return () => { actif = false }
  }, [token])

  async function basculer() {
    setEnCours(true)
    setMessage('')

    try {
      const nouvelEtat = etat === 'actif' ? await desactiverPush(token) : await activerPush(token)
      setEtat(nouvelEtat)
      if (nouvelEtat === 'actif') setMessage('Notifications activées sur ce navigateur.')
      if (etat === 'actif') setMessage('Notifications désactivées sur ce navigateur.')
    } catch (erreur) {
      setMessage(erreur.message || 'Activation impossible. Réessayez.')
    } finally {
      setEnCours(false)
    }
  }

  if (etat === null || etat === 'indisponible') return null

  return (
    <div className="notifications-push">
      {etat === 'refuse' ? (
        <p>
          {t('Les notifications sont bloquées pour MediTrack. Autorisez-les dans les paramètres du navigateur (icône à gauche de l’adresse).')}
        </p>
      ) : (
        <button type="button" onClick={basculer} disabled={enCours} aria-pressed={etat === 'actif'}>
          {t(etat === 'actif' ? 'Désactiver les notifications du navigateur' : 'Activer les notifications')}
        </button>
      )}

      {message && <p role="status">{t(message)}</p>}
    </div>
  )
}
