// Notes hebdomadaires : contrôle, Excel, justificatifs à joindre, transmission, remboursement.
import { h, icone, ligne, demander, annoncer, partager } from './dom.js';
import { etat, enregistrer, categorieDe } from './etat.js';
import { compter } from './mouvement.js';
import { avancement } from './route.js';
import { construireNote, semainesUtiles, totalMois } from '../metier/note.js';
import { formaterMontant } from '../metier/argent.js';
import { DESTINATIONS } from '../metier/categories.js';
import { justificatifOk, JUSTIFICATIFS, semaineOuverteApres } from '../metier/frais.js';
import * as D from '../metier/dates.js';
import { remplirModele } from '../excel/remplir.js';
import { modifierFrais } from './saisie.js';
import { ouvrirTrajet } from './trajet.js';

const TYPE_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const etatNote = (n) => (n?.rembourseeLe ? 'Remboursée' : n?.transmiseLe ? 'Transmise' : 'En cours');
const jourDe = (t) => D.dateCourte(D.aujourdhui(new Date(t)));

const nombre = new Intl.NumberFormat('fr-FR');
const pluriel = (n, mot) => `${nombre.format(n)} ${mot}${n > 1 ? 's' : ''}`;

// Deux façons de lire la même chose : par note hebdomadaire, ou ticket par ticket.
export const choixListe = (actif, aller) => h('div', { class: 'segments', role: 'group', 'aria-label': 'Affichage' },
  [['notes', 'Par semaine'], ['frais', 'Tous les frais']].map(([v, nom]) => h('button', { 'aria-pressed': String(v === actif), onclick: () => v !== actif && aller(v) }, nom)));

function totaux() {
  const jour = D.aujourdhui();
  const s = construireNote(D.semaineDe(jour), etat);
  const periodes = [
    { nom: D.libelleSemaine(D.semaineDe(jour)), km: s.km, nombre: s.nombre, total: s.total, indemnites: s.indemnites },
    { nom: D.nomMois(jour), ...totalMois(jour.slice(0, 7), etat) },
    { nom: jour.slice(0, 4), ...totalMois(jour.slice(0, 4), etat) },
  ];
  const colonnes = (valeur, detail) => h('section', { class: 'carte colonnes' }, periodes.map((p) =>
    h('div', {}, h('span', {}, p.nom), h('b', {}, valeur(p)), h('small', {}, detail(p)))));
  return [
    h('h2', { class: 'groupe' }, 'Kilomètres parcourus'),
    colonnes((p) => `${nombre.format(p.km)} km`, (p) => formaterMontant(p.indemnites)),
    h('h2', { class: 'groupe' }, 'Totaux, kilomètres compris'),
    colonnes((p) => formaterMontant(p.total), (p) => pluriel(p.nombre, 'ticket')),
  ];
}

export function vueNotes({ aller }) {
  const courante = D.semaineDe(D.aujourdhui());
  const semaines = [...new Set([...semainesUtiles(etat), courante])].sort().reverse();
  return [
    h('header', { class: 'titre' }, h('h1', {}, 'Notes')),
    choixListe('notes', aller),
    h('section', { class: 'carte lignes' }, semaines.map((s) => {
      const n = construireNote(s, etat);
      return ligne({ icone: n.note.rembourseeLe ? 'coche' : n.note.transmiseLe ? 'envoi' : 'excel', titre: `${D.libelleSemaine(s)}${s.slice(0, 4) === courante.slice(0, 4) ? '' : `, ${s.slice(0, 4)}`}`,
        detail: `${D.periode(s)} · ${etatNote(n.note)}`, droite: formaterMontant(n.total), onclick: () => aller('note', { semaine: s }) });
    })),
    totaux(),
  ];
}

export function vueNote({ rafraichir, aller, options: { semaine } }) {
  const n = construireNote(semaine, etat);
  const { note } = n;
  const ecrireNote = async (plus) => { await enregistrer([['notes', { ...note, ...plus }]]); rafraichir(); };
  const bloquants = n.problemes.filter((p) => p.niveau === 'bloquant');
  let resultat = null, erreur = null;
  if (!etat.modele) erreur = 'Importe d’abord ton modèle Excel dans les réglages.';
  else if (!bloquants.length) {
    try {
      resultat = remplirModele(etat.modele, n.pourExcel);
      if (resultat.totalCentimes !== n.total) throw new Error('Le total de l’Excel ne correspond pas à celui de l’app. Export bloqué : signale ce problème.');
    } catch (e) { resultat = null; erreur = e.message; }
  }
  const vide = !n.nombre && !n.km;
  const aJour = note.empreinte === n.empreinte;
  const coches = new Set(aJour ? note.coches : []);
  const pret = n.lignes.length === coches.size;

  // Le fichier est déjà prêt : iOS exige que le partage parte directement du toucher.
  const exporter = async () => {
    const nom = `${etat.reglages.nomFichier || 'NDF'}-${semaine}.xlsx`;
    const r = await partager(resultat.octets, nom, TYPE_XLSX);
    if (r === 'annule') return;
    await ecrireNote({ empreinte: n.empreinte, genereeLe: Date.now(), coches: [...coches] });
    annoncer(r === 'partage' ? 'Excel partagé' : 'Excel téléchargé');
  };

  const cocher = async (l) => {
    const f = l.frais;
    if (coches.has(f.id)) { coches.delete(f.id); await ecrireNote({ coches: [...coches] }); return; }
    let frais = f;
    if (!justificatifOk(f)) {
      const recu = { a_recuperer: 'original', pdf_a_imprimer: 'pdf_imprime', duplicata_demande: 'duplicata_recu', attestation_a_signer: 'attestation_signee' }[f.justificatif];
      const r = await demander('Justificatif manquant', `Ce ticket est noté « ${JUSTIFICATIFS[f.justificatif].nom} ». La comptabilité a besoin d’un justificatif valable.`,
        [{ nom: `C’est réglé : ${JUSTIFICATIFS[recu].nom.toLowerCase()}`, valeur: 'regle' }, { nom: 'Reporter sur une autre semaine', valeur: 'reporter' }]);
      if (!r) return;
      if (r === 'reporter') {
        const s = semaineOuverteApres(semaine, etat.notes);
        await enregistrer([['frais', { ...f, semaine: s }]]);
        rafraichir();
        annoncer(`Frais reporté en ${D.libelleSemaine(s).toLowerCase()}. Régénère l’Excel.`);
        return;
      }
      frais = { ...f, justificatif: recu };
    }
    coches.add(f.id);
    await enregistrer([['frais', frais], ['notes', { ...note, coches: [...coches] }]]);
    rafraichir();
  };

  const transmettre = async () => {
    if (!await demander(`Marquer la ${D.libelleSemaine(semaine).toLowerCase()} comme transmise ?`, 'Ses frais seront verrouillés.', [{ nom: 'Marquer comme transmise', valeur: true }])) return;
    await ecrireNote({ transmiseLe: Date.now(), taux: n.taux ?? 0, immatriculation: etat.reglages.immatriculation ?? '' });
    annoncer('Note transmise');
  };
  const rouvrir = async () => {
    if (!await demander('Rouvrir cette note ?', 'Ses frais seront de nouveau modifiables.', [{ nom: 'Rouvrir', valeur: true, danger: true }])) return;
    const { transmiseLe, rembourseeLe, taux, immatriculation, ...reste } = note;
    await enregistrer([['notes', reste]]);
    rafraichir();
  };

  return [
    h('header', { class: 'titre' }, h('button', { class: 'rond', 'aria-label': 'Retour aux notes', onclick: () => aller('notes') }, icone('gauche')), h('div', {}, h('h1', {}, D.libelleSemaine(semaine)), h('p', {}, D.periode(semaine)))),
    h('section', { class: 'bilan' }, compter(h('strong', { id: 'total-note', class: 'grand' }), `note ${semaine}`, n.total, formaterMontant),
      h('p', {}, `${n.nombre} ticket${n.nombre > 1 ? 's' : ''}, ${n.km} km${n.taux ? ` à ${String(n.taux / 1000).replace('.', ',')} €` : ''}`)),
    !vide && avancement(['Saisie', 'Excel', 'Transmise', 'Remboursée'], note.rembourseeLe ? 3 : note.transmiseLe ? 2 : aJour ? 1 : 0),
    note.transmiseLe && h('section', { class: 'carte rangs' },
      h('div', { class: 'rang' }, h('span', {}, 'Transmise le'), h('b', {}, jourDe(note.transmiseLe))),
      h('label', { class: 'rang' }, h('span', {}, note.rembourseeLe ? `Remboursée le ${jourDe(note.rembourseeLe)}` : 'Remboursée'),
        h('input', { type: 'checkbox', class: 'bascule', checked: Boolean(note.rembourseeLe), onchange: (e) => ecrireNote({ rembourseeLe: e.target.checked ? Date.now() : null }) }))),
    !note.transmiseLe && n.problemes.length > 0 && [h('h2', { class: 'groupe' }, 'À vérifier avant l’Excel'),
      h('section', { class: 'carte lignes' }, n.problemes.map((p) => ligne({ icone: 'alerte', alerte: true, titre: p.texte, detail: p.niveau === 'bloquant' ? 'À corriger pour créer l’Excel' : '',
        onclick: p.fraisId ? () => modifierFrais(etat.frais.find((f) => f.id === p.fraisId), rafraichir) : p.date ? () => ouvrirTrajet({ date: p.date, apres: rafraichir }) : () => aller('reglages') })))],
    erreur && !vide && h('p', { class: 'aide alerte' }, icone('alerte'), erreur),
    vide ? h('p', { class: 'vide' }, 'Rien à mettre sur cette note pour l’instant.') :
      h('button', { class: `btn${aJour ? ' second' : ''}`, disabled: !resultat, onclick: exporter }, icone('envoi'), aJour ? 'Renvoyer l’Excel' : note.empreinte ? 'Régénérer l’Excel' : 'Créer l’Excel'),
    note.empreinte && !aJour && !note.transmiseLe && h('p', { class: 'aide alerte' }, icone('alerte'), 'La note a changé depuis le dernier Excel. Régénère-le avant d’imprimer.'),
    n.lignes.length > 0 && (aJour || note.transmiseLe) && [h('h2', { class: 'groupe' }, h('span', {}, 'Justificatifs à joindre'), h('span', {}, `${coches.size} sur ${n.lignes.length}`)),
      h('p', { class: 'aide' }, 'Dans l’ordre de l’Excel. Note le numéro au stylo sur chaque ticket.'),
      h('section', { class: 'carte lignes' }, n.lignes.map((l) => h('button', { class: 'ligne', role: 'checkbox', 'aria-checked': String(coches.has(l.frais.id)), disabled: Boolean(note.transmiseLe), onclick: () => cocher(l) },
        h('span', { class: `numero${coches.has(l.frais.id) ? ' fait' : ''}` }, coches.has(l.frais.id) ? icone('coche') : l.numero),
        h('span', { class: 'corps' }, h('span', {}, `${l.numero}. ${l.frais.fournisseur || categorieDe(l.frais).nom}`),
          h('small', {}, `${D.dateCourte(l.frais.date)} · ${DESTINATIONS[l.destination]}${justificatifOk(l.frais) ? '' : ` · ${JUSTIFICATIFS[l.frais.justificatif].nom}`}`)),
        h('span', { class: 'droite' }, formaterMontant(l.frais.montant)))))],
    aJour && !note.transmiseLe && h('button', { class: 'btn', disabled: !pret, onclick: transmettre }, pret ? 'Marquer comme transmise' : 'Coche tous les justificatifs'),
    note.transmiseLe && h('button', { class: 'btn texte', onclick: rouvrir }, 'Rouvrir la note'),
  ];
}
