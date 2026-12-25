// Seul endroit de l'app qui parle à internet. Deux services publics français, gratuits, sans clé ni compte :
// - IGN (Géoplateforme) : adresses et distances par la route, France uniquement ;
// - Annuaire des Entreprises (données Insee) : adresse d'une société à partir de son nom.
// Ne sont envoyés que le texte cherché et les coordonnées des étapes.
const ADRESSES = 'https://data.geopf.fr/geocodage/completion/';
const SOCIETES = 'https://recherche-entreprises.api.gouv.fr/search';
const TRAJETS = 'https://data.geopf.fr/navigation/itineraire';

async function appeler(url, parametres, signal) {
  if (navigator.onLine === false) throw new Error('Pas de réseau.');
  const limite = AbortSignal.timeout(12000);
  let r;
  try {
    r = await fetch(`${url}?${new URLSearchParams(parametres)}`, { credentials: 'omit', cache: 'no-store', signal: signal ? AbortSignal.any([signal, limite]) : limite });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error('Le service de cartes ne répond pas.');
  }
  if (r.status === 429) throw new Error('Trop de demandes à la suite. Attends quelques secondes.');
  if (!r.ok) throw new Error(`Le service de cartes a un problème (erreur ${r.status}).`);
  return r.json().catch(() => { throw new Error('Réponse illisible du service de cartes.'); });
}

const nombre = (x) => (x === null || x === undefined || x === '' ? NaN : Number(x));
const complet = (l) => l.adresse && Number.isFinite(l.lon) && Number.isFinite(l.lat);

export const lireAdresses = (r) => (r?.results ?? [])
  .map((x) => ({ titre: x.fulltext, detail: '', adresse: x.fulltext, lon: nombre(x.x), lat: nombre(x.y) })).filter(complet);

// Une société peut avoir plusieurs établissements : on montre ceux qui correspondent, ouverts seulement.
export function lireSocietes(r) {
  const vus = new Set();
  return (r?.results ?? []).filter((s) => s.etat_administratif !== 'F').flatMap((s) =>
    [...(s.matching_etablissements ?? []), s.siege].filter((e) => e && e.etat_administratif === 'A').map((e) => ({
      titre: e.liste_enseignes?.[0] ?? s.nom_complet, detail: e.adresse, adresse: e.adresse, lon: nombre(e.longitude), lat: nombre(e.latitude),
    }))).filter((l) => complet(l) && !vus.has(l.titre + l.adresse) && vus.add(l.titre + l.adresse));
}

export async function chercherLieux(texte, signal) {
  const [adresses, societes] = await Promise.allSettled([
    appeler(ADRESSES, { text: texte, type: 'StreetAddress,PositionOfInterest', maximumResponses: 5 }, signal).then(lireAdresses),
    appeler(SOCIETES, { q: texte, per_page: 5, minimal: true, include: 'siege,matching_etablissements' }, signal).then(lireSocietes),
  ]);
  if (adresses.status === 'rejected' && societes.status === 'rejected') throw adresses.reason;
  const a = adresses.value ?? [], s = societes.value ?? [];
  // « 12 rue… » est une adresse, le reste est plutôt un nom de client.
  return /^\d/.test(texte) ? [...a, ...s.slice(0, 2)] : [...s.slice(0, 5), ...a.slice(0, 3)];
}

// Distance totale par la route la plus rapide, en km entiers comme sur la note.
export async function calculerKm(lieux, signal) {
  // Deux étapes de suite au même endroit ne font pas un trajet.
  const points = lieux.map((l) => `${l.lon},${l.lat}`).filter((p, i, t) => p !== t[i - 1]);
  if (points.length < 2) throw new Error('Départ et arrivée sont au même endroit.');
  const milieu = points.slice(1, -1);
  const r = await appeler(TRAJETS, {
    resource: 'bdtopo-osrm', profile: 'car', optimization: 'fastest', distanceUnit: 'kilometer',
    getSteps: false, getBbox: false, geometryFormat: 'polyline',
    start: points[0], end: points.at(-1), ...(milieu.length && { intermediates: milieu.join('|') }),
  }, signal);
  if (!(r?.distance > 0)) throw new Error('Aucune route trouvée pour ce trajet.');
  return Math.max(1, Math.round(r.distance));
}
