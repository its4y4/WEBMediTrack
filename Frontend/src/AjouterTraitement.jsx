import { useEffect, useState } from 'react'
import { lireMedicaments } from './apiMedicaments.js'
import { useLangue } from './langue.js'
import { urlApi } from './configApi.js'

export default function AjouterTraitement({ token, idPatient, retournerListe }) {
  const { t } = useLangue()
  const [medicaments, setMedicaments] = useState([])
  const [nombreHoraires, setNombreHoraires] = useState(1)
  const [message, setMessage] = useState('Chargement des médicaments…')
  const [envoiEnCours, setEnvoiEnCours] = useState(false)

  useEffect(() => {
    const controleur = new AbortController()

    async function chargerMedicaments() {
      try {
        const { reponse, medicaments } = await lireMedicaments({
          token,
          idPatient,
          signal: controleur.signal,
        })

        if (controleur.signal.aborted) return

        if (!reponse.ok) {
          setMessage(`Chargement impossible (HTTP ${reponse.status}).`)
          return
        }

        if (medicaments === null) {
          setMessage('Impossible de lire la liste des médicaments.')
          return
        }

        setMedicaments(medicaments)
        setMessage(
          medicaments.length === 0
            ? 'Ajoute d’abord un médicament dans Mes médicaments.'
            : ''
        )
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    chargerMedicaments()
    return () => controleur.abort()
  }, [token, idPatient])

  async function enregistrer(event) {
    event.preventDefault()

    const formulaire = new FormData(event.currentTarget)
    const donnees = {
      ...Object.fromEntries(formulaire),
      intake_times: formulaire.getAll('intake_times'),
      ...(idPatient ? { patient_id: idPatient } : {}), // whose treatment (the patient, or a tutor for them)
    }

    setMessage('')
    setEnvoiEnCours(true)

    try {
      const reponse = await fetch(`${urlApi}/schedules`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(donnees),
      })

      if (!reponse.ok) {
        const resultat = reponse.status === 422 ? await reponse.json() : {}
        setMessage(resultat.message ?? `Enregistrement impossible (HTTP ${reponse.status}).`)
        return
      }

      retournerListe()
    } catch {
      setMessage('Impossible d’obtenir une réponse de Laravel.')
    } finally {
      setEnvoiEnCours(false)
    }
  }

  return (
    <main className="accueil">
      <h1>{t('Ajouter un traitement')}</h1>

      <p>{t('Saisissez le traitement tel qu’il figure sur l’ordonnance. MediTrack ne remplace pas l’avis d’un professionnel de santé.')}</p>

      {message && <p role="status">{t(message)}</p>}

      {medicaments.length > 0 && (
        <form onSubmit={enregistrer}>
          <fieldset disabled={envoiEnCours}>
            <legend>{t('Planification')}</legend>

            <p>
              <label>
                {t('Médicament')}
                <br />
                <select name="medication_id" defaultValue="" required>
                  <option value="" disabled>{t('Choisir un médicament')}</option>
                  {medicaments.map((medicament) => (
                    <option key={medicament.id} value={medicament.id}>
                      {medicament.name}{medicament.dosage && ` (${medicament.dosage})`}
                    </option>
                  ))}
                </select>
              </label>
            </p>

            <p>
              <label>{t('Date de début')} <input name="start_date" type="date" required /></label>
            </p>
            <p>
              <label>{t('Date de fin (facultative)')} <input name="end_date" type="date" /></label>
            </p>
            <p>
              <label>
                {t('Intervalle entre les jours de prise')}
                <br />
                <input name="interval_days" type="number" min="1" max="255" defaultValue="1" required /> {t('jours')}
              </label>
            </p>
            <p>
              <label>
                {t('Quantité par prise')}
                <br />
                <input name="quantity_per_dose" type="number" min="0.01" max="999999.99" step="0.01" required />
              </label>
            </p>
            <p>
              <label>
                {t('Instructions (facultatif)')}
                <br />
                <input name="instructions" type="text" maxLength="255" placeholder={t('Ex. : pendant le repas')} />
              </label>
            </p>

            {Array.from({ length: nombreHoraires }, (_, index) => (
              <p key={index}>
                <label>
                  {t('Heure de prise')} {index + 1}{' '}
                  <input name="intake_times" type="time" required />
                </label>
              </p>
            ))}

            <button type="button" onClick={() => setNombreHoraires((nombre) => nombre + 1)}>
              {t('Ajouter un horaire')}
            </button>
            {nombreHoraires > 1 && (
              <button type="button" onClick={() => setNombreHoraires((nombre) => nombre - 1)}>
                {t('Retirer le dernier horaire')}
              </button>
            )}
            <button type="submit">
              {t(envoiEnCours ? 'Enregistrement…' : 'Enregistrer')}
            </button>
          </fieldset>
        </form>
      )}

      <button type="button" onClick={retournerListe} disabled={envoiEnCours}>
        {t('Annuler')}
      </button>
    </main>
  )
}
