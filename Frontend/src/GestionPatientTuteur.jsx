import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import { lireMedicaments } from './apiMedicaments.js'
import MesTraitements from './MesTraitements.jsx'
import AjouterMedicament from './AjouterMedicament.jsx'

/**
 * Tutor side of feature B (B7): manage a patient's treatments or medications,
 * only with the permissions the patient granted. It reuses the patient's own screens:
 * Laravel checks the permission again on every call, and tells the patient.
 *
 * vue = 'traitements' | 'medicaments'
 */
export default function GestionPatientTuteur({ token, patient, vue, retour }) {
  const { t } = useLangue()

  return (
    <div className="suivi-patient gestion-patient-tuteur">
      <p className="gestion-patient-avis">
        <bdi>{patient.name}</bdi> {t('sera informé(e) de chaque modification que vous faites.')}
      </p>

      {vue === 'traitements' && (
        <MesTraitements
          token={token}
          idPatient={patient.id}
          titre="Traitements du patient"
          libelleRetour="Retour au suivi"
          retournerTableauDeBord={retour}
        />
      )}

      {vue === 'medicaments' && (
        <MedicamentsDuPatient token={token} idPatient={patient.id} retour={retour} />
      )}
    </div>
  )
}

/**
 * List + add + edit. Stock quantities are not shown: can_manage_stock is not offered.
 * The initial quantity is only asked when a medication is created.
 */
function MedicamentsDuPatient({ token, idPatient, retour }) {
  const { t } = useLangue()
  const [medicaments, setMedicaments] = useState(null)
  const [message, setMessage] = useState('Chargement des médicaments…')
  const [formulaire, setFormulaire] = useState(null) // null | { medicament: null | {...} }
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (formulaire) return

    const controleur = new AbortController()

    async function charger() {
      try {
        const { reponse, medicaments: liste } = await lireMedicaments({ token, idPatient, signal: controleur.signal })
        if (controleur.signal.aborted) return

        if (!reponse.ok || liste === null) {
          setMessage(`Chargement impossible (HTTP ${reponse.status}).`)
          return
        }

        setMedicaments(liste)
        setMessage(liste.length === 0 ? 'Aucun médicament actif.' : '')
      } catch {
        if (!controleur.signal.aborted) {
          setMessage('Impossible d’obtenir une réponse de Laravel.')
        }
      }
    }

    charger()
    return () => controleur.abort()
  }, [token, idPatient, formulaire, version])

  if (formulaire) {
    return (
      <AjouterMedicament
        token={token}
        idPatient={idPatient}
        apiParPatient
        medicament={formulaire.medicament}
        annuler={() => setFormulaire(null)}
        medicamentEnregistre={() => {
          setFormulaire(null)
          setVersion((valeur) => valeur + 1)
        }}
      />
    )
  }

  return (
    <main className="accueil">
      <h1>{t('Médicaments du patient')}</h1>

      <button type="button" onClick={() => setFormulaire({ medicament: null })}>
        {t('Ajouter un médicament')}
      </button>

      <button type="button" onClick={retour}>
        {t('Retour au suivi')}
      </button>

      {message && <p role="status">{t(message)}</p>}

      {medicaments?.length > 0 && (
        <ul>
          {medicaments.map((medicament) => (
            <li key={medicament.id}>
              <strong><bdi>{medicament.name}</bdi></strong>
              {medicament.dosage && <> (<bdi>{medicament.dosage}</bdi>)</>}
              <p>{t('Unité')} : <bdi>{medicament.stock_unit}</bdi></p>

              <button type="button" onClick={() => setFormulaire({ medicament })}>
                {t('Modifier')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
