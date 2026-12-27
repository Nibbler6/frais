// Ce que partagent les parcours par étapes : ajout d'un frais, ajout d'un trajet.
import { remplir, h, icone } from './dom.js';
import { fondDeCarte } from './route.js';
import { ajouterJours, aujourdhui, dateJour, estDate, joursDe, semaineDe } from '../metier/dates.js';

// Sans total, il n'y a pas d'étapes à compter : on affiche le titre.
export const enTete = (tete, { titre, n, total, reculer, annuler }) => remplir(tete, fondDeCarte(),
  h('header', { class: 'barre' },
    reculer ? h('button', { class: 'rond', 'aria-label': 'Étape précédente', onclick: reculer }, icone('gauche')) : h('span'),
    h('strong', {}, total ? `Étape ${n + 1} sur ${total}` : titre),
    h('button', { class: 'rond', 'aria-label': 'Annuler', onclick: annuler }, icone('croix'))),
  total && h('div', { class: 'jalons', 'aria-hidden': 'true' }, Array.from({ length: total }, (_, i) => h('i', { class: i <= n ? 'fait' : '' }))));

export const question = (titre, rappel) => h('div', { class: 'question-etape' }, h('h2', { tabindex: '-1' }, titre), rappel && h('p', {}, rappel));

// Remonte en haut et fait glisser la nouvelle étape : 1 = on avance, -1 = on revient.
export function entrer(zone, sens) {
  zone.scrollTop = 0;
  zone.classList.remove('avance', 'recule');
  void zone.offsetWidth;
  zone.classList.add(sens > 0 ? 'avance' : 'recule');
}

// Sur une semaine passée, on propose ses jours ; sinon aujourd'hui et les quatre jours d'avant.
export const joursProposes = (date, jour = aujourdhui()) =>
  (semaineDe(date) < semaineDe(jour) ? joursDe(semaineDe(date)) : [0, 1, 2, 3, 4].map((n) => ajouterJours(jour, -n)));

// Toucher un jour appelle poser(jour) puis choisi(). « Autre date » appelle seulement poser.
export function choixJour({ jours, valeur, poser, choisi }) {
  const jour = aujourdhui();
  const nom = (d) => ({ [jour]: 'Aujourd’hui', [ajouterJours(jour, -1)]: 'Hier' })[d];
  const autre = h('b', {});
  const marquer = (v) => {
    jours.forEach((d, i) => choix[i].setAttribute('aria-pressed', String(d === v)));
    ailleurs.classList.toggle('actif', !jours.includes(v));
    autre.textContent = jours.includes(v) ? '' : dateJour(v);
  };
  const choix = jours.map((d) => h('button', { class: 'choix', onclick: () => { marquer(d); poser(d); choisi(); } }, h('span', {}, nom(d) ?? dateJour(d)), nom(d) && h('small', {}, dateJour(d))));
  const ailleurs = h('label', { class: 'choix date' }, icone('calendrier'), h('span', {}, 'Autre date'), autre,
    // Le calendrier de l'iPhone reste ouvert pendant le choix : on ne redessine pas l'écran.
    h('input', { type: 'date', value: valeur, 'aria-label': 'Autre date', onchange: (e) => { if (estDate(e.target.value)) { marquer(e.target.value); poser(e.target.value); } } }));
  marquer(valeur);
  return h('div', { class: 'liste-choix' }, choix, ailleurs);
}
