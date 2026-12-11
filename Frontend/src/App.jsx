import { useState } from 'react'
import Accueil from './Accueil.jsx'
import Connexion from './Connexion.jsx'

export default function App() {
  const [page, setPage] = useState('accueil')

  if (page === 'connexion') {
    return <Connexion retournerAccueil={() => setPage('accueil')} />
  }

  return <Accueil ouvrirConnexion={() => setPage('connexion')} />
}