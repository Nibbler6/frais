// Les montants sont des centimes entiers. Jamais de nombre à virgule dans les calculs.
export const formaterMontant = (centimes) => {
  const signe = centimes < 0 ? '-' : '';
  const c = String(Math.abs(centimes)).padStart(3, '0');
  return `${signe}${c.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '\u202f')},${c.slice(-2)}\u00a0€`;
};

// « 12,5 » → 1250. Renvoie null si ce n'est pas un montant.
export function lireMontant(texte) {
  const m = String(texte ?? '').replace(/[\s€]/g, '').match(/^(\d{1,7})(?:[.,](\d{0,2}))?$/);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null;
}

// Total exact d'une note, arrondi une seule fois à la fin, comme dans l'Excel.
export const totalNote = (centimes, km, tauxMilliemes) =>
  Math.round((centimes.reduce((s, c) => s + c, 0) * 10 + km * (tauxMilliemes ?? 0)) / 10);

// Touches du pavé numérique : renvoie le nouveau texte.
export function taper(texte, touche) {
  if (touche === 'effacer') return texte.slice(0, -1);
  if (touche === ',') return texte.includes(',') ? texte : `${texte || '0'},`;
  if (/,\d\d$/.test(texte) || (!texte.includes(',') && texte.length >= 5)) return texte;
  return texte === '0' ? touche : texte + touche;
}
