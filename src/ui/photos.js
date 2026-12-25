import { enregistrer } from './etat.js';
import * as bdd from '../stockage/bdd.js';
import { h, idNeuf } from './dom.js';

const COTE_MAX = 1600;

// Réduit la photo (environ 200 à 400 Ko) et la remet dans le bon sens.
async function compresser(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const r = Math.min(1, COTE_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = h('canvas', { width: Math.round(img.naturalWidth * r), height: Math.round(img.naturalHeight * r) });
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.75));
    c.width = c.height = 0; // libère la mémoire sur iPhone
    if (!blob) throw new Error('vide');
    return await blob.arrayBuffer();
  } catch { throw new Error('Cette image ne peut pas être lue. Essaie avec une autre photo.'); } finally { URL.revokeObjectURL(url); }
}

export async function ajouterPhoto(fichier) {
  const photo = { id: idNeuf(), type: 'image/jpeg', creeLe: Date.now(), donnees: await compresser(fichier) };
  await enregistrer([['photos', photo]]);
  return photo.id;
}

export function vignette(id, onclick) {
  const img = h('img', { alt: 'Photo du ticket' });
  bdd.lire('photos', id).then((p) => {
    if (!p) return;
    const url = URL.createObjectURL(new Blob([p.donnees], { type: p.type }));
    img.onload = () => { if (!onclick) return; URL.revokeObjectURL(url); };
    img.src = url;
  });
  return onclick ? h('button', { class: 'vignette', 'aria-label': 'Voir la photo', onclick }, img) : img;
}

// Supprime les photos qui ne sont plus rattachées à un frais.
export async function nettoyerPhotos(frais, enCours = []) {
  const utiles = new Set([...frais.flatMap((f) => f.photos), ...enCours]);
  const orphelines = (await bdd.toutLire('photos')).filter((p) => !utiles.has(p.id));
  if (orphelines.length) await bdd.ecrire([], orphelines.map((p) => ['photos', p.id]));
}
