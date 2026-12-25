// Une journée = { date, etapes: [idLieu], km, sansDeplacement }. Un lieu = { id, nom, abrege }.
const nomNote = (l) => (l?.abrege || l?.nom || '?').toUpperCase();
export const texteTrajet = (etapes, lieux) =>
  etapes.map((id) => nomNote(lieux.find((l) => l.id === id))).join(' > ');

// Km déjà saisis pour exactement le même trajet, le plus récent d'abord.
export function kmConnus(etapes, journees, saufDate) {
  if (etapes.length < 2) return null;
  const cle = etapes.join('|');
  return journees.filter((j) => j.date !== saufDate && j.km > 0 && j.etapes.join('|') === cle)
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.km ?? null;
}

// Simple lien vers Google Maps : aucune clé, rien n'est envoyé tant qu'on ne touche pas le bouton.
export function lienMaps(etapes, lieux) {
  const noms = etapes.map((id) => lieux.find((l) => l.id === id)?.nom).filter(Boolean);
  if (noms.length < 2) return null;
  const p = new URLSearchParams({ api: '1', travelmode: 'driving', origin: noms[0], destination: noms.at(-1) });
  if (noms.length > 2) p.set('waypoints', noms.slice(1, -1).join('|'));
  return `https://www.google.com/maps/dir/?${p}`;
}

export const manqueRetour = (etapes, domicileId) =>
  Boolean(domicileId) && etapes.length > 0 && etapes.at(-1) !== domicileId;
