import { useState } from 'react'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'
import { desactiverPush } from './notificationsPush.js'

export default function BoutonDeconnexion({ token, deconnexionReussie }) {
  const { t } = useLangue()
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState('')

  async function seDeconnecter() {
    setEnCours(true)
    setMessage('')

    try {
      // Before the token is deleted: stop the browser notifications of this user on this browser
      // (shared computer: the next person must not receive them). Never blocks the logout.
      await desactiverPush(token).catch(() => {})

      const reponse = await fetch(`${urlApi}/logout`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      })

      if (!reponse.ok && reponse.status !== 401) {
        setMessage(`Déconnexion impossible (HTTP ${reponse.status}).`)
        return
      }

      deconnexionReussie()
    } catch {
      setMessage('Impossible de joindre Laravel. Réessaie.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div>
      <button type="button" onClick={seDeconnecter} disabled={enCours}>
        {t(enCours ? 'Déconnexion…' : 'Se déconnecter')}
      </button>

      {message && <p role="alert">{t(message)}</p>}
    </div>
  )
}
