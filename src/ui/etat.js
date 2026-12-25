// Données en mémoire et enregistrement. Les photos restent en base et sont lues à la demande.
import * as bdd from '../stockage/bdd.js';
import { categoriesDeDepart } from '../metier/categories.js';
import { semaineDe, aujourdhui } from '../metier/dates.js';
import { manques, justificatifOk } from '../metier/frais.js';

export const etat = { frais: [], journees: [], notes: [], categories: [], lieux: [], reglages: {}, modele: null, semaine: semaineDe(aujourdhui()) };
const DEDIES = ['categories', 'lieux', 'modele'];

export async function charger() {
  const [frais, journees, notes, reglages] = await Promise.all(['frais', 'journees', 'notes', 'reglages'].map(bdd.toutLire));
  const r = Object.fromEntries(reglages.map((x) => [x.cle, x.valeur]));
  Object.assign(etat, {
    frais, journees, notes, categories: r.categories ?? categoriesDeDepart(), lieux: r.lieux ?? [],
    modele: r.modele ? new Uint8Array(r.modele) : null,
    reglages: Object.fromEntries(Object.entries(r).filter(([k]) => !DEDIES.includes(k))),
  });
}

const ranger = (table, objet) => {
  const cle = bdd.TABLES[table];
  if (table === 'reglages') {
    if (objet.cle === 'modele') etat.modele = new Uint8Array(objet.valeur);
    else if (DEDIES.includes(objet.cle)) etat[objet.cle] = objet.valeur;
    else etat.reglages[objet.cle] = objet.valeur;
  } else if (etat[table]) etat[table] = [...etat[table].filter((x) => x[cle] !== objet[cle]), objet];
};

// Écrit d'abord en base, puis met à jour l'écran : ce qui s'affiche est réellement enregistré.
export async function enregistrer(ajouts, suppressions = [], { compte = true } = {}) {
  const tout = compte ? [...ajouts, ['reglages', { cle: 'modifieLe', valeur: Date.now() }]] : ajouts;
  await bdd.ecrire(tout, suppressions);
  tout.forEach(([t, o]) => ranger(t, o));
  suppressions.forEach(([t, cle]) => { if (etat[t]) etat[t] = etat[t].filter((x) => x[bdd.TABLES[t]] !== cle); });
}
export const regler = (cle, valeur, options) => enregistrer([['reglages', { cle, valeur }]], [], options);

// Ajoute un lieu, ou met à jour celui qui a le même identifiant, la même adresse ou le même nom.
export async function garderLieu({ id, nom, abrege = '', placeId }) {
  const ancien = etat.lieux.find((l) => l.id === id) ?? (placeId ? etat.lieux.find((l) => l.placeId === placeId) : undefined) ??
    etat.lieux.find((l) => l.nom.toLowerCase() === nom.toLowerCase() && (!placeId || !l.placeId));
  const l = ancien ? { ...ancien } : { id: crypto.randomUUID(), nom, abrege };
  if (placeId) l.placeId = placeId;
  await regler('lieux', ancien ? etat.lieux.map((x) => (x.id === l.id ? l : x)) : [...etat.lieux, l]);
  return l;
}

export const noteDe = (semaine) => etat.notes.find((n) => n.id === semaine);
export const categorieDe = (f) => etat.categories.find((c) => c.id === f.categorieId);
export const aCompleter = (f) => !noteDe(f.semaine)?.transmiseLe && (manques(f, etat.categories).length > 0 || !justificatifOk(f));

export function sauvegardeAFaire() {
  const { modifieLe, sauvegardeLe } = etat.reglages;
  if (!etat.frais.length && !etat.journees.length) return false;
  const depuis = sauvegardeLe ?? Math.min(...etat.frais.map((f) => f.creeLe), Date.now());
  return (modifieLe ?? 0) > (sauvegardeLe ?? 0) && Date.now() - depuis > 7 * 86400000;
}
export const installee = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
