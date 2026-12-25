// Case de recherche d'un lieu : société ou adresse, avec les propositions des services publics.
import { h, remplir, icone, annoncer } from './dom.js';
import { etat } from './etat.js';
import { chercherLieux } from '../services/cartes.js';

// choisi({ nom, adresse, lon, lat }) : nom écrit par l'utilisateur, position absente si le lieu n'a pas été trouvé.
// domicile: true si l'utilisateur a désigné ce lieu comme son domicile.
// Avec lierA, on retrouve seulement l'adresse d'un lieu qui a déjà son nom.
export function rechercheLieu({ choisi, lierA }) {
  let minuterie, controle;
  const liste = h('div', { class: 'carte lignes', hidden: true });
  const info = h('p', { class: 'aide', role: 'status' });
  const champ = h('input', { name: 'lieu', type: 'text', placeholder: 'Société ou adresse', 'aria-label': 'Rechercher un lieu', autocomplete: 'off', autocorrect: 'off', enterkeyhint: 'search', value: lierA && lierA.nom !== 'Domicile' ? lierA.nom : '' });
  const montrer = (...e) => { remplir(liste, ...e); liste.hidden = !liste.childElementCount; };
  const vider = () => { controle?.abort(); clearTimeout(minuterie); champ.value = ''; info.textContent = ''; montrer(); };

  const position = ({ adresse, lon, lat }) => ({ adresse, lon, lat });
  function nommer(l) {
    const tape = champ.value.trim();
    // Une adresse n'est pas un nom : on demande alors un vrai nom.
    const nom = h('input', { value: /\d/.test(tape) ? '' : tape, placeholder: 'Nom du client…', 'aria-label': 'Nom du lieu', autocomplete: 'off', enterkeyhint: 'done' });
    const valider = (e) => {
      e.preventDefault();
      const n = maison.checked ? 'Domicile' : nom.value.trim();
      if (!n) { annoncer('Donne un nom à ce lieu.'); return; }
      vider();
      choisi({ nom: n, ...position(l), domicile: maison.checked });
    };
    const rangNom = h('label', { class: 'rang' }, h('span', {}, 'Nom du lieu'), nom);
    const maison = h('input', { type: 'checkbox', class: 'bascule', onchange: () => { rangNom.hidden = maison.checked; } });
    montrer(h('form', { class: 'nommer', onsubmit: valider },
      h('p', { class: 'trouve' }, h('b', {}, l.titre), l.detail && h('small', {}, l.detail)),
      !etat.reglages.domicileId && h('label', { class: 'rang' }, h('span', {}, 'C’est mon domicile'), maison),
      rangNom,
      h('button', { class: 'btn' }, 'Ajouter ce lieu')));
    info.textContent = '';
    nom.focus(); nom.select();
  }

  const sansAdresse = (texte) => !lierA && h('button', { class: 'ligne', type: 'button', onclick: () => { vider(); choisi({ nom: texte }); } },
    h('span', { class: 'corps' }, h('span', {}, `Ajouter « ${texte} » sans adresse`), h('small', {}, 'Les km seront à saisir à la main')));

  async function chercher() {
    const texte = champ.value.trim();
    controle?.abort();
    info.textContent = '';
    if (texte.length < 3) { montrer(); if (texte) info.textContent = 'Écris au moins 3 lettres.'; return; }
    controle = new AbortController();
    const { signal } = controle;
    try {
      const trouves = await chercherLieux(texte, signal);
      if (signal.aborted) return;
      montrer(...trouves.map((l) => h('button', { class: 'ligne', type: 'button', onclick: () => { if (lierA) { vider(); choisi({ nom: lierA.nom, ...position(l) }); } else nommer(l); } },
        h('span', { class: 'corps' }, h('span', {}, l.titre), l.detail && h('small', {}, l.detail)))),
      trouves.length > 0 && h('p', { class: 'source' }, 'Sources : IGN, Annuaire des Entreprises'), sansAdresse(texte));
      if (!trouves.length) info.textContent = 'Aucun lieu trouvé. Essaie avec son adresse.';
    } catch (e) {
      if (signal.aborted) return;
      montrer(sansAdresse(texte));
      info.textContent = e.message;
    }
  }
  champ.addEventListener('input', () => { clearTimeout(minuterie); controle?.abort(); minuterie = setTimeout(chercher, 350); });
  const envoyer = (e) => {
    e.preventDefault();
    clearTimeout(minuterie);
    chercher();
  };
  if (lierA) queueMicrotask(chercher);
  return h('div', { class: 'recherche-lieu' }, h('form', { class: 'ajout', onsubmit: envoyer }, champ, h('button', { class: 'btn second' }, 'Chercher')), info, liste);
}
