// Case de recherche d'un lieu : société ou adresse, avec les propositions de Google si une clé est réglée.
import { h, remplir, icone, annoncer } from './dom.js';
import { etat } from './etat.js';
import { chercherLieux } from '../services/google.js';

// choisi({ nom, placeId }) : nom écrit par l'utilisateur, placeId absent si le lieu n'a pas été trouvé par Google.
// Avec lierA, on retrouve seulement l'adresse d'un lieu qui a déjà son nom.
export function rechercheLieu({ choisi, lierA }) {
  const cle = etat.reglages.cleGoogle;
  let minuterie, controle;
  const liste = h('div', { class: 'carte lignes', hidden: true });
  const info = h('p', { class: 'aide', role: 'status' });
  const champ = h('input', { name: 'lieu', type: 'text', placeholder: cle ? 'Société ou adresse' : 'Nom du lieu ou ville', 'aria-label': 'Rechercher un lieu', autocomplete: 'off', autocorrect: 'off', enterkeyhint: 'search', value: lierA?.nom ?? '' });
  const montrer = (...e) => { remplir(liste, ...e); liste.hidden = !liste.childElementCount; };
  const vider = () => { controle?.abort(); clearTimeout(minuterie); champ.value = ''; info.textContent = ''; montrer(); };

  function nommer(l) {
    const nom = h('input', { value: champ.value.trim(), 'aria-label': 'Nom sur ta note', autocomplete: 'off', enterkeyhint: 'done' });
    const valider = (e) => {
      e.preventDefault();
      const n = nom.value.trim();
      if (!n) { annoncer('Donne un nom à ce lieu.'); return; }
      vider();
      choisi({ nom: n, placeId: l.placeId });
    };
    montrer(h('form', { class: 'nommer', onsubmit: valider },
      h('p', { class: 'trouve' }, h('b', {}, l.titre), l.detail && h('small', {}, l.detail), h('small', { translate: 'no' }, 'Google Maps')),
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
    if (!cle || texte.length < 3) { montrer(); return; }
    controle = new AbortController();
    const { signal } = controle;
    try {
      const trouves = await chercherLieux(cle, texte, signal);
      if (signal.aborted) return;
      montrer(...trouves.map((l) => h('button', { class: 'ligne', type: 'button', onclick: () => { if (lierA) { vider(); choisi({ nom: lierA.nom, placeId: l.placeId }); } else nommer(l); } },
        h('span', { class: 'corps' }, h('span', {}, l.titre), l.detail && h('small', {}, l.detail)))),
      trouves.length > 0 && h('p', { class: 'source', translate: 'no' }, 'Google Maps'), sansAdresse(texte));
      if (!trouves.length) info.textContent = 'Aucun lieu trouvé. Essaie avec la ville.';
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
    const texte = champ.value.trim();
    if (!texte) return;
    if (cle) chercher(); else { vider(); choisi({ nom: texte }); }
  };
  if (lierA) queueMicrotask(chercher);
  return h('div', { class: 'recherche-lieu' }, h('form', { class: 'ajout', onsubmit: envoyer }, champ, h('button', { class: 'btn second' }, cle ? 'Chercher' : 'Ajouter')), info, liste);
}
