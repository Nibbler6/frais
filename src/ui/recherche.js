// Case de recherche d'un lieu : société ou adresse, avec les propositions des services publics.
import { h, remplir, icone, annoncer } from './dom.js';
import { chercherLieux } from '../services/cartes.js';

// choisi({ nom, adresse, lon, lat }) : nom écrit par l'utilisateur, position absente si le lieu n'a pas été trouvé.
// Avec lierA, on retrouve seulement l'adresse d'un lieu qui a déjà son nom.
export function rechercheLieu({ choisi, lierA }) {
  let minuterie, controle;
  const liste = h('div', { class: 'carte lignes', hidden: true });
  const info = h('p', { class: 'aide', role: 'status' });
  const champ = h('input', { name: 'lieu', type: 'text', placeholder: 'Société ou adresse', 'aria-label': 'Rechercher un lieu', autocomplete: 'off', autocorrect: 'off', enterkeyhint: 'search', value: lierA?.nom ?? '' });
  const montrer = (...e) => { remplir(liste, ...e); liste.hidden = !liste.childElementCount; };
  const vider = () => { controle?.abort(); clearTimeout(minuterie); champ.value = ''; info.textContent = ''; montrer(); };

  const position = ({ adresse, lon, lat }) => ({ adresse, lon, lat });
  function nommer(l) {
    const nom = h('input', { value: champ.value.trim(), 'aria-label': 'Nom sur ta note', autocomplete: 'off', enterkeyhint: 'done' });
    const valider = (e) => {
      e.preventDefault();
      const n = nom.value.trim();
      if (!n) { annoncer('Donne un nom à ce lieu.'); return; }
      vider();
      choisi({ nom: n, ...position(l) });
    };
    montrer(h('form', { class: 'nommer', onsubmit: valider },
      h('p', { class: 'trouve' }, h('b', {}, l.titre), l.detail && h('small', {}, l.detail)),
      h('label', { class: 'rang' }, h('span', {}, 'Nom sur ta note'), nom),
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
