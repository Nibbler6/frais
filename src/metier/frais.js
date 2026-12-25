import { CHAMPS } from './categories.js';
import { estDate, semaineDe, semaineDecalee } from './dates.js';

export const JUSTIFICATIFS = {
  original: { nom: 'J’ai l’original', ok: true },
  a_recuperer: { nom: 'À récupérer', ok: false },
  pdf_a_imprimer: { nom: 'PDF à imprimer', ok: false },
  pdf_imprime: { nom: 'PDF imprimé', ok: true },
  duplicata_demande: { nom: 'Duplicata demandé', ok: false },
  duplicata_recu: { nom: 'Duplicata reçu', ok: true },
  attestation_a_signer: { nom: 'Attestation à signer', ok: false },
  attestation_signee: { nom: 'Attestation signée', ok: true },
};
export const justificatifOk = (f) => JUSTIFICATIFS[f.justificatif]?.ok === true;

export const STATUTS = { brouillon: 'Brouillon', pret: 'Prêt', transmis: 'Transmis', rembourse: 'Remboursé' };

// Ce qui manque pour qu'un frais soit complet (liste de noms de champs, en clair).
export function manques(f, categories) {
  const c = categories.find((x) => x.id === f.categorieId);
  const liste = [];
  if (!c) liste.push('Catégorie');
  if (!estDate(f.date)) liste.push('Date');
  if (!(Number.isSafeInteger(f.montant) && f.montant > 0)) liste.push('Montant');
  for (const [champ, nom] of Object.entries(CHAMPS))
    if (c?.champs[champ] === 'obligatoire' && !String(f[champ] ?? '').trim()) liste.push(nom);
  return liste;
}

export function statut(f, note, categories) {
  if (note?.rembourseeLe) return 'rembourse';
  if (note?.transmiseLe) return 'transmis';
  return manques(f, categories).length ? 'brouillon' : 'pret';
}

export const doublons = (f, tous) =>
  tous.filter((x) => x.id !== f.id && x.date === f.date && x.montant > 0 && x.montant === f.montant);

const verrouillee = (s, notes) => Boolean(notes.find((n) => n.id === s)?.transmiseLe);
export function semaineOuverteApres(s, notes) {
  let suivante = semaineDecalee(s, 1);
  while (verrouillee(suivante, notes)) suivante = semaineDecalee(suivante, 1);
  return suivante;
}
// Note par défaut d'un frais : la semaine de sa date. Si elle est déjà transmise,
// c'est un ticket oublié : il part sur la première note ouverte à partir d'aujourd'hui.
export function semainePourFrais(date, notes, jour) {
  const s = semaineDe(date);
  if (!verrouillee(s, notes)) return s;
  const courante = semaineDe(jour);
  if (courante > s && !verrouillee(courante, notes)) return courante;
  return semaineOuverteApres(courante > s ? courante : s, notes);
}

// Valeurs déjà saisies pour un champ, les plus fréquentes d'abord.
export function suggestions(champ, tous, categorieId) {
  const poids = new Map();
  for (const f of tous) {
    const v = String(f[champ] ?? '').trim();
    if (v) poids.set(v, (poids.get(v) ?? 0) + (f.categorieId === categorieId ? 3 : 1));
  }
  return [...poids].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([v]) => v);
}
