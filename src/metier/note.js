// Assemble une note hebdomadaire à partir des frais et des trajets.
import { correspondance } from '../excel/correspondance.js';
import { DESTINATIONS } from './categories.js';
import { joursDe, decouperSemaine, dateJour, semaineDe } from './dates.js';
import { manques, justificatifOk, JUSTIFICATIFS } from './frais.js';
import { texteTrajet, manqueRetour } from './trajets.js';
import { totalNote, formaterMontant } from './argent.js';

export function construireNote(semaine, { frais, journees, categories, lieux, notes, reglages }) {
  const note = notes.find((n) => n.id === semaine) ?? { id: semaine, coches: [] };
  const taux = note.transmiseLe ? note.taux : reglages.taux;
  const problemes = [];
  const bloquant = (texte, cible = {}) => problemes.push({ niveau: 'bloquant', texte, ...cible });
  const attention = (texte, cible = {}) => problemes.push({ niveau: 'attention', texte, ...cible });

  const miens = frais.filter((f) => f.semaine === semaine).sort((a, b) => a.date.localeCompare(b.date) || a.creeLe - b.creeLe);
  const nomDe = (f) => `${categories.find((c) => c.id === f.categorieId)?.nom ?? 'Frais'} du ${dateJour(f.date)}`;

  // Trajets. Samedi et dimanche s'ajoutent à la ligne du vendredi.
  const dates = joursDe(semaine);
  const parDate = (d) => journees.find((j) => j.date === d);
  const jours = dates.slice(0, 5).map((d) => {
    const j = parDate(d);
    return { trajet: j ? texteTrajet(j.etapes, lieux, reglages.domicileId) : '', km: j?.km ?? 0 };
  });
  dates.slice(5).forEach((d, i) => {
    const j = parDate(d);
    if (!j || (!j.km && !j.etapes.length)) return;
    const texte = `${i ? 'DIM' : 'SAM'} : ${texteTrajet(j.etapes, lieux, reglages.domicileId)}`;
    jours[4].trajet = jours[4].trajet ? `${jours[4].trajet} / ${texte}` : texte;
    jours[4].km += j.km ?? 0;
  });
  dates.forEach((d) => {
    const j = parDate(d);
    if (j?.sansDeplacement) return;
    if (j && j.etapes.length && !j.km) bloquant(`Kilomètres manquants ${dateJour(d)}`, { date: d });
    else if (j?.km && j.etapes.length < 2) bloquant(`Trajet manquant ${dateJour(d)}`, { date: d });
    else if (!j && frais.some((f) => f.date === d)) attention(`Pas de trajet ${dateJour(d)}, alors qu’il y a des frais`, { date: d });
    if (j?.etapes.length && manqueRetour(j.etapes, reglages.domicileId)) attention(`${dateJour(d)} : pas de retour au domicile`, { date: d });
  });
  const km = jours.reduce((s, j) => s + j.km, 0);
  if (km && !taux) bloquant('Taux kilométrique à renseigner dans les réglages');

  // Tickets, dans l'ordre des cases de l'Excel.
  const montants = {};
  const lignes = [];
  const complets = miens.filter((f) => {
    const m = manques(f, categories);
    if (m.length) bloquant(`${nomDe(f)} : il manque ${m.join(', ').toLowerCase()}`, { fraisId: f.id });
    return !m.length;
  });
  for (const [destination, cases] of Object.entries(correspondance.montants)) {
    const ici = complets.filter((f) => categories.find((c) => c.id === f.categorieId).destination === destination);
    if (!ici.length) continue;
    montants[destination] = ici.map((f) => f.montant);
    if (ici.length > cases.length)
      bloquant(`${DESTINATIONS[destination]} : ${ici.length} tickets pour ${cases.length} case${cases.length > 1 ? 's' : ''}. Reporte un ticket sur une autre semaine.`, { fraisId: ici.at(-1).id });
    ici.forEach((f) => lignes.push({ numero: lignes.length + 1, frais: f, destination }));
  }
  for (const f of complets) {
    if (!justificatifOk(f)) attention(`${nomDe(f)} : justificatif « ${JUSTIFICATIFS[f.justificatif]?.nom ?? 'inconnu'} »`, { fraisId: f.id });
    if (semaineDe(f.date) > semaine) attention(`${nomDe(f)} : la date est après la semaine de la note`, { fraisId: f.id });
  }
  complets.forEach((f, i) => {
    if (complets.slice(0, i).some((x) => x.date === f.date && x.montant === f.montant))
      attention(`${nomDe(f)}, ${formaterMontant(f.montant)} : doublon possible`, { fraisId: f.id });
  });

  const natures = lignes.filter((l) => l.destination === 'autres')
    .map(({ frais: f }) => f.nature?.trim() || categories.find((c) => c.id === f.categorieId).nom);
  const { annee, numero } = decouperSemaine(semaine);
  const pourExcel = {
    annee, semaine: numero, jours, montants, natureAutres: [...new Set(natures)].join(', '),
    ...(taux ? { tauxMilliemes: taux } : {}),
    immatriculation: (note.transmiseLe ? note.immatriculation : reglages.immatriculation) || undefined,
  };
  return {
    note, pourExcel, lignes, problemes, km, taux, nombre: miens.length,
    total: totalNote(miens.map((f) => f.montant ?? 0), km, taux),
    indemnites: totalNote([], km, taux),
    totalExportable: totalNote(complets.map((f) => f.montant), km, taux),
    empreinte: JSON.stringify([pourExcel, lignes.map((l) => l.frais.id)]),
  };
}

// Un mois (« 2026-11 ») ou une année (« 2026 ») se compte à la date des dépenses, pas à celle de la note.
export function totalMois(mois, { frais, journees, notes, reglages }) {
  const f = frais.filter((x) => x.date.startsWith(mois));
  const roulees = journees.filter((j) => j.date.startsWith(mois) && j.km);
  const kmEuros = roulees.reduce((s, j) => {
      const n = notes.find((x) => x.id === semaineDe(j.date));
      return s + j.km * ((n?.transmiseLe ? n.taux : reglages.taux) ?? 0);
    }, 0);
  const tickets = f.reduce((s, x) => s + (x.montant ?? 0), 0);
  const total = Math.round((tickets * 10 + kmEuros) / 10);
  return { nombre: f.length, km: roulees.reduce((s, j) => s + j.km, 0), indemnites: total - tickets, total };
}

// Toutes les semaines qui contiennent quelque chose, de la plus ancienne à la plus récente.
export const semainesUtiles = ({ frais, journees, notes }) => [...new Set([
  ...frais.map((f) => f.semaine), ...notes.map((n) => n.id), ...journees.filter((j) => j.km).map((j) => semaineDe(j.date))])].sort();

// Notes transmises non remboursées, semaines passées à envoyer, et montant remboursé dans l'année.
export function notesParEtat(donnees, jour) {
  const toutes = semainesUtiles(donnees).map((s) => construireNote(s, donnees));
  const annee = Number(jour.slice(0, 4));
  return {
    attente: toutes.filter((n) => n.note.transmiseLe && !n.note.rembourseeLe),
    aEnvoyer: toutes.filter((n) => !n.note.transmiseLe && n.note.id < semaineDe(jour) && (n.nombre || n.km)),
    rembourse: toutes.filter((n) => n.note.rembourseeLe && new Date(n.note.rembourseeLe).getFullYear() === annee).reduce((s, n) => s + n.total, 0),
  };
}
