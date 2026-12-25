// Sauvegarde complète en un fichier .zip : données lisibles, photos et modèle Excel.
import { zipSync, unzipSync, strToU8, strFromU8 } from '../vendor/fflate.js';
import { TABLES } from './bdd.js';

const FORMAT = 'notes-de-frais';
const VERSION = 1;

export function creerSauvegarde(donnees, date = new Date().toISOString()) {
  const fichiers = {};
  const photos = donnees.photos.map(({ donnees: octets, ...reste }) => {
    const fichier = `photos/${reste.id}.jpg`;
    fichiers[fichier] = [new Uint8Array(octets), { level: 0 }]; // déjà compressées
    return { ...reste, fichier, taille: octets.byteLength };
  });
  // La clé Google n'est jamais copiée hors de l'iPhone.
  const reglages = donnees.reglages.filter((r) => r.cle !== 'cleGoogle').map((r) => {
    if (r.cle !== 'modele') return r;
    fichiers['modele.xlsx'] = [new Uint8Array(r.valeur), { level: 0 }];
    return { cle: 'modele', fichier: 'modele.xlsx', taille: r.valeur.byteLength };
  });
  const contenu = { format: FORMAT, version: VERSION, date, ...donnees, photos, reglages };
  fichiers['donnees.json'] = strToU8(JSON.stringify(contenu, null, 1));
  return zipSync(fichiers);
}

// Vérifie tout avant de renvoyer quoi que ce soit : une sauvegarde abîmée n'écrase rien.
export function lireSauvegarde(octets) {
  let fichiers, contenu;
  try {
    fichiers = unzipSync(octets);
    contenu = JSON.parse(strFromU8(fichiers['donnees.json']));
  } catch { throw new Error('Ce fichier n’est pas une sauvegarde lisible.'); }
  if (contenu.format !== FORMAT) throw new Error('Ce fichier n’est pas une sauvegarde de cette app.');
  if (contenu.version > VERSION) throw new Error('Cette sauvegarde vient d’une version plus récente de l’app.');
  const joindre = ({ fichier, taille }) => {
    const f = fichiers[fichier];
    if (!f || f.length !== taille) throw new Error('Sauvegarde incomplète : une photo ou le modèle est abîmé.');
    return f.slice().buffer;
  };
  const donnees = {};
  for (const [table, cle] of Object.entries(TABLES)) {
    if (!Array.isArray(contenu[table]) || contenu[table].some((x) => x?.[cle] === undefined))
      throw new Error('Sauvegarde incomplète : des données manquent.');
    donnees[table] = contenu[table];
  }
  donnees.photos = donnees.photos.map((p) => { const { fichier, taille, ...r } = p; return { ...r, donnees: joindre(p) }; });
  donnees.reglages = donnees.reglages.map((r) => (r.cle === 'modele' ? { cle: 'modele', valeur: joindre(r) } : r));
  return { date: contenu.date, donnees };
}
