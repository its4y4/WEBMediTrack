// Each person gets their own soft colour, always the same (computed from the name):
// in a list, a tutor recognises people at a glance. CSS: [data-teinte="..."].
const teintes = ['teal', 'corail', 'violet', 'ambre', 'bleu', 'rose']

export function teinteAvatar(nom = '') {
  return teintes[[...nom].reduce((somme, lettre) => somme + lettre.charCodeAt(0), 0) % teintes.length]
}
