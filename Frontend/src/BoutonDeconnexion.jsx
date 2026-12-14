import { useState } from 'react'
import { utiliserLangue } from './langue.js'

export default function BoutonDeconnexion({ token, deconnexionReussie }) {
  const { t } = utiliserLangue()
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState('')

  async function seDeconnecter() {
    setEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch('http://127.0.0.1:8000/api/logout', {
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
