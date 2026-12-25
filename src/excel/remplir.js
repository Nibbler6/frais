// Remplit une copie du modèle Excel de l'entreprise.
import { unzipSync, zipSync, strFromU8, strToU8 } from '../vendor/fflate.js';
import { correspondance as parDefaut } from './correspondance.js';
import { lireTextes, ajouterTexte, lireCellule, ecrireNombre, ecrireTexte, ecrireResultat, agrandirLigne } from './feuille.js';
import { hauteurPour, espaceLibre } from './hauteur.js';
import { calculer, enNombre } from './calcul.js';

const FEUILLE = 'xl/worksheets/sheet1.xml';
const TEXTES = 'xl/sharedStrings.xml';
const CLASSEUR = 'xl/workbook.xml';

const normaliser = (t) => String(t ?? '').replace(/\s+/g, ' ').replace(/\s*:\s*$/, '').trim().toLowerCase();
const sansEspaces = (t) => String(t ?? '').replace(/\s/g, '');

function ouvrir(octets) {
  let fichiers;
  try { fichiers = unzipSync(octets); } catch { throw new Error('Ce fichier n’est pas un classeur .xlsx.'); }
  for (const nom of [FEUILLE, TEXTES, CLASSEUR])
    if (!fichiers[nom]) throw new Error('Ce fichier n’est pas le modèle attendu.');
  return fichiers;
}

// Renvoie la liste des écarts avec le modèle attendu (vide si tout va bien).
export function verifierModele(octets, plan = parDefaut) {
  const fichiers = ouvrir(octets);
  const xml = strFromU8(fichiers[FEUILLE]);
  const textes = lireTextes(strFromU8(fichiers[TEXTES]));
  const ecarts = [];
  const lire = (ref) => lireCellule(xml, ref, textes);

  if ([...strFromU8(fichiers[CLASSEUR]).matchAll(/<sheet\s/g)].length !== 1)
    ecarts.push('Le modèle devrait avoir un seul onglet.');
  for (const [ref, attendu] of Object.entries(plan.libelles))
    if (normaliser(lire(ref)?.valeur) !== normaliser(attendu)) ecarts.push(`${ref} : libellé « ${attendu} » introuvable.`);
  for (const [ref, attendu] of Object.entries(plan.formules))
    if (sansEspaces(lire(ref)?.formule) !== sansEspaces(attendu)) ecarts.push(`${ref} : la formule a changé.`);
  const autres = [...xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/c>)/g)]
    .filter((m) => /<f[\s>/]/.test(m[2] ?? '') && !(m[1] in plan.formules));
  for (const m of autres) ecarts.push(`${m[1]} : formule inattendue.`);
  for (const ref of [...plan.trajets, plan.natureAutres, ...Object.values(plan.montants).flat()]) {
    const c = lire(ref);
    if (!c) ecarts.push(`${ref} : case absente.`);
    else if (c.valeur !== null && c.valeur !== '') ecarts.push(`${ref} : la case devrait être vide dans le modèle.`);
  }
  return ecarts;
}

const entierPositif = (n) => Number.isSafeInteger(n) && n >= 0;

/**
 * note = {
 *   annee, semaine,
 *   jours: 5 × { trajet, km },             // lundi à vendredi, km entiers
 *   montants: { lavage: [2500], ... },     // en centimes, un élément par ticket
 *   natureAutres,                          // facultatif
 *   tauxMilliemes, immatriculation,        // facultatifs : sinon, valeurs du modèle
 * }
 * Renvoie { octets, totalCentimes }.
 */
export function remplirModele(modele, note, plan = parDefaut) {
  const ecarts = verifierModele(modele, plan);
  if (ecarts.length) throw new Error('Le modèle Excel a changé, remplissage refusé.\n' + ecarts.join('\n'));
  if (!entierPositif(note.annee) || !entierPositif(note.semaine) || note.semaine < 1 || note.semaine > 53)
    throw new Error('Année ou semaine invalide.');
  if (note.jours?.length !== plan.trajets.length) throw new Error('Il faut les cinq jours, du lundi au vendredi.');

  const fichiers = ouvrir(modele);
  let xml = strFromU8(fichiers[FEUILLE]);
  let textes = strFromU8(fichiers[TEXTES]);

  const nombre = (ref, n) => { xml = ecrireNombre(xml, ref, n); };
  const texte = (ref, t) => {
    if (!t) return;
    const ajout = ajouterTexte(textes, t);
    textes = ajout.xml;
    xml = ecrireTexte(xml, ref, ajout.index);
  };

  nombre(plan.annee, note.annee);
  nombre(plan.semaine, note.semaine);
  note.jours.forEach(({ trajet, km }, i) => {
    if (!entierPositif(km)) throw new Error(`Kilomètres invalides en ${plan.km[i]}.`);
    texte(plan.trajets[i], trajet);
    const hauteur = hauteurPour(trajet);
    if (hauteur) xml = agrandirLigne(xml, plan.trajets[i].slice(1), hauteur);
    nombre(plan.km[i], km);
  });
  if (espaceLibre(xml) < 0)
    throw new Error('Trajets trop longs : la note ne tiendrait plus sur une page. Raccourcis un ou plusieurs trajets.');
  if (note.tauxMilliemes !== undefined) {
    if (!entierPositif(note.tauxMilliemes)) throw new Error('Taux kilométrique invalide.');
    nombre(plan.taux, note.tauxMilliemes / 1000);
  }
  texte(plan.immatriculation, note.immatriculation);
  texte(plan.natureAutres, note.natureAutres);

  for (const [categorie, centimes] of Object.entries(note.montants ?? {})) {
    const cases = plan.montants[categorie];
    if (!cases) throw new Error(`Catégorie inconnue : ${categorie}.`);
    if (centimes.length > cases.length)
      throw new Error(`${categorie} : ${centimes.length} tickets pour ${cases.length} case(s) dans le modèle.`);
    centimes.forEach((c, i) => {
      if (!entierPositif(c) || c === 0) throw new Error(`Montant invalide en ${cases[i]}.`);
      nombre(cases[i], c / 100);
    });
  }

  const table = lireTextes(textes);
  const resultats = calculer(plan.formules, (ref) => lireCellule(xml, ref, table)?.valeur);
  for (const [ref, r] of Object.entries(resultats)) xml = ecrireResultat(xml, ref, enNombre(r));

  // Demande à Excel de tout recalculer à l'ouverture.
  const classeur = strFromU8(fichiers[CLASSEUR]);
  const recalcul = classeur.replace(/<calcPr(?![^>]*fullCalcOnLoad)([^>]*?)\/>/, '<calcPr$1 fullCalcOnLoad="1"/>');
  if (!/<calcPr[^>]*fullCalcOnLoad="1"/.test(recalcul)) throw new Error('Réglage de calcul du modèle introuvable.');

  fichiers[FEUILLE] = strToU8(xml);
  fichiers[TEXTES] = strToU8(textes);
  fichiers[CLASSEUR] = strToU8(recalcul);
  return {
    octets: zipSync(fichiers, { level: 6 }),
    totalCentimes: Math.round(resultats[plan.total] / 1000),
  };
}

// Informations déjà présentes dans le modèle, reprises dans les réglages à l'import.
export function lireInfosModele(octets, plan = parDefaut) {
  const fichiers = ouvrir(octets);
  const xml = strFromU8(fichiers[FEUILLE]);
  const textes = lireTextes(strFromU8(fichiers[TEXTES]));
  const taux = lireCellule(xml, plan.taux, textes)?.valeur;
  const immatriculation = lireCellule(xml, plan.immatriculation, textes)?.valeur;
  return {
    taux: typeof taux === 'number' && taux > 0 ? Math.round(taux * 1000) : null,
    immatriculation: typeof immatriculation === 'string' ? immatriculation : '',
  };
}
