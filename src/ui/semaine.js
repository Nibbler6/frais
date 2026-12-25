// Accueil : la semaine dessinée comme une route.
import { h, icone } from './dom.js';
import { etat, categorieDe, aCompleter } from './etat.js';
import { construireNote, totalMois } from '../metier/note.js';
import { formaterMontant } from '../metier/argent.js';
import * as D from '../metier/dates.js';
import { manques, justificatifOk, JUSTIFICATIFS } from '../metier/frais.js';
import { texteTrajet } from '../metier/trajets.js';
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
  if (D.jourSemaine(date) > 4 && !j && !frais.length) return null;
  const kmManquants = j ? !j.sansDeplacement && !j.km : frais.length > 0;
  const alerte = kmManquants || frais.some(aCompleter);
  return h('li', { class: `jour${alerte ? ' alerte' : ''}${date === D.aujourdhui() ? ' auj' : ''}${passe ? '' : ' futur'}` },
    h('h3', {}, capitale(D.nomJour(date)), date === D.aujourdhui() && h('small', {}, 'aujourd’hui')),
    h('button', { class: 'trajet', onclick: () => ouvrirTrajet({ date, apres: rafraichir }) },
      j?.sansDeplacement ? h('span', { class: 'pale' }, 'Pas de déplacement') :
        j?.etapes.length ? [h('span', {}, texteTrajet(j.etapes, etat.lieux)), h('b', {}, j.km ? `${j.km} km` : 'km ?')] :
          h('span', { class: kmManquants ? '' : 'bleu' }, kmManquants && icone('alerte', 'i petite'), kmManquants ? 'Trajet à compléter' : 'Ajouter un trajet')),
    frais.map((f) => depense(f, rafraichir, f.semaine !== D.semaineDe(date) && `sur la note ${D.decouperSemaine(f.semaine).numero}`)));
}

export function vueSemaine({ rafraichir }) {
  const s = etat.semaine;
  const note = construireNote(s, etat);
  const mois = D.ajouterJours(D.lundiDe(s), 3).slice(0, 7);
  const m = totalMois(mois, etat);
  const changer = (n) => { etat.semaine = D.semaineDecalee(s, n); rafraichir(); };
  const courante = D.semaineDe(D.aujourdhui());
  const reportes = etat.frais.filter((f) => f.semaine === s && D.semaineDe(f.date) !== s);
  return [
    h('header', { class: 'titre' }, h('div', {}, h('h1', {}, D.libelleSemaine(s)), h('p', {}, D.periode(s)),
      s !== courante && h('button', { class: 'lien', onclick: () => { etat.semaine = courante; rafraichir(); } }, 'Aujourd’hui')),
      h('button', { class: 'rond', 'aria-label': 'Semaine précédente', onclick: () => changer(-1) }, icone('gauche')),
      h('button', { class: 'rond', 'aria-label': 'Semaine suivante', onclick: () => changer(1) }, icone('chevron'))),
    h('section', { class: 'carte total' }, h('strong', { id: 'total-semaine' }, formaterMontant(note.total)),
      h('p', {}, note.note.rembourseeLe ? 'Note remboursée' : note.note.transmiseLe ? 'Note transmise' : note.taux || !note.km ? `${note.nombre} ticket${note.nombre > 1 ? 's' : ''}, ${note.km} km` : 'Kilomètres non comptés : taux à renseigner'),
      h('hr'), h('p', { class: 'deux' }, h('span', {}, `${capitale(D.nomMois(`${mois}-01`))} : ${m.nombre} frais`), h('b', {}, formaterMontant(m.total)))),
    h('ol', { class: 'carte route' }, D.joursDe(s).map((d) => jour(d, rafraichir))),
    reportes.length > 0 && [h('h2', { class: 'groupe' }, 'Reportés d’une autre semaine'),
      h('section', { class: 'carte reportes' }, reportes.map((f) => depense(f, rafraichir, D.dateJour(f.date))))],
  ];
}
