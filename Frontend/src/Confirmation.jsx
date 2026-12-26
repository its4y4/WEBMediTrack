import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLangue } from './langue.js'
import './Confirmation.css'

/*
 * In-page confirmation window, replacing the browser's window.confirm().
 *
 * Use:   const confirmer = useConfirmer()
 *        if (!(await confirmer({ message: 'Retirer ce médicament ?', ton: 'danger' }))) return
 *
 * Built on <dialog> + showModal(): the browser keeps keyboard focus inside, Escape cancels,
 * and the rest of the page cannot be clicked while it is open.
 * Texts are passed already translated (or as French keys: they go through t()).
 */
const ContexteConfirmation = createContext(null)

export function FournisseurConfirmation({ children }) {
  const { t } = useLangue()
  const [demande, setDemande] = useState(null) // { titre, message, confirmer, annuler, ton, repondre }
  const dialogueRef = useRef(null)

  const confirmer = useCallback((options) => new Promise((resolve) => {
    setDemande({
      titre: 'Confirmation',
      confirmer: 'Confirmer',
      annuler: 'Annuler',
      ton: 'normal', // 'danger': red button, for removing things
      ...options,
      repondre: resolve,
    })
  }), [])

  // Opens the window once the request is rendered
  useEffect(() => {
    const dialogue = dialogueRef.current
    if (demande && dialogue && !dialogue.open) dialogue.showModal()
  }, [demande])

  function fermer(reponse) {
    dialogueRef.current?.close()
    demande?.repondre(reponse)
    setDemande(null)
  }

  return (
    <ContexteConfirmation.Provider value={confirmer}>
      {children}
      {demande && (
        <dialog
          ref={dialogueRef}
          className="confirmation"
          data-ton={demande.ton}
          aria-labelledby="confirmation-titre"
          aria-describedby="confirmation-message"
          // Escape key: the browser closes the dialog → treated as "Annuler"
          onCancel={(evenement) => { evenement.preventDefault(); fermer(false) }}
          // Click on the dark background (outside the box) also cancels
          onClick={(evenement) => { if (evenement.target === evenement.currentTarget) fermer(false) }}
        >
          <div className="confirmation-boite">
            <h2 id="confirmation-titre">{t(demande.titre)}</h2>
            <p id="confirmation-message">{demande.message}</p>
            <div className="confirmation-boutons">
              <button type="button" className="mt-btn mt-btn--secondaire" onClick={() => fermer(false)}>
                {t(demande.annuler)}
              </button>
              <button
                type="button"
                className={`mt-btn ${demande.ton === 'danger' ? 'mt-btn--danger' : 'mt-btn--primaire'}`}
                onClick={() => fermer(true)}
                autoFocus
              >
                {t(demande.confirmer)}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </ContexteConfirmation.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConfirmer() {
  const confirmer = useContext(ContexteConfirmation)
  // Outside the provider (should not happen): fall back to the browser's window
  return confirmer ?? (async ({ message }) => window.confirm(message))
}
