// Calcule les formules du modèle pour que les totaux soient déjà justes dans
// l'aperçu de l'iPhone, qui ne recalcule pas toujours. Excel, lui, recalcule à l'ouverture.
// Tout se fait en entiers (cent-millièmes) pour éviter les erreurs d'arrondi.

const ECHELLE = 100000;
export const enEntier = (n) => Math.round(n * ECHELLE);
export const enNombre = (e) => e / ECHELLE;

function casesDe(plage) {
  const m = plage.match(/^([A-Z])(\d+)(?::([A-Z])(\d+))?$/);
  if (!m) throw new Error(`Formule non prise en charge : ${plage}`);
  const [, c1, l1, c2 = c1, l2 = l1] = m;
  const cases = [];
  for (let l = Number(l1); l <= Number(l2); l++)
    for (let c = c1.charCodeAt(0); c <= c2.charCodeAt(0); c++) cases.push(String.fromCharCode(c) + l);
  return cases;
}

// formules : { F11: 'SUM(F6:F10)', ... } ; valeurDe(ref) : contenu d'une case sans formule
export function calculer(formules, valeurDe) {
  const resultats = {};
  const valeur = (ref) => {
    if (!(ref in formules)) {
      const v = valeurDe(ref);
      return typeof v === 'number' ? enEntier(v) : 0; // comme SUM, on ignore les textes
    }
    if (!(ref in resultats)) resultats[ref] = evaluer(formules[ref]);
    return resultats[ref];
  };
  const evaluer = (formule) => {
    const f = formule.replace(/\s/g, '');
    const somme = f.match(/^SUM\(([^()]*)\)$/);
    if (somme)
      return somme[1].split(',').reduce((total, a) => {
        const signe = a.startsWith('-') ? -1 : 1;
        return total + signe * casesDe(a.replace(/^-/, '')).reduce((s, ref) => s + valeur(ref), 0);
      }, 0);
    const produit = f.match(/^([A-Z]\d+)\*([A-Z]\d+)$/);
    if (produit) return Math.round((valeur(produit[1]) * valeur(produit[2])) / ECHELLE);
    if (/^[A-Z]\d+$/.test(f)) return valeur(f);
    throw new Error(`Formule non prise en charge : ${formule}`);
  };
  Object.keys(formules).forEach(valeur);
  return resultats;
}
