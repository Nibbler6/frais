// Tous les frais, par mois, avec recherche et filtres.
import { remplir, h, ligne } from './dom.js';
import { etat, categorieDe, noteDe, aCompleter } from './etat.js';
import { formaterMontant } from '../metier/argent.js';
import { dateJour, moisAnnee, dateCourte } from '../metier/dates.js';
import { statut, STATUTS } from '../metier/frais.js';
import { CHAMPS } from '../metier/categories.js';
import { totalMois } from '../metier/note.js';
import { detailFrais } from './semaine.js';
import { modifierFrais } from './saisie.js';
import { choixListe } from './notes.js';

const criteres = { texte: '', categorie: '', filtre: '' };
const simple = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function vueFrais({ rafraichir, options, aller }) {
  if (options?.filtre) Object.assign(criteres, { texte: '', categorie: '', filtre: options.filtre });
  const resultats = h('div');
  const dessiner = () => {
    const trouves = etat.frais.filter((f) => {
      if (criteres.categorie && f.categorieId !== criteres.categorie) return false;
      if (criteres.filtre === 'completer' ? !aCompleter(f) : criteres.filtre && (statut(f, noteDe(f.semaine), etat.categories) !== criteres.filtre || (criteres.filtre === 'pret' && aCompleter(f)))) return false;
      const contenu = simple([categorieDe(f)?.nom, dateCourte(f.date), f.montant && formaterMontant(f.montant), ...Object.keys(CHAMPS).map((k) => f[k])].join(' '));
      return simple(criteres.texte).split(/\s+/).every((mot) => contenu.includes(mot));
    }).sort((a, b) => b.date.localeCompare(a.date) || b.creeLe - a.creeLe);
    const mois = [...new Set(trouves.map((f) => f.date.slice(0, 7)))];
    const filtre = criteres.texte || criteres.categorie || criteres.filtre;
    remplir(resultats, ...(trouves.length ? mois.flatMap((m) => {
      const ici = trouves.filter((f) => f.date.startsWith(m));
      const total = filtre ? ici.reduce((s, f) => s + (f.montant ?? 0), 0) : totalMois(m, etat).total;
      return [h('h2', { class: 'groupe' }, h('span', {}, moisAnnee(`${m}-01`)), h('span', {}, `${formaterMontant(total)}${filtre ? '' : ', km compris'}`)),
        h('section', { class: 'carte lignes' }, ici.map((f) => {
          const d = detailFrais(f);
          const st = statut(f, noteDe(f.semaine), etat.categories);
          return ligne({ icone: d.alerte ? 'alerte' : categorieDe(f)?.icone ?? 'autre', alerte: d.alerte, titre: categorieDe(f)?.nom ?? 'Sans catégorie',
            detail: [dateJour(f.date), d.texte, !(d.alerte && st === 'pret') && STATUTS[st]].filter(Boolean).join(' · '), droite: f.montant ? formaterMontant(f.montant) : '?', onclick: () => modifierFrais(f, rafraichir) });
        }))];
    }) : [h('p', { class: 'vide' }, etat.frais.length ? 'Aucun frais ne correspond à ta recherche.' : 'Aucun frais pour l’instant. Touche le bouton + juste après ta prochaine dépense.')]));
  };
  dessiner();
  const choix = (nom, cle, options_) => h('select', { 'aria-label': nom, value: criteres[cle], onchange: (e) => { criteres[cle] = e.target.value; dessiner(); } }, options_.map(([v, t]) => h('option', { value: v }, t)));
  return [
    h('header', { class: 'titre' }, h('h1', {}, 'Frais')),
    choixListe('frais', aller),
    h('input', { type: 'search', class: 'recherche', placeholder: 'Rechercher', 'aria-label': 'Rechercher', value: criteres.texte, oninput: (e) => { criteres.texte = e.target.value; dessiner(); } }),
    h('div', { class: 'filtres' },
      choix('Catégorie', 'categorie', [['', 'Toutes les catégories'], ...etat.categories.map((c) => [c.id, c.nom])]),
      choix('Statut', 'filtre', [['', 'Tous les statuts'], ['completer', 'À compléter'], ...Object.entries(STATUTS)])),
    resultats,
  ];
}
