// Seul endroit de l'app qui parle à un service externe : Google Maps, avec la clé saisie dans les réglages.
// Google n'autorise à conserver que l'identifiant d'un lieu, pas son nom ni son adresse : on ne garde donc
// que cet identifiant, à côté du nom écrit par l'utilisateur.
const ADRESSES = 'https://places.googleapis.com/v1/places:autocomplete';
const TRAJETS = 'https://routes.googleapis.com/directions/v2:computeRoutes';
export const ETAPES_MAX = 27; // départ, arrivée et 25 étapes : limite de Google

export function messageErreur(statut, corps) {
  const raisons = (corps?.error?.details ?? []).map((d) => d.reason).join(' ');
  const texte = `${raisons} ${corps?.error?.message ?? ''}`;
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(texte)) return 'Google ne reconnaît pas ta clé. Vérifie-la dans les réglages.';
  if (/REFERRER/i.test(texte)) return 'Ta clé Google n’autorise pas cette app. Vérifie l’adresse du site dans les restrictions de la clé.';
  if (/BILLING/i.test(texte)) return 'La facturation n’est pas activée sur ton compte Google.';
  if (/SERVICE_DISABLED|API_KEY_SERVICE_BLOCKED|has not been used/i.test(texte)) return 'Ce service n’est pas activé pour ta clé Google.';
  if (statut === 429) return 'Limite du jour atteinte chez Google.';
  return `Google n’a pas pu répondre (erreur ${statut}).`;
}

async function appeler(url, cle, champs, corps, signal) {
  if (navigator.onLine === false) throw new Error('Pas de réseau.');
  const limite = AbortSignal.timeout(10000);
  let r;
  try {
    r = await fetch(url, {
      method: 'POST',
      // La clé est limitée à l'adresse du site : Google doit donc la recevoir, et rien de plus.
      referrerPolicy: 'origin', credentials: 'omit', cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, limite]) : limite,
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': cle, 'X-Goog-FieldMask': champs },
      body: JSON.stringify(corps),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error('Google ne répond pas. Vérifie ton réseau.');
  }
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error(messageErreur(r.status, json));
  return json ?? {};
}

export async function chercherLieux(cle, texte, signal) {
  const r = await appeler(ADRESSES, cle,
    'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text',
    { input: texte, languageCode: 'fr', regionCode: 'fr' }, signal);
  return (r.suggestions ?? []).map((s) => s.placePrediction).filter((p) => p?.placeId)
    .map((p) => ({ placeId: p.placeId, titre: p.structuredFormat?.mainText?.text ?? '', detail: p.structuredFormat?.secondaryText?.text ?? '' }));
}

// Distance totale en km entiers, comme sur la note.
export async function calculerKm(cle, placeIds, signal) {
  if (placeIds.length > ETAPES_MAX) throw new Error('Trop d’étapes pour le calcul automatique.');
  const point = (placeId) => ({ placeId });
  const r = await appeler(TRAJETS, cle, 'routes.distanceMeters', {
    origin: point(placeIds[0]), destination: point(placeIds.at(-1)), intermediates: placeIds.slice(1, -1).map(point),
    travelMode: 'DRIVE', routingPreference: 'TRAFFIC_UNAWARE',
  }, signal);
  const metres = r.routes?.[0]?.distanceMeters;
  if (!metres) throw new Error('Google ne trouve pas de route pour ce trajet.');
  return Math.max(1, Math.round(metres / 1000));
}

// Essai réel des deux services, avec des lieux publics sans rapport avec l'utilisateur.
export async function essayerCle(cle) {
  const defauts = [];
  let ids = [];
  try {
    ids = (await Promise.all(['Tour Eiffel Paris', 'Basilique de Fourvière Lyon'].map((t) => chercherLieux(cle, t)))).map((l) => l[0]?.placeId);
  } catch (e) { return [`Recherche d’adresses (Places API New) : ${e.message}`]; }
  if (ids.some((x) => !x)) return ['Recherche d’adresses : aucune réponse utilisable.'];
  try { await calculerKm(cle, ids); } catch (e) { defauts.push(`Calcul des km (Routes API) : ${e.message}`); }
  return defauts;
}
