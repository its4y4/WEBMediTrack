import { useRef, useState } from 'react'
import BoutonNotificationsPush from './BoutonNotificationsPush.jsx'
import ChampMotDePasse from './ChampMotDePasse.jsx'
import { appelerCompte } from './apiCompte.js'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { useLangue } from './langue.js'
import './ProfilCompte.css'

/*
 * The account sections of "Mon profil", the same for the 3 roles:
 *   - Informations personnelles : name, phone, language -> PATCH /api/me
 *   - Mot de passe                                        -> PUT /api/me/password
 *   - Notifications du navigateur                         -> BoutonNotificationsPush
 *   - Télécharger mes données / Supprimer mon compte      -> DonneesCompte.jsx
 * groupesCompte.jsx puts them in the groups shown by ParametresProfil;
 * the patient page adds its own sections (affichage, confidentialité).
 * The email (login) and the role (permissions) cannot be changed here.
 */

function erreurChamp(etat, champ) {
  return etat.erreurs?.[champ]?.[0] ?? ''
}

function Retour({ etat }) {
  const { t } = useLangue()
  if (!etat.message) return null

  return (
    <p className="mt-alerte" data-ton={etat.ton} role={etat.ton === 'danger' ? 'alert' : 'status'}>
      <IconeMediTrack nom={etat.ton === 'succes' ? 'confirmee' : 'alerte'} />
      <span>{t(etat.message)}</span>
    </p>
  )
}

export function SectionInformations({ token, utilisateur, mettreAJourUtilisateur }) {
  const { t, changerLangue } = useLangue()
  const [infos, setInfos] = useState({ enCours: false, ton: '', message: '', erreurs: {} })

  async function enregistrerInfos(evenement) {
    evenement.preventDefault()
    const champs = new FormData(evenement.currentTarget)
    setInfos({ enCours: true, ton: '', message: '', erreurs: {} })

    const resultat = await appelerCompte('/me', {
      methode: 'PATCH',
      token,
      corps: { name: champs.get('name'), phone: champs.get('phone'), language: champs.get('language') },
    })

    if (!resultat.ok) {
      setInfos({ enCours: false, ton: 'danger', message: resultat.message, erreurs: resultat.erreurs })
      return
    }

    const utilisateurModifie = resultat.donnees?.user
    if (utilisateurModifie) {
      mettreAJourUtilisateur?.(utilisateurModifie)
      changerLangue(utilisateurModifie.language === 'ar' ? 'ar' : 'fr') // the interface follows the account
    }
    setInfos({ enCours: false, ton: 'succes', message: 'Vos informations ont été enregistrées.', erreurs: {} })
  }

  return (
    <form className="compte-formulaire" onSubmit={enregistrerInfos} key={utilisateur?.id}>
      <label className="mt-champ">
        {t('Nom complet')}
        <input
          name="name"
          type="text"
          defaultValue={utilisateur?.name ?? ''}
          autoComplete="name"
          dir="auto"
          required
          minLength={2}
          maxLength={255}
          aria-invalid={erreurChamp(infos, 'name') ? true : undefined}
        />
        {erreurChamp(infos, 'name') && <small className="mt-champ-erreur">{t(erreurChamp(infos, 'name'))}</small>}
      </label>

      <label className="mt-champ">
        {t('Adresse e-mail')}
        <input type="email" value={utilisateur?.email ?? ''} readOnly dir="ltr" aria-describedby="compte-email-aide" />
        <small id="compte-email-aide" className="mt-champ-aide">
          {t('Elle sert à vous connecter : elle ne peut pas être modifiée ici.')}
        </small>
      </label>

      <label className="mt-champ">
        {t('Téléphone (facultatif)')}
        <input
          name="phone"
          type="tel"
          defaultValue={utilisateur?.phone ?? ''}
          autoComplete="tel"
          dir="ltr"
          maxLength={20}
          placeholder="+212 6 12 34 56 78"
          aria-invalid={erreurChamp(infos, 'phone') ? true : undefined}
        />
        {erreurChamp(infos, 'phone') && <small className="mt-champ-erreur">{t(erreurChamp(infos, 'phone'))}</small>}
      </label>

      <fieldset className="compte-langues">
        <legend>{t('Langue de l’application')}</legend>
        {[['fr', 'Français'], ['ar', 'العربية']].map(([code, nom]) => (
          <label key={code} className="compte-langue">
            <input type="radio" name="language" value={code} defaultChecked={(utilisateur?.language ?? 'fr') === code} />
            <span lang={code}>{nom}</span>
          </label>
        ))}
      </fieldset>

      <button className="mt-btn mt-btn--primaire" type="submit" disabled={infos.enCours}>
        {t(infos.enCours ? 'Enregistrement…' : 'Enregistrer mes informations')}
      </button>

      <Retour etat={infos} />
    </form>
  )
}

export function SectionMotDePasse({ token }) {
  const { t } = useLangue()
  const [secu, setSecu] = useState({ enCours: false, ton: '', message: '', erreurs: {} })
  const formulaireMotDePasse = useRef(null)

  async function changerMotDePasse(evenement) {
    evenement.preventDefault()
    const champs = new FormData(evenement.currentTarget)
    const corps = {
      current_password: champs.get('current_password'),
      password: champs.get('password'),
      password_confirmation: champs.get('password_confirmation'),
    }

    if (corps.password !== corps.password_confirmation) {
      setSecu({ enCours: false, ton: '', message: '', erreurs: { password_confirmation: ['Les deux nouveaux mots de passe ne sont pas identiques.'] } })
      return
    }

    setSecu({ enCours: true, ton: '', message: '', erreurs: {} })
    const resultat = await appelerCompte('/me/password', { methode: 'PUT', token, corps })

    if (!resultat.ok) {
      setSecu({ enCours: false, ton: 'danger', message: resultat.message, erreurs: resultat.erreurs })
      return
    }

    formulaireMotDePasse.current?.reset()
    setSecu({ enCours: false, ton: 'succes', message: resultat.message, erreurs: {} })
  }

  return (
    <form className="compte-formulaire" onSubmit={changerMotDePasse} ref={formulaireMotDePasse}>
      <p className="compte-explication">
        {t('Pour votre sécurité, les autres appareils connectés à votre compte seront déconnectés.')}
      </p>
      <ChampMotDePasse
        id="compte-actuel"
        name="current_password"
        libelle="Mot de passe actuel"
        autoComplete="current-password"
        erreur={erreurChamp(secu, 'current_password')}
      />
      <ChampMotDePasse
        id="compte-nouveau"
        name="password"
        libelle="Nouveau mot de passe"
        autoComplete="new-password"
        minLength={8}
        aide="Au moins 8 caractères."
        erreur={erreurChamp(secu, 'password')}
      />
      <ChampMotDePasse
        id="compte-confirmation"
        name="password_confirmation"
        libelle="Confirmer le nouveau mot de passe"
        autoComplete="new-password"
        minLength={8}
        erreur={erreurChamp(secu, 'password_confirmation')}
      />

      <button className="mt-btn mt-btn--primaire" type="submit" disabled={secu.enCours}>
        {t(secu.enCours ? 'Enregistrement…' : 'Changer mon mot de passe')}
      </button>

      <Retour etat={secu} />
    </form>
  )
}

export function SectionNotifications({ token, utilisateur }) {
  const { t } = useLangue()

  return (
    <div className="compte-formulaire">
      <p className="compte-explication">
        {t('Recevez vos rappels même quand MediTrack est fermé. Le message affiché reste général : aucun nom de médicament n’apparaît sur l’écran verrouillé.')}
      </p>
      <p className="compte-explication">
        {t('Ce réglage concerne uniquement ce navigateur. La cloche de MediTrack garde toujours toutes vos notifications.')}
      </p>
      <BoutonNotificationsPush token={token} idUtilisateur={utilisateur?.id} afficherIndisponible />
    </div>
  )
}
