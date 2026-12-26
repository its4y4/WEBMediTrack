import { useState } from 'react'
import ChampMotDePasse from './ChampMotDePasse.jsx'
import { appelerCompte } from './apiCompte.js'
import { urlApi } from './configApi.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import { desactiverPush } from './notificationsPush.js'

/*
 * End of "Mon profil" (shown by ProfilCompte):
 *   1. "Mes données"          -> GET    /api/me/export  (downloads a JSON file)
 *   2. "Supprimer mon compte" -> DELETE /api/me         (patient and tutor only)
 * Laravel checks everything again (password, role); this screen only explains and asks.
 */

// What disappears, in plain words, depending on the role
const effacementsParRole = {
  patient: [
    'vos médicaments, traitements et horaires ;',
    'votre historique de prises, vos alertes et votre journal ;',
    'l’accès de vos accompagnants et superviseurs (ils seront prévenus).',
  ],
  tutor: [
    'vos accompagnements : les patients seront prévenus que vous ne les accompagnez plus ;',
    'ce que vous avez fait pour eux reste dans leur historique, sans votre nom.',
  ],
}

// Downloads the export with the token (a simple link cannot send the Authorization header)
async function telechargerExport(token) {
  try {
    const reponse = await fetch(`${urlApi}/me/export`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    })
    if (!reponse.ok) {
      return reponse.status === 429
        ? 'Trop de tentatives. Patientez une minute puis réessayez.'
        : 'Export impossible. Réessayez dans un instant.'
    }

    const nomFichier = /filename="([^"]+)"/.exec(reponse.headers.get('Content-Disposition') ?? '')?.[1]
      ?? 'meditrack-mes-donnees.json'
    const adresse = URL.createObjectURL(await reponse.blob())
    const lien = document.createElement('a')
    lien.href = adresse
    lien.download = nomFichier
    document.body.append(lien)
    lien.click()
    lien.remove()
    window.setTimeout(() => URL.revokeObjectURL(adresse), 1000)
    return ''
  } catch {
    return 'Impossible de contacter Laravel. Vérifiez que le serveur est démarré.'
  }
}

export default function DonneesCompte({ token, utilisateur, role, compteSupprime }) {
  const { t } = useLangue()
  const [exportEtat, setExportEtat] = useState({ enCours: false, ton: '', message: '' })
  const [ouvert, setOuvert] = useState(false)
  const [compris, setCompris] = useState(false)
  const [suppression, setSuppression] = useState({ enCours: false, message: '', erreur: '' })
  const peutSupprimer = role === 'patient' || role === 'tutor'

  async function exporter() {
    setExportEtat({ enCours: true, ton: '', message: '' })
    const erreur = await telechargerExport(token)
    setExportEtat(erreur
      ? { enCours: false, ton: 'danger', message: erreur }
      : { enCours: false, ton: 'succes', message: 'Le fichier de vos données a été téléchargé.' })
  }

  function fermer() {
    setOuvert(false)
    setCompris(false)
    setSuppression({ enCours: false, message: '', erreur: '' })
  }

  async function supprimer(evenement) {
    evenement.preventDefault()
    const motDePasse = new FormData(evenement.currentTarget).get('current_password')
    setSuppression({ enCours: true, message: '', erreur: '' })

    const resultat = await appelerCompte('/me', { methode: 'DELETE', token, corps: { current_password: motDePasse } })

    if (!resultat.ok) {
      setSuppression({
        enCours: false,
        message: resultat.erreurs?.current_password ? '' : resultat.message,
        erreur: resultat.erreurs?.current_password?.[0] ?? '',
      })
      return
    }

    // The account is gone: forget it in this browser too
    await desactiverPush(null).catch(() => {}) // Laravel already deleted the subscription
    try {
      window.localStorage.removeItem(`meditrack-preferences-patient-${utilisateur?.id}`)
    } catch { /* storage unavailable */ }
    compteSupprime?.()
  }

  return (
    <>
      {/* ---------- 3. My data ---------- */}
      <section className="mt-carte compte-carte" aria-labelledby="compte-donnees-titre">
        <h2 id="compte-donnees-titre" className="mt-carte-titre">{t('Mes données')}</h2>
        <p className="compte-explication">
          {t('Téléchargez une copie de tout ce que MediTrack enregistre sur vous (fichier JSON, lisible et réutilisable).')}
        </p>
        <div>
          <button className="mt-btn mt-btn--secondaire" type="button" onClick={exporter} disabled={exportEtat.enCours}>
            <IconeMediTrack nom="telecharger" />
            {t(exportEtat.enCours ? 'Préparation…' : 'Exporter mes données')}
          </button>
        </div>
        {exportEtat.message && (
          <p className="mt-alerte" data-ton={exportEtat.ton} role={exportEtat.ton === 'danger' ? 'alert' : 'status'}>
            <IconeMediTrack nom={exportEtat.ton === 'succes' ? 'confirmee' : 'alerte'} />
            <span>{t(exportEtat.message)}</span>
          </p>
        )}
      </section>

      {/* ---------- 4. Delete the account ---------- */}
      <section className="mt-carte compte-carte compte-zone-sensible" aria-labelledby="compte-suppression-titre">
        <h2 id="compte-suppression-titre" className="mt-carte-titre">{t('Supprimer mon compte')}</h2>

        {!peutSupprimer && (
          <p className="compte-explication">
            {t('Les comptes superviseurs sont gérés par l’administrateur de MediTrack. Contactez-le pour fermer votre compte.')}
          </p>
        )}

        {peutSupprimer && !ouvert && (
          <>
            <p className="compte-explication">
              {t('La suppression est définitive : vos informations seront effacées et ne pourront pas être récupérées.')}
            </p>
            <div>
              <button className="mt-btn mt-btn--danger" type="button" onClick={() => setOuvert(true)}>
                <IconeMediTrack nom="corbeille" />
                {t('Supprimer mon compte…')}
              </button>
            </div>
          </>
        )}

        {peutSupprimer && ouvert && (
          <form className="compte-formulaire compte-suppression" onSubmit={supprimer} noValidate>
            <div className="compte-suppression-liste">
              <p><strong>{t('Seront effacés définitivement :')}</strong></p>
              <ul>
                {effacementsParRole[role].map((ligne) => <li key={ligne}>{t(ligne)}</li>)}
              </ul>
              <p>{t('Conseil : exportez d’abord vos données si vous souhaitez les garder.')}</p>
            </div>

            <ChampMotDePasse
              id="suppression-mot-de-passe"
              name="current_password"
              libelle="Mot de passe actuel"
              autoComplete="current-password"
              erreur={suppression.erreur}
            />

            <label className="compte-suppression-accord">
              <input type="checkbox" checked={compris} onChange={(evenement) => setCompris(evenement.target.checked)} />
              <span>{t('Je comprends que cette suppression est définitive.')}</span>
            </label>

            {suppression.message && (
              <p className="mt-alerte" data-ton="danger" role="alert">
                <IconeMediTrack nom="alerte" />
                <span>{t(suppression.message)}</span>
              </p>
            )}

            <div className="compte-suppression-actions">
              <button className="mt-btn mt-btn--danger" type="submit" disabled={!compris || suppression.enCours}>
                {t(suppression.enCours ? 'Suppression…' : 'Supprimer définitivement')}
              </button>
              <button className="mt-btn mt-btn--secondaire" type="button" onClick={fermer} disabled={suppression.enCours}>
                {t('Annuler')}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  )
}
