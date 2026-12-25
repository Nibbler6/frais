import { calme } from './mouvement.js';

// Petits outils d'affichage. Tout texte passe par textContent : rien n'est interprété comme du HTML.
export function h(balise, props = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  // La valeur d'une liste ne peut être posée qu'après ses options.
  e.append(...enfants.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  if (balise === 'select' && props?.value !== undefined) e.value = props.value;
  return e;
}

// Remplace le contenu d'un élément, en ignorant les parties absentes (false, null).
export const remplir = (e, ...enfants) =>
  e.replaceChildren(...enfants.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));

export function icone(nom, classe = 'i') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', classe);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#${nom}`);
  svg.append(use);
  return svg;
}

export const idNeuf = () => crypto.randomUUID();

// Ferme tout de suite, pour rendre la main, puis laisse une image inerte finir de glisser.
function ranger(d) {
  d.close();
  if (calme()) { d.remove(); return; }
  d.inert = true;
  d.setAttribute('aria-hidden', 'true');
  d.classList.add('sort');
  setTimeout(() => d.remove(), 260);
}
const balayer = () => document.querySelectorAll('dialog.sort').forEach((d) => d.remove());

// Plein écran, glissé depuis le bas. contenu(fermer) renvoie les éléments à afficher.
export function ouvrirFeuille(contenu, { classe = '', surAnnulation } = {}) {
  const d = h('dialog', { class: `feuille ${classe}` });
  const fermer = () => { if (d.open) ranger(d); };
  d.addEventListener('cancel', (e) => { e.preventDefault(); (surAnnulation ?? fermer)(); });
  balayer();
  d.append(...[contenu(fermer)].flat());
  document.body.append(d);
  d.showModal();
  return { element: d, fermer };
}

// Question avec un bouton par réponse. Renvoie la valeur choisie, ou null.
export function demander(titre, texte, choix, annuler = 'Annuler') {
  return new Promise((ok) => {
    const d = h('dialog', { class: 'question' });
    const finir = (v) => { if (d.open) ranger(d); ok(v); };
    d.addEventListener('cancel', (e) => { e.preventDefault(); finir(null); });
    d.append(
      h('h2', {}, titre), texte ? h('p', {}, texte) : '',
      ...choix.map(({ nom, valeur, danger }, i) =>
        h('button', { class: danger ? 'btn danger' : i ? 'btn second' : 'btn', onclick: () => finir(valeur) }, danger && icone('corbeille'), nom)),
      h('button', { class: 'btn texte', onclick: () => finir(null) }, annuler));
    balayer();
    document.body.append(d);
    d.showModal();
  });
}

let minuterie;
export function annoncer(texte, action) {
  const z = document.getElementById('annonce');
  clearTimeout(minuterie);
  remplir(z, h('div', { class: 'annonce' }, h('span', {}, texte),
    action && h('button', { onclick: () => { z.replaceChildren(); action.faire(); } }, action.nom)));
  // Au-dessus des feuilles ouvertes, qui occupent la couche supérieure de la page.
  if (z.showPopover) { if (z.matches(':popover-open')) z.hidePopover(); z.showPopover(); }
  minuterie = setTimeout(() => { z.replaceChildren(); if (z.hidePopover && z.matches(':popover-open')) z.hidePopover(); }, action ? 9000 : 3200);
}

export const ligne = ({ icone: ic, titre, detail, droite, alerte, onclick }) =>
  h(onclick ? 'button' : 'div', { class: 'ligne', onclick },
    ic && h('span', { class: `pastille${alerte ? ' alerte' : ''}` }, icone(ic)),
    h('span', { class: 'corps' }, h('span', {}, titre), detail && h('small', {}, detail)),
    droite && h('span', { class: 'droite' }, droite),
    onclick && !droite && icone('chevron', 'i pale'));

export const champ = (nom, controle, aide) => h('label', { class: 'champ' }, h('span', {}, nom), controle, aide && h('small', {}, aide));

export async function partager(octets, nom, type) {
  const fichier = new File([octets], nom, { type });
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return 'partage'; } catch (e) {
      if (e.name === 'AbortError') return 'annule';
    }
  }
  telecharger(fichier);
  return 'telechargement';
}
export function telecharger(fichier) {
  const url = URL.createObjectURL(fichier);
  const a = h('a', { href: url, download: fichier.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
