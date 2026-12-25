// Animations. Chacune montre quelque chose : où l'on va, ce qui a changé. Aucune ne fait attendre.
// Si l'iPhone est réglé sur « Réduire les animations », tout s'affiche directement.
export const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const doux = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

// Appelle dessiner(0 à 1) à chaque image. S'arrête si l'élément a quitté l'écran.
export function animer(element, duree, dessiner) {
  let debut;
  const image = (t) => {
    if (!element.isConnected) return;
    debut ??= t;
    const p = Math.min(1, (t - debut) / duree);
    dessiner(doux(p));
    if (p < 1) requestAnimationFrame(image);
  };
  requestAnimationFrame(image);
}

// Un montant qui change défile de l'ancienne valeur à la nouvelle. cle : ce que l'on compare d'un affichage à l'autre.
const affiches = new Map();
export function compter(element, cle, valeur, formater, depart) {
  const avant = affiches.get(cle) ?? depart;
  affiches.set(cle, valeur);
  element.textContent = formater(valeur);
  if (avant === undefined || avant === valeur || calme()) return element;
  animer(element, 700, (p) => { element.textContent = formater(Math.round(avant + (valeur - avant) * p)); });
  return element;
}

// Change d'écran en glissant dans le sens de la navigation : 1 = on avance, -1 = on revient, 0 = simple fondu.
export function glisser(sens, changer) {
  if (calme()) { changer(); return; }
  const racine = document.documentElement;
  racine.dataset.sens = sens > 0 ? 'avant' : sens < 0 ? 'retour' : 'fondu';
  if (document.startViewTransition) {
    const t = document.startViewTransition(changer);
    // Une transition interrompue par un autre toucher n'est pas une erreur.
    t.ready.catch(() => {}); t.finished.catch(() => {});
    return;
  }
  // iPhone plus ancien : le nouvel écran arrive seul.
  changer();
  const e = document.getElementById('ecran');
  e.classList.remove('entre');
  void e.offsetWidth;
  e.classList.add('entre');
}
