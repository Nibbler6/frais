// Accueil : la semaine sur la carte, ce qui demande une action, ce qu'on te doit.
import { h, icone, ligne } from './dom.js';
import { etat, aCompleter, jourACompleter, sauvegardeAFaire, installee } from './etat.js';
import { carteSemaine } from './route.js';
import { compter } from './mouvement.js';
import { construireNote, totalMois, notesParEtat } from '../metier/note.js';
import { formaterMontant } from '../metier/argent.js';
import * as D from '../metier/dates.js';

const iPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const depuis = (t) => {
  const jours = Math.round((new Date(D.aujourdhui()) - new Date(D.aujourdhui(new Date(t)))) / 86400000);
  return jours > 0 ? `il y a ${jours} jour${jours > 1 ? 's' : ''}` : 'aujourd’hui';
};
const capitale = (t) => t[0].toUpperCase() + t.slice(1);

// La route se trace à l'ouverture de l'app et quand la semaine a changé, pas à chaque retour sur l'accueil.
let dejaTrace;

export function vueAccueil({ aller }) {
  const jour = D.aujourdhui();
  const courante = D.semaineDe(jour);
  const { attente, aEnvoyer, rembourse } = notesParEtat(etat, jour);
  const semaine = construireNote(courante, etat);
  const versSemaine = (date) => { etat.semaine = courante; aller('semaine', { date }); };
  const jours = D.joursDe(courante).map((date) => {
    const j = etat.journees.find((x) => x.date === date);
    const frais = etat.frais.filter((f) => f.date === date);
    return { date, nom: capitale(D.jourLong(date)), montant: formaterMontant(totalMois(date, etat).total), alerte: jourACompleter(date), vide: !frais.length && !j?.etapes.length,
      aujourdhui: date === jour, ouvrir: () => versSemaine(date) };
  }).filter((j, i) => i < 5 || !j.vide || j.aujourdhui);
  const signature = JSON.stringify(jours);
  const tracer = signature !== dejaTrace;
  dejaTrace = signature;

  const versNote = (n, ic, detail) => ligne({ icone: ic, titre: D.libelleSemaine(n.note.id), detail, droite: formaterMontant(n.total), onclick: () => aller('note', { semaine: n.note.id }) });
  const incomplets = etat.frais.filter(aCompleter);
  const annonces = [
    iPhone() && !installee() && ligne({ icone: 'installer', alerte: true, titre: 'Installe d’abord l’app', detail: 'Partager, puis « Sur l’écran d’accueil ». Sinon, tes données resteront dans Safari.' }),
    !etat.modele && ligne({ icone: 'excel', titre: 'Importer ton modèle Excel', detail: 'À faire une fois, pour créer tes notes', onclick: () => aller('reglages') }),
    !etat.reglages.domicileId && ligne({ icone: 'maison', titre: 'Indiquer ton domicile', detail: 'Pour vérifier le retour de tes tournées', onclick: () => aller('reglages') }),
    incomplets.length > 0 && ligne({ icone: 'alerte', alerte: true, titre: `${incomplets.length} frais à compléter`, detail: 'Information ou justificatif manquant', onclick: () => aller('frais', { filtre: 'completer' }) }),
    sauvegardeAFaire() && ligne({ icone: 'sauver', titre: 'Penser à sauvegarder', detail: 'Dernière sauvegarde il y a plus de 7 jours', onclick: () => aller('reglages') }),
  ].filter(Boolean);

  return [
    h('section', { class: 'hero' },
      carteSemaine(jours, tracer),
      h('header', { class: 'titre' },
        h('button', { class: 'bilan', onclick: () => versSemaine() }, h('h1', {}, D.libelleSemaine(courante)),
          compter(h('strong', { class: 'grand' }), 'accueil', semaine.total, formaterMontant, 0)),
        h('button', { class: 'rond', 'aria-label': 'Réglages', onclick: () => aller('reglages') }, icone('reglages')))),
    h('div', { class: 'panneau' },
      annonces.length > 0 && h('section', { class: 'lignes' }, annonces),
      h('section', {},
        h('div', { class: 'intitule' }, h('h2', {}, 'À rembourser'), h('strong', { id: 'total-attente' }, formaterMontant(attente.reduce((s, n) => s + n.total, 0)))),
        attente.length > 0 ? h('div', { class: 'lignes' }, attente.map((n) => versNote(n, 'envoi', `Transmise ${depuis(n.note.transmiseLe)}`))) :
          h('p', { class: 'aide' }, 'Aucune note transmise en attente'),
        rembourse > 0 && h('p', { class: 'aide' }, `Déjà remboursé en ${jour.slice(0, 4)} : ${formaterMontant(rembourse)}`)),
      aEnvoyer.length > 0 && h('section', {}, h('div', { class: 'intitule' }, h('h2', {}, 'Notes à envoyer')),
        h('div', { class: 'lignes' }, aEnvoyer.map((n) => versNote(n, 'excel', D.periode(n.note.id)))))),
  ];
}
