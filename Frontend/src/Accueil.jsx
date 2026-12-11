import './Accueil.css'
export default function Accueil({ ouvrirConnexion }) { 
  return (
    <main className="accueil">
      <h1>Vos médicaments, tout simplement.</h1>
      <p>Consultez vos prises du jour et suivez votre stock de médicaments.</p>
      <button type="button" onClick={ouvrirConnexion}>
        Se connecter
      </button>

      <h2>Fonctionnalités</h2>
      <ul>
        <li>Consulter les prises prévues</li>
        <li>Confirmer une prise</li>
        <li>Voir les alertes de stock faible</li>
      </ul>
    </main>
  )
}
