import BoutonDeconnexion from './BoutonDeconnexion.jsx'
import SuiviPatients from './SuiviPatients.jsx'
import { LogoMediTrack } from './IdentiteMediTrack.jsx'
import { SelecteurLangue } from './LangueMediTrack.jsx'
import { utiliserLangue } from './langue.js'

const titresParRole = {
  tutor: 'Espace tuteur',
  supervisor: 'Espace superviseur',
}

export default function EspaceAccompagnement({ utilisateur, token, role, message, deconnexionReussie }) {
  const { t } = utiliserLangue()

  return (
    <div className="tableau-de-bord">
      <header className="tableau-entete">
        <LogoMediTrack />
        <div className="tableau-compte">
          <SelecteurLangue />
          {utilisateur?.name && <bdi>{utilisateur.name}</bdi>}
          <BoutonDeconnexion token={token} deconnexionReussie={deconnexionReussie} />
        </div>
      </header>

      <main className="tableau-contenu">
        <h1>{t(titresParRole[role] ?? 'Mon profil')}</h1>

        {message && <p role="status">{t(message)}</p>}

        {titresParRole[role] && <SuiviPatients key={role} token={token} role={role} />}
      </main>
    </div>
  )
}
