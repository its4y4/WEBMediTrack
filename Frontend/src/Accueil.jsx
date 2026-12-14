import './Accueil.css'
import { IconeMediTrack } from './IdentiteMediTrack.jsx'
import { utiliserLangue } from './langue.js'

const fonctionnalites = [
  {
    icone: 'notifications',
    titre: 'Rappels de prise',
    description: 'Retrouvez les horaires prévus pour les traitements que vous avez enregistrés.',
  },
  {
    icone: 'traitements',
    titre: 'Suivi des prises',
    description: 'Confirmez vos prises et consultez l’historique des prises effectuées ou oubliées.',
  },
  {
    icone: 'stock',
    titre: 'Suivi du stock de médicaments',
    description: 'Vérifiez vos quantités restantes, l’autonomie estimée et les alertes de stock faible.',
  },
]

export default function Accueil({ ouvrirConnexion, ouvrirInscription }) {
  const { t } = utiliserLangue()

  return (
    <main className="public-accueil">
      <section className="public-introduction" aria-labelledby="titre-accueil">
        <div>
          <h1 id="titre-accueil">{t('Vos médicaments, tout simplement.')}</h1>
          <p>
            {t('Retrouvez vos rappels de prise, vos confirmations et votre stock de médicaments au même endroit.')}
          </p>

          <div className="public-actions">
            <button
              className="public-bouton public-bouton-principal"
              type="button"
              onClick={ouvrirInscription}
            >
              {t('Commencer')}
            </button>
            <button className="public-bouton" type="button" onClick={ouvrirConnexion}>
              {t('Se connecter')}
            </button>
          </div>
        </div>

        <aside className="public-apercu" aria-labelledby="titre-apercu">
          <div className="public-apercu-entete">
            <h2 id="titre-apercu">{t('Votre journée en un coup d’œil')}</h2>
            <IconeMediTrack nom="calendrier" />
          </div>

          <p className="public-compteur">
            <strong>{t('2 prises sur 3 confirmées')}</strong>
            <span>{t('1 à venir')}</span>
          </p>
          <progress value={2} max={3} aria-label={t('Prises confirmées dans l’exemple')} />

          <ul className="public-exemple-prises">
            <li>
              <IconeMediTrack nom="confirmee" />
              <div>
                <strong>{t('Médicament A')}</strong>
                <p><time dateTime="08:00" dir="ltr">08:00</time> · {t('Confirmée')}</p>
              </div>
            </li>
            <li>
              <IconeMediTrack nom="confirmee" />
              <div>
                <strong>{t('Médicament B')}</strong>
                <p><time dateTime="09:00" dir="ltr">09:00</time> · {t('Confirmée')}</p>
              </div>
            </li>
            <li className="public-exemple-prochaine">
              <div>
                <strong><time dateTime="20:00" dir="ltr">20:00</time> · {t('Médicament A')}</strong>
                <p>{t('À confirmer')}</p>
              </div>
            </li>
          </ul>
          <p className="public-exemple-legende">{t('Exemple avec des données fictives')}</p>
        </aside>
      </section>

      <section id="fonctionnalites" aria-labelledby="titre-fonctionnalites">
        <h2 id="titre-fonctionnalites">{t('Fonctionnalités')}</h2>

        <div className="public-fonctionnalites">
          {fonctionnalites.map(({ icone, titre, description }) => (
            <article className="public-fonctionnalite" key={titre}>
              <span className="public-fonctionnalite-icone"><IconeMediTrack nom={icone} /></span>
              <h3>{t(titre)}</h3>
              <p>{t(description)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="public-confidentialite" id="a-propos" aria-labelledby="titre-confidentialite">
        <h2 id="titre-confidentialite">{t('Confidentialité et accès')}</h2>
        <p>
          {t('Votre espace personnel est accessible après connexion. Le projet prévoit des accès distincts pour le patient, le tuteur et le superviseur, selon leurs autorisations.')}
        </p>
        <p>
          {t('MediTrack sert à suivre un traitement déjà établi. Les décisions de traitement relèvent des professionnels de santé.')}
        </p>
      </section>
    </main>
  )
}
