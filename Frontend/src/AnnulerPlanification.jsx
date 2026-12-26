import { useState } from 'react'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'
import { useConfirmer } from './Confirmation.jsx'

export default function AnnulerPlanification({
  token,
  traitement,
  planificationAnnulee,
}) {
  const { t } = useLangue()
  const confirmer = useConfirmer()
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState('')

  async function annuler() {
    const confirmation = await confirmer({
      titre: 'Supprimer ce traitement',
      message: t('Supprimer définitivement le traitement « {nom} » ? Ses prises prévues disparaîtront du planning. À utiliser seulement si les informations sont erronées.', { nom: traitement.medication_name }),
      confirmer: 'Oui, supprimer',
      ton: 'danger',
    })
    if (!confirmation) return

    setEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch(
        `${urlApi}/schedules/${traitement.id}`,
        {
          method: 'DELETE',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      )

      if (!reponse.ok) {
        const resultat = await reponse.json().catch(() => null)
        setMessage(
          resultat?.message ?? `Suppression impossible (HTTP ${reponse.status}).`
        )
        return
      }

      planificationAnnulee(traitement.id)
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div>
      <button type="button" className="mt-btn mt-btn--danger mt-btn--petit" onClick={annuler} disabled={enCours}>
        {t(enCours ? 'Suppression…' : 'Supprimer ce traitement')}
      </button>

      {message && <p className="mt-alerte" data-ton="danger" role="alert">{t(message)}</p>}
    </div>
  )
}
