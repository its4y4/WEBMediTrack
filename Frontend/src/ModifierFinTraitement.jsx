import { useState } from 'react'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'

export default function ModifierFinTraitement({ token, traitement, traitementModifie }) {
  const { t } = useLangue()
  const [ouvert, setOuvert] = useState(false)
  const [dateFin, setDateFin] = useState('')
  const [message, setMessage] = useState('')
  const [enCours, setEnCours] = useState(false)

  function ouvrirFormulaire() {
    setDateFin(traitement.end_date?.slice(0, 10) ?? '')
    setMessage('')
    setOuvert(true)
  }

  async function enregistrer(event) {
    event.preventDefault()
    if (enCours) return

    setEnCours(true)
    setMessage('')

    try {
      const reponse = await fetch(`${urlApi}/schedules/${traitement.id}/end-date`, {
        method: 'PATCH',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ end_date: dateFin || null }),
      })

      const resultat = await reponse.json().catch(() => null)

      if (!reponse.ok) {
        setMessage(resultat?.errors?.end_date?.[0] || resultat?.message || `Modification impossible (HTTP ${reponse.status}).`)
        return
      }

      if (resultat?.data?.end_date === undefined) {
        setMessage('La réponse de Laravel contient un format inattendu.')
        return
      }

      traitementModifie(resultat.data)
      setOuvert(false)
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setEnCours(false)
    }
  }

  if (!ouvert) {
    return (
      <button type="button" className="mt-btn mt-btn--secondaire mt-btn--petit" onClick={ouvrirFormulaire}>
        {t('Modifier la date de fin')}
      </button>
    )
  }

  return (
    <form className="fin-traitement" onSubmit={enregistrer}>
      <p className="mt-champ">
        <label>
          {t('Date de fin')}{' '}
          <input
            type="date"
            value={dateFin}
            onChange={(event) => setDateFin(event.target.value)}
            disabled={enCours}
          />
        </label>
      </p>
      <p className="fin-traitement-aide">{t('Laisse le champ vide pour retirer la date de fin.')}</p>

      {message && <p className="mt-alerte" data-ton="danger" role="alert">{t(message)}</p>}

      <div className="fin-traitement-boutons">
      <button type="submit" className="mt-btn mt-btn--primaire mt-btn--petit" disabled={enCours}>
        {t(enCours ? 'Enregistrement…' : 'Enregistrer')}
      </button>
      <button type="button" className="mt-btn mt-btn--discret mt-btn--petit" disabled={enCours} onClick={() => setOuvert(false)}>
        {t('Fermer')}
      </button>
      </div>
    </form>
  )
}
