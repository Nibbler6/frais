// Lecture et modification ciblée du XML d'une feuille Excel.
// On remplace uniquement le contenu des cellules demandées : le reste du texte
// n'est jamais réécrit, ce qui garantit que la mise en forme est conservée.

export const echapper = (t) =>
  String(t)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const decoder = (t) =>
  t.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

export function lireTextes(xml) {
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) =>
    [...(m[1] ?? '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => decoder(t[1])).join(''));
}

export function ajouterTexte(xml, texte) {
  const index = lireTextes(xml).length;
  const compter = (nom, x) =>
    x.replace(new RegExp(`(<sst[^>]*\\s${nom}=")(\\d+)(")`), (_, a, n, b) => a + (Number(n) + 1) + b);
  const suite = xml.replace('</sst>', () => `<si><t xml:space="preserve">${echapper(texte)}</t></si></sst>`);
  if (suite === xml) throw new Error('Table des textes du modèle illisible.');
  return { xml: compter('uniqueCount', compter('count', suite)), index };
}

const motif = (ref) => new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`);

export function lireCellule(xml, ref, textes) {
  const m = xml.match(motif(ref));
  if (!m) return null;
  const type = m[1].match(/\st="([^"]*)"/)?.[1] ?? 'n';
  const corps = m[2] ?? '';
  const formule = corps.match(/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/)?.[1];
  const v = corps.match(/<v>([\s\S]*?)<\/v>/)?.[1];
  let valeur = null;
  if (type === 'inlineStr') valeur = decoder(corps.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/)?.[1] ?? '');
  else if (v !== undefined) valeur = type === 's' ? textes[Number(v)] : type === 'n' ? Number(v) : decoder(v);
  return { valeur, formule: formule === undefined ? null : decoder(formule) };
}

function remplacer(xml, ref, type, faireCorps) {
  let trouve = false;
  const suite = xml.replace(motif(ref), (_, attributs, corps = '') => {
    trouve = true;
    const sansType = attributs.replace(/\st="[^"]*"/, '');
    return `<c r="${ref}"${sansType}${type ? ` t="${type}"` : ''}>${faireCorps(corps)}</c>`;
  });
  if (!trouve) throw new Error(`Case ${ref} absente du modèle.`);
  return suite;
}

const refuserFormule = (ref, corps) => {
  if (/<f[\s>/]/.test(corps)) throw new Error(`La case ${ref} contient une formule : écriture refusée.`);
};

export const ecrireNombre = (xml, ref, nombre) =>
  remplacer(xml, ref, '', (corps) => (refuserFormule(ref, corps), `<v>${nombre}</v>`));

export const ecrireTexte = (xml, ref, index) =>
  remplacer(xml, ref, 's', (corps) => (refuserFormule(ref, corps), `<v>${index}</v>`));

// Met à jour le résultat affiché d'une formule, sans toucher à la formule.
export const ecrireResultat = (xml, ref, nombre) =>
  remplacer(xml, ref, '', (corps) => corps.replace(/<v>[\s\S]*?<\/v>/, '') + `<v>${nombre}</v>`);

// Agrandit une ligne. Seules ses propriétés de hauteur changent, et jamais à la baisse.
export function agrandirLigne(xml, numero, hauteur) {
  const suite = xml.replace(new RegExp(`<row r="${numero}"([^>]*)>`), (tout, attributs) => {
    const actuelle = Number(attributs.match(/\sht="([^"]*)"/)?.[1] ?? 0);
    if (actuelle >= hauteur) return tout;
    return `<row r="${numero}"${attributs.replace(/\s(?:ht|customHeight)="[^"]*"/g, '')} ht="${hauteur}" customHeight="1">`;
  });
  return suite;
}
