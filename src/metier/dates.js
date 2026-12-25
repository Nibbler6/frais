// Les dates sont des textes « AAAA-MM-JJ » : pas de fuseau horaire, pas de surprise.
const JOUR = 86400000;
const versUtc = (d) => { const [a, m, j] = d.split('-').map(Number); return Date.UTC(a, m - 1, j); };
const depuisUtc = (t) => new Date(t).toISOString().slice(0, 10);

export const aujourdhui = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const ajouterJours = (d, n) => depuisUtc(versUtc(d) + n * JOUR);
export const jourSemaine = (d) => (new Date(versUtc(d)).getUTCDay() + 6) % 7; // 0 = lundi
export const estDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d ?? '') && !Number.isNaN(versUtc(d)) && depuisUtc(versUtc(d)) === d;

// Semaine ISO, celle des agendas français : « 2026-S46 ».
export function semaineDe(d) {
  const jeudi = ajouterJours(d, 3 - jourSemaine(d));
  const annee = Number(jeudi.slice(0, 4));
  const n = Math.floor((versUtc(jeudi) - Date.UTC(annee, 0, 1)) / JOUR / 7) + 1;
  return `${annee}-S${String(n).padStart(2, '0')}`;
}
export const decouperSemaine = (s) => ({ annee: Number(s.slice(0, 4)), numero: Number(s.slice(6)) });
export function lundiDe(s) {
  const { annee, numero } = decouperSemaine(s);
  const janvier4 = `${annee}-01-04`; // toujours en semaine 1
  return ajouterJours(janvier4, (numero - 1) * 7 - jourSemaine(janvier4));
}
export const semaineDecalee = (s, n) => semaineDe(ajouterJours(lundiDe(s), n * 7));
export const joursDe = (s) => Array.from({ length: 7 }, (_, i) => ajouterJours(lundiDe(s), i));

const intl = (options) => {
  const f = new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'UTC' });
  return (d) => f.format(versUtc(d));
};
export const dateCourte = intl({ day: '2-digit', month: '2-digit', year: 'numeric' });
export const dateJour = intl({ weekday: 'short', day: 'numeric', month: 'short' });
export const nomJour = intl({ weekday: 'long', day: 'numeric' });
export const jourCourt = intl({ weekday: 'short' });
export const jourLong = intl({ weekday: 'long' });
export const nomMois = intl({ month: 'long' });
export const moisAnnee = intl({ month: 'long', year: 'numeric' });
const jourMois = intl({ day: 'numeric', month: 'long' });
export const periode = (s) => {
  const [debut, fin] = [lundiDe(s), ajouterJours(lundiDe(s), 6)];
  return `${debut.slice(5, 7) === fin.slice(5, 7) ? Number(debut.slice(8)) : jourMois(debut)} au ${jourMois(fin)}`;
};
export const libelleSemaine = (s) => `Semaine ${decouperSemaine(s).numero}`;
