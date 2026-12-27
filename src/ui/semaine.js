// La semaine, jour par jour, le long de la route.
import { h, icone } from './dom.js';
import { etat, categorieDe, aCompleter, kmManquants, jourACompleter } from './etat.js';
import { compter } from './mouvement.js';
import { relierJours } from './route.js';
import { construireNote } from '../metier/note.js';
import { formaterMontant } from '../metier/argent.js';
import * as D from '../metier/dates.js';
import { manques, justificatifOk, JUSTIFICATIFS } from '../metier/frais.js';
import { trajetAffiche, trajetCourt } from '../metier/trajets.js';
import { modifierFrais } from './saisie.js';
import { ouvrirTrajet } from './trajet.js';

const capitale = (t) => t[0].toUpperCase() + t.slice(1);

export function detailFrais(f) {
  const m = manques(f, etat.categories);
  if (m.length) return { alerte: true, texte: `Il manque : ${m.join(', ').toLowerCase()}` };
  if (!justificatifOk(f)) return { alerte: true, texte: JUSTIFICATIFS[f.justificatif].nom };
  return { alerte: false, texte: f.fournisseur || f.convives || f.nature || f.motif || '' };
}

const depense = (f, rafraichir, precision) => {
  const d = detailFrais(f);
  const texte = [d.texte, precision].filter(Boolean).join(' · ');
  return h('button', { class: 'depense', onclick: () => modifierFrais(f, rafraichir) },
    h('span', { class: 'corps' }, h('span', {}, categorieDe(f)?.nom ?? 'Sans catégorie'), texte && h('small', {}, d.alerte && icone('alerte', 'i petite'), texte)),
    h('b', {}, f.montant ? formaterMontant(f.montant) : '?'));
};

function jour(date, rafraichir) {
  const j = etat.journees.find((x) => x.date === date);
  const frais = etat.frais.filter((f) => f.date === date).sort((a, b) => a.creeLe - b.creeLe);
  const passe = date <= D.aujourdhui();
  const sansKm = kmManquants(date), alerte = jourACompleter(date);
  return h('li', { 'data-date': date, class: `jour${alerte ? ' alerte' : ''}${date === D.aujourdhui() ? ' auj' : ''}${passe ? '' : ' futur'}` },
    h('span', { class: 'borne', 'aria-hidden': 'true' }, h('small', {}, D.jourCourt(date)), h('b', {}, Number(date.slice(8)))),
    h('h3', { class: 'lu' }, capitale(D.nomJour(date)), date === D.aujourdhui() && ', aujourd’hui'),
    h('button', { class: 'trajet', 'aria-label': j?.etapes.length ? `Trajet : ${trajetAffiche(j.etapes, etat.lieux, etat.reglages.domicileId)}, ${j.km ? `${j.km} km` : 'kilomètres manquants'}` : undefined, onclick: () => ouvrirTrajet({ date, apres: rafraichir }) },
      j?.sansDeplacement ? h('span', { class: 'pale' }, 'Pas de déplacement') :
        j?.etapes.length ? [h('span', {}, trajetCourt(j.etapes, etat.lieux, etat.reglages.domicileId)), h('b', {}, j.km ? `${j.km} km` : 'km ?')] :
          h('span', { class: sansKm ? '' : 'bleu' }, sansKm && icone('alerte', 'i petite'), sansKm ? 'Trajet à compléter' : 'Ajouter un trajet')),
    frais.map((f) => depense(f, rafraichir, f.semaine !== D.semaineDe(date) && `sur la note ${D.decouperSemaine(f.semaine).numero}`)));
}

export function vueSemaine({ rafraichir, changer, entree, options }) {
  const s = etat.semaine;
  const note = construireNote(s, etat);
  const decaler = (n) => { etat.semaine = D.semaineDecalee(s, n); changer(n); };
  const courante = D.semaineDe(D.aujourdhui());
  if (options?.date) requestAnimationFrame(() => document.querySelector(`[data-date="${options.date}"]`)?.scrollIntoView({ block: 'nearest' }));
  const reportes = etat.frais.filter((f) => f.semaine === s && D.semaineDe(f.date) !== s);
  return [
    h('header', { class: 'titre' }, h('div', {}, h('h1', {}, D.libelleSemaine(s)), h('p', {}, D.periode(s))),
      h('button', { class: 'rond', 'aria-label': 'Semaine précédente', onclick: () => decaler(-1) }, icone('gauche')),
      h('button', { class: 'rond', 'aria-label': 'Semaine suivante', onclick: () => decaler(1) }, icone('chevron'))),
    h('section', { class: 'bilan' }, compter(h('strong', { id: 'total-semaine', class: 'grand' }), s, note.total, formaterMontant),
      h('p', {}, note.note.rembourseeLe ? 'Note remboursée' : note.note.transmiseLe ? 'Note transmise' : note.taux || !note.km ? `${note.nombre} ticket${note.nombre > 1 ? 's' : ''}, ${note.km} km` : 'Kilomètres non comptés : taux à renseigner'),
      // À droite du total : les flèches et le montant ne bougent pas d'une semaine à l'autre.
      s !== courante && h('button', { class: 'lien', onclick: () => { etat.semaine = courante; changer(s < courante ? 1 : -1); } }, 'Aujourd’hui')),
    relierJours(h('ol', { class: 'route' }, D.joursDe(s).map((d) => jour(d, rafraichir))), entree),
    reportes.length > 0 && [h('h2', { class: 'groupe' }, 'Reportés d’une autre semaine'),
      h('section', { class: 'carte reportes' }, reportes.map((f) => depense(f, rafraichir, D.dateJour(f.date))))],
  ];
}
