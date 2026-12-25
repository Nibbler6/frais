// Une journée = { date, etapes: [idLieu], km, sansDeplacement }. Un lieu = { id, nom, abrege, adresse, lon, lat }.
// adresse, lon et lat sont absents tant que l'adresse n'a pas été cherchée.
// À l'écran, le domicile s'appelle toujours « Domicile » : son adresse n'apparaît pas.
export const nomLieu = (l, domicileId) => (l && l.id === domicileId ? 'Domicile' : l?.nom ?? 'Lieu supprimé');
const enchainer = (etapes, lieux, nommer) => etapes.map((id) => nommer(lieux.find((l) => l.id === id))).join(' > ');
export const trajetAffiche = (etapes, lieux, domicileId) => enchainer(etapes, lieux, (l) => nomLieu(l, domicileId));
// Une boucle depuis le domicile se résume à ses visites. Sinon, trajet complet : un retour oublié doit se voir.
export const trajetCourt = (etapes, lieux, domicileId) =>
  trajetAffiche(domicileId && etapes.length > 2 && etapes[0] === domicileId && etapes.at(-1) === domicileId ? etapes.slice(1, -1) : etapes, lieux, domicileId);
// Sur la note Excel : le texte choisi pour ce lieu, sinon le même nom qu'à l'écran.
export const texteTrajet = (etapes, lieux, domicileId) =>
  enchainer(etapes, lieux, (l) => (l ? l.abrege || nomLieu(l, domicileId) : '?').toUpperCase());

// Km déjà saisis pour exactement le même trajet, le plus récent d'abord.
export function kmConnus(etapes, journees, saufDate) {
  if (etapes.length < 2) return null;
  const cle = etapes.join('|');
  return journees.filter((j) => j.date !== saufDate && j.km > 0 && j.etapes.join('|') === cle)
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.km ?? null;
}

// Simple lien vers Google Maps : aucune clé, rien n'est envoyé tant qu'on ne touche pas le bouton.
export function lienMaps(etapes, lieux) {
  // L'adresse désigne le lieu exact, même si le nom est une abréviation personnelle.
  const noms = etapes.map((id) => lieux.find((l) => l.id === id)).map((l) => l?.adresse ?? l?.nom).filter(Boolean);
  if (noms.length < 2) return null;
  const p = new URLSearchParams({ api: '1', travelmode: 'driving', origin: noms[0], destination: noms.at(-1) });
  if (noms.length > 2) p.set('waypoints', noms.slice(1, -1).join('|'));
  return `https://www.google.com/maps/dir/?${p}`;
}

export const manqueRetour = (etapes, domicileId) =>
  Boolean(domicileId) && etapes.length > 0 && etapes.at(-1) !== domicileId;
