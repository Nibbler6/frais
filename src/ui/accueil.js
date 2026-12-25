// Accueil : remboursements attendus, notes à envoyer, kilomètres et totaux.
import { h, ligne } from './dom.js';
import { etat, aCompleter, sauvegardeAFaire, installee } from './etat.js';
import { construireNote, totalMois, notesParEtat } from '../metier/note.js';
import { formaterMontant } from '../metier/argent.js';
import * as D from '../metier/dates.js';

const iPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const nombre = new Intl.NumberFormat('fr-FR');
const pluriel = (n, mot) => `${nombre.format(n)} ${mot}${n > 1 ? 's' : ''}`;
const depuis = (t) => {
  const jours = Math.round((new Date(D.aujourdhui()) - new Date(D.aujourdhui(new Date(t)))) / 86400000);
  return jours > 0 ? `il y a ${pluriel(jours, 'jour')}` : 'aujourd’hui';
};

export function vueAccueil({ aller }) {
  const jour = D.aujourdhui();
  const courante = D.semaineDe(jour);
  const { attente, aEnvoyer, rembourse } = notesParEtat(etat, jour);
  const semaine = construireNote(courante, etat);
  const periodes = [
    { nom: D.libelleSemaine(courante), km: semaine.km, nombre: semaine.nombre, total: semaine.total, indemnites: semaine.indemnites },
    { nom: D.nomMois(jour), ...totalMois(jour.slice(0, 7), etat) },
    { nom: jour.slice(0, 4), ...totalMois(jour.slice(0, 4), etat) },
  ];
  const colonnes = (valeur, detail) => h('section', { class: 'carte colonnes' }, periodes.map((p) =>
    h('div', {}, h('span', {}, p.nom), h('b', {}, valeur(p)), h('small', {}, detail(p)))));
  const versNote = (n, icone, detail) => ligne({ icone, titre: D.libelleSemaine(n.note.id), detail, droite: formaterMontant(n.total), onclick: () => aller('note', { semaine: n.note.id }) });
  const incomplets = etat.frais.filter(aCompleter).length;
  const annonces = [
    iPhone() && !installee() && ligne({ icone: 'installer', alerte: true, titre: 'Installe d’abord l’app', detail: 'Partager, puis « Sur l’écran d’accueil ». Sinon, tes données resteront dans Safari.' }),
    !etat.modele && ligne({ icone: 'excel', titre: 'Importer ton modèle Excel', detail: 'À faire une fois, pour créer tes notes', onclick: () => aller('reglages') }),
    !etat.reglages.domicileId && ligne({ icone: 'maison', titre: 'Indiquer ton domicile', detail: 'Pour vérifier le retour de tes tournées', onclick: () => aller('reglages') }),
    incomplets > 0 && ligne({ icone: 'alerte', alerte: true, titre: `${incomplets} frais à compléter`, detail: 'Information ou justificatif manquant', onclick: () => aller('frais', { filtre: 'completer' }) }),
    sauvegardeAFaire() && ligne({ icone: 'sauver', titre: 'Penser à sauvegarder', detail: 'Dernière sauvegarde il y a plus de 7 jours', onclick: () => aller('reglages') }),
  ].filter(Boolean);

  return [
    h('header', { class: 'titre' }, h('h1', {}, 'Accueil')),
    h('section', { class: 'carte' },
      h('div', { class: 'total' }, h('p', { class: 'chapeau' }, 'En attente de remboursement'),
        h('strong', { id: 'total-attente' }, formaterMontant(attente.reduce((s, n) => s + n.total, 0))),
        h('p', {}, rembourse ? `Déjà remboursé en ${jour.slice(0, 4)} : ${formaterMontant(rembourse)}` : attente.length ? '' : 'Aucune note transmise en attente')),
      attente.length > 0 && h('div', { class: 'lignes suite' }, attente.map((n) => versNote(n, 'envoi', `Transmise ${depuis(n.note.transmiseLe)}`)))),
    annonces.length > 0 && h('section', { class: 'carte lignes' }, annonces),
    aEnvoyer.length > 0 && [h('h2', { class: 'groupe' }, 'Notes à envoyer'),
      h('section', { class: 'carte lignes' }, aEnvoyer.map((n) => versNote(n, 'excel', D.periode(n.note.id))))],
    h('h2', { class: 'groupe' }, 'Kilomètres parcourus'),
    colonnes((p) => `${nombre.format(p.km)} km`, (p) => formaterMontant(p.indemnites)),
    h('h2', { class: 'groupe' }, 'Totaux, kilomètres compris'),
    colonnes((p) => formaterMontant(p.total), (p) => pluriel(p.nombre, 'ticket')),
  ];
}
