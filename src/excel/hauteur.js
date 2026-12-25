// Un trajet trop long passe à la ligne. Les cases étant fusionnées, Excel n'agrandit pas
// la ligne tout seul : on calcule le nombre de lignes de texte nécessaires.

// Largeurs des caractères ASCII 32 à 126 en Calibri gras, en millièmes de la taille de police.
const LARGEURS = [226, 326, 438, 498, 507, 729, 705, 233, 312, 312, 498, 498, 258, 306, 267, 430, 507, 507, 507, 507, 507, 507, 507, 507, 507, 507, 276, 276, 498, 498, 498, 463, 898, 606, 561, 529, 630, 488, 459, 637, 631, 267, 331, 547, 423, 874, 659, 676, 532, 686, 563, 473, 495, 653, 591, 906, 551, 520, 478, 325, 430, 325, 498, 498, 300, 494, 537, 418, 537, 503, 316, 474, 537, 246, 255, 480, 246, 813, 537, 538, 537, 537, 355, 399, 347, 537, 473, 745, 459, 474, 397, 344, 475, 344, 498];
const TAILLE = 9;
const LARGEUR_CASE = 246; // en points, cases B à E fusionnées
const PAR_LIGNE = 12;
const MARGE = 3.75;

const mesurer = (texte) =>
  [...texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '')]
    .reduce((s, c) => s + (LARGEURS[c.codePointAt(0) - 32] ?? 900), 0) * TAILLE / 1000;

export function lignesNecessaires(texte) {
  let lignes = 1, courante = '';
  for (const mot of String(texte ?? '').trim().split(/\s+/)) {
    const essai = courante ? `${courante} ${mot}` : mot;
    if (courante && mesurer(essai) > LARGEUR_CASE) { lignes++; courante = mot; } else courante = essai;
    // Un mot plus large que la case est coupé par Excel sur plusieurs lignes.
    if (courante === mot) lignes += Math.max(0, Math.ceil(mesurer(mot) / LARGEUR_CASE) - 1);
  }
  return lignes;
}

// Hauteur à appliquer, ou null si la hauteur du modèle suffit.
export const hauteurPour = (texte) => {
  const n = lignesNecessaires(texte);
  return n === 1 ? null : n * PAR_LIGNE + MARGE;
};

// Espace libre en bas de la page A4 du modèle, en points, avec une petite marge de sécurité.
export function espaceLibre(xml) {
  const defaut = Number(xml.match(/defaultRowHeight="([^"]*)"/)?.[1] ?? 14.25);
  const occupe = [...xml.matchAll(/<row ([^>]*)>/g)]
    .reduce((s, m) => s + Number(m[1].match(/(?:^|\s)ht="([^"]*)"/)?.[1] ?? defaut), 0);
  const marges = xml.match(/<pageMargins([^>]*)>/)?.[1] ?? '';
  const marge = (cote) => Number(marges.match(new RegExp(`${cote}="([^"]*)"`))?.[1] ?? 0.75) * 72;
  return 841.89 - marge('top') - marge('bottom') - occupe - 2;
}
