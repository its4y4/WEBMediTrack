import { useEffect, useState } from 'react'
import { useLangue } from './langue.js'
import { lireMedicaments } from './apiMedicaments.js'
import AjoutStock from './AjoutStock.jsx'
import MesTraitements from './MesTraitements.jsx'
import AjouterMedicament from './AjouterMedicament.jsx'
import { libelleForme } from './formesMedicament.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import './GestionPatientTuteur.css'

/**
 * Tutor side of feature B (B7): manage a patient's treatments or medications,
 * only with the permissions the patient granted. It reuses the patient's own screens:
 * Laravel checks the permission again on every call, and tells the patient.
 *
 * vue = 'traitements' | 'medicaments'
 * On 'medicaments': peutModifier (can_manage_medications) shows Ajouter/Modifier,
 * peutAjouterStock (can_manage_stock, included in the former) shows "Ajouter du stock".
 */
export default function GestionPatientTuteur({ token, patient, vue, retour, peutModifier = true, peutAjouterStock = false }) {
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
        <MedicamentsDuPatient
          token={token}
          idPatient={patient.id}
          retour={retour}
          peutModifier={peutModifier}
          peutAjouterStock={peutAjouterStock}
        />
      )}
    </div>
  )
}

/**
 * The patient's active medications as cards: current stock, and the actions the
 * patient allowed (Modifier / Ajouter du stock). The initial quantity is only
 * asked when a medication is created; afterwards the stock only goes up from here.
 */
function MedicamentsDuPatient({ token, idPatient, retour, peutModifier, peutAjouterStock }) {
  const { t, locale } = useLangue()
  const [medicaments, setMedicaments] = useState(null)
  const [message, setMessage] = useState('Chargement des médicaments…')
  const [formulaire, setFormulaire] = useState(null) // null | { medicament: null | {...} }
  const [version, setVersion] = useState(0)
  const [succes, setSucces] = useState('')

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

        const actifs = liste.filter((medicament) => medicament.status !== 'inactive')
        setMedicaments(actifs)
        setMessage(actifs.length === 0 ? 'Aucun médicament actif.' : '')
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
    <div className="gpt-medicaments">
      <div className="gpt-entete">
        <h3 className="gpt-titre">{t(peutModifier ? 'Médicaments du patient' : 'Stock des médicaments')}</h3>
        <div className="gpt-actions">
          {peutModifier && (
            <button type="button" className="mt-btn mt-btn--primaire" onClick={() => setFormulaire({ medicament: null })}>
              <IconeMediTrack nom="ajouter" />{t('Ajouter un médicament')}
            </button>
          )}
          <button type="button" className="mt-btn mt-btn--secondaire" onClick={retour}>
            {t('Retour au suivi')}
          </button>
        </div>
      </div>

      {succes && <p className="mt-alerte" data-ton="succes" role="status">{succes}</p>}
      {message && <p role="status" className="gpt-message">{t(message)}</p>}

      {medicaments?.length > 0 && (
        <ul className="gpt-liste">
          {medicaments.map((medicament) => (
            <li key={medicament.id} className="gpt-carte" data-faible={medicament.is_low_stock || undefined}>
              <div className="gpt-carte-haut">
                <span className="gpt-icone"><IconeMediTrack nom="medicaments" /></span>
                <div>
                  <strong><bdi>{medicament.name}</bdi></strong>
                  <span className="gpt-detail">
                    {[medicament.form ? t(libelleForme(medicament.form)) : null, medicament.dosage].filter(Boolean).join(' · ')}
                  </span>
                </div>
              </div>

              <p className="gpt-stock">
                <span>{t('Stock actuel')}</span>
                <strong>
                  {Number(medicament.current_stock).toLocaleString(locale)} <bdi>{t(medicament.stock_unit)}</bdi>
                </strong>
                {medicament.is_low_stock && <span className="mt-badge" data-ton="attention">{t('Stock faible')}</span>}
              </p>

              <div className="gpt-carte-actions">
                {peutAjouterStock && (
                  <AjoutStock
                    token={token}
                    medicament={medicament}
                    stockAjoute={(texte) => {
                      setSucces(texte)
                      setVersion((valeur) => valeur + 1)
                    }}
                  />
                )}
                {peutModifier && (
                  <button type="button" className="mt-btn mt-btn--secondaire mt-btn--petit" onClick={() => setFormulaire({ medicament })}>
                    {t('Modifier')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
