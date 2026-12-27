// Garde l'app sur l'iPhone pour qu'elle s'ouvre sans réseau.
// La version et la liste sont mises à jour par : npm run version
const VERSION = '933c545';
const FICHIERS = [
  './',
  'icons/icone-180.png',
  'icons/icone-192.png',
  'icons/icone-512.png',
  'index.html',
  'manifest.webmanifest',
  'polices/barlow-500.woff2',
  'polices/barlow-600.woff2',
  'polices/barlow-700.woff2',
  'polices/barlow-800.woff2',
  'src/excel/calcul.js',
  'src/excel/correspondance.js',
  'src/excel/feuille.js',
  'src/excel/hauteur.js',
  'src/excel/remplir.js',
  'src/metier/argent.js',
  'src/metier/categories.js',
  'src/metier/dates.js',
  'src/metier/frais.js',
  'src/metier/note.js',
  'src/metier/trajets.js',
  'src/services/cartes.js',
  'src/stockage/bdd.js',
  'src/stockage/sauvegarde.js',
  'src/ui/accueil.js',
  'src/ui/app.js',
  'src/ui/dom.js',
  'src/ui/etat.js',
  'src/ui/liste.js',
  'src/ui/mouvement.js',
  'src/ui/notes.js',
  'src/ui/parcours.js',
  'src/ui/photos.js',
  'src/ui/recherche.js',
  'src/ui/reglages.js',
  'src/ui/route.js',
  'src/ui/saisie.js',
  'src/ui/semaine.js',
  'src/ui/trajet.js',
  'src/vendor/fflate.js',
  'styles.css',
];

const CACHE = `frais-${VERSION}`;
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const cle of await caches.keys()) if (cle.startsWith('frais-') && cle !== CACHE) await caches.delete(cle);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data === 'activer') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const trouve = await cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return trouve ?? fetch(e.request);
  })());
});
