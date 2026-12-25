import { remplir, h, annoncer } from './dom.js';
import { etat, charger } from './etat.js';
import { vueAccueil } from './accueil.js';
import { vueSemaine } from './semaine.js';
import { vueFrais } from './liste.js';
import { vueNotes, vueNote } from './notes.js';
import { vueReglages } from './reglages.js';
import { ouvrirSaisie, lireSaisieEnCours } from './saisie.js';
import { nettoyerPhotos } from './photos.js';
import { aujourdhui, joursDe } from '../metier/dates.js';

const VUES = { accueil: vueAccueil, semaine: vueSemaine, frais: vueFrais, notes: vueNotes, note: vueNote, reglages: vueReglages };
const ecran = document.getElementById('ecran');
let vue = 'accueil', options, version = 'en ligne';

function afficher(garderPosition) {
  const haut = ecran.scrollTop;
  remplir(ecran, ...VUES[vue]({ rafraichir: () => afficher(true), aller, options, version }).flat(Infinity).filter(Boolean));
  options = vue === 'note' ? options : undefined;
  ecran.scrollTop = garderPosition ? haut : 0;
  document.querySelectorAll('nav button').forEach((b) => b.toggleAttribute('aria-current', b.dataset.vue === (vue === 'note' ? 'notes' : vue)));
  document.getElementById('ajouter').hidden = vue === 'note' || vue === 'reglages';
}
function aller(v, o) { vue = v; options = o; afficher(false); }

document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => aller(b.dataset.vue)));
document.getElementById('ajouter').addEventListener('click', () => {
  const jours = joursDe(etat.semaine);
  // Sur une semaine passée, on part du lundi affiché plutôt que d'aujourd'hui.
  ouvrirSaisie({ date: vue !== 'semaine' || jours.includes(aujourdhui()) || jours[0] > aujourdhui() ? aujourdhui() : jours[0], apres: () => afficher(true) });
});

let jourAffiche = aujourdhui();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && jourAffiche !== aujourdhui() && !document.querySelector('dialog[open]')) { jourAffiche = aujourdhui(); afficher(true); }
});
window.addEventListener('unhandledrejection', () => annoncer('Une action a échoué. Réessaie, puis relance l’app si besoin.'));

async function horsLigne() {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.register('./sw.js');
  const proposer = (sw) => annoncer('Nouvelle version disponible', { nom: 'Mettre à jour', faire: () => sw.postMessage('activer') });
  const suivre = (sw) => sw?.addEventListener('statechange', () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) proposer(sw); });
  if (reg.waiting && navigator.serviceWorker.controller) proposer(reg.waiting);
  suivre(reg.installing);
  reg.addEventListener('updatefound', () => suivre(reg.installing));
  const avait = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (avait) location.reload(); });
  const nom = (await caches.keys()).find((k) => k.startsWith('frais-'));
  if (nom) version = nom.slice(6);
}

try {
  await charger();
  afficher(false);
  navigator.storage?.persist?.();
  const enCours = lireSaisieEnCours();
  if (enCours?.f) ouvrirSaisie({ frais: etat.frais.find((f) => f.id === enCours.f.id), reprise: enCours, apres: () => afficher(true) });
  nettoyerPhotos(etat.frais, enCours?.f?.photos).catch(() => {});
  horsLigne().catch(() => {});
} catch (e) {
  remplir(ecran, h('p', { class: 'vide' }, 'L’app n’arrive pas à ouvrir ses données. Ferme-la complètement, puis rouvre-la. Tes données ne sont pas effacées.'), h('button', { class: 'btn', onclick: () => location.reload() }, 'Réessayer'));
}
