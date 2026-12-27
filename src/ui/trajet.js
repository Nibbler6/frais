// Trajet d'une journée, une question par écran : jour, départ, étapes, kilomètres, récapitulatif.
// Modifier un trajet ouvre directement le récapitulatif.
import { remplir, h, icone, ouvrirFeuille, demander, annoncer } from './dom.js';
import { enTete, entrer, question, joursProposes, choixJour } from './parcours.js';
import { etat, enregistrer, noteDe, garderLieu, lieuxFavoris } from './etat.js';
import { rechercheLieu } from './recherche.js';
import { calculerKm } from '../services/cartes.js';
import { semaineDe, dateJour, jourSemaine } from '../metier/dates.js';
import { texteTrajet, trajetAffiche, nomLieu, kmConnus, lienMaps, manqueRetour } from '../metier/trajets.js';
import { lignesNecessaires } from '../excel/hauteur.js';

const transmise = (date) => noteDe(semaineDe(date))?.transmiseLe;
const confirmerTransmise = () => demander('Cette semaine est transmise', 'L’Excel déjà envoyé ne changera pas.', [{ nom: 'Modifier quand même', valeur: true, danger: true }]);

// demanderJour : vrai si le jour n'a pas déjà été choisi dans l'écran Semaine.
export async function ouvrirTrajet({ date, demanderJour = false, apres }) {
  if (!demanderJour && transmise(date) && !await confirmerTransmise()) return;
  const existant = demanderJour ? null : etat.journees.find((j) => j.date === date);
  const j = structuredClone(existant ?? { date, etapes: [], km: null, sansDeplacement: false });
  j.sansDeplacement = false;
  const depart = JSON.stringify(j);
  const modification = j.etapes.length > 0;
  let etape = modification ? 'bilan' : demanderJour ? 'jour' : 'depart';
  let correction = false; // une étape rouverte depuis le récapitulatif
  // D'où viennent les km affichés : 'main', 'memoire' (trajet identique déjà saisi), 'calcul', ou null.
  let source = j.km ? 'main' : null;
  let message = '';
  let numero = 0; // un calcul dépassé par une modification est ignoré
  let calcul = null;
  let trajetDesKm = j.etapes.join('|'); // le trajet auquel correspondent les km affichés

  const tete = h('div', { class: 'bandeau' });
  const zone = h('div', { class: 'defile' });
  const pied = h('footer', { class: 'pied' });
  const etapes = () => [demanderJour && 'jour', 'depart', 'arrets', 'km', 'bilan'].filter(Boolean);
  const lieu = (id) => etat.lieux.find((l) => l.id === id);
  // Relu à chaque fois : le domicile peut être choisi depuis cet écran.
  const domicile = () => etat.reglages.domicileId;
  const nom = (l) => nomLieu(l, domicile());

  // Kilomètres
  const saisieKm = h('input', { class: 'km', inputmode: 'numeric', pattern: '[0-9]*', placeholder: '0', value: j.km ?? '', 'aria-label': 'Kilomètres de la journée', enterkeyhint: 'done',
    onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    oninput: () => {
      saisieKm.value = saisieKm.value.replace(/\D/g, '').slice(0, 4);
      j.km = Number(saisieKm.value) || null;
      source = j.km ? 'main' : null; message = ''; numero += 1; calcul = null;
      suivreKm();
    } });
  const aideKm = h('div', { class: 'aide-km', role: 'status' });
  const poserKm = (km, d) => { j.km = km; source = d; message = ''; saisieKm.value = km ?? ''; suivreKm(); };
  const sansAdresse = () => [...new Set(j.etapes)].map(lieu).filter((l) => l && !Number.isFinite(l.lon));
  // Le calcul peut finir alors que le récapitulatif est déjà affiché.
  function suivreKm() { if (etape === 'bilan') dessiner(); else { dessinerAide(); majSuite(); } }

  function dessinerAide() {
    const manquants = sansAdresse();
    const possible = j.etapes.length > 1 && j.etapes.every(lieu);
    remplir(aideKm,
      calcul ? h('p', { class: 'aide' }, 'Calcul des kilomètres…') :
        message ? h('p', { class: 'aide alerte' }, icone('alerte'), message) :
          source === 'calcul' ? h('p', { class: 'aide' }, 'Calculé par l’IGN, route la plus rapide. Touche le nombre pour corriger.') :
            source === 'memoire' && h('p', { class: 'aide' }, 'Kilomètres repris de ton dernier trajet identique. Touche le nombre pour corriger.'),
      possible && !calcul && manquants.map((l) => h('button', { class: 'btn second', onclick: () => chercherAdresse(l) }, `Trouver l’adresse : ${nom(l)}`)),
      possible && !calcul && !manquants.length && source !== 'calcul' && h('button', { class: 'btn second', onclick: calculer }, j.km ? 'Recalculer les km' : 'Calculer les km'));
  }

  function calculer() {
    const n = ++numero;
    message = '';
    calcul = calculerKm(j.etapes.map(lieu)).then(
      (km) => { if (n === numero) { calcul = null; poserKm(km, 'calcul'); } },
      (e) => { if (n === numero) { calcul = null; message = `${e.message} Tu peux saisir les km à la main.`; suivreKm(); } });
    suivreKm();
    return calcul;
  }

  // En arrivant sur les km : on ne recalcule que si le trajet a changé, et jamais par-dessus une saisie à la main.
  function preparerKm() {
    const cle = j.etapes.join('|');
    if (cle === trajetDesKm) return;
    trajetDesKm = cle;
    numero += 1; calcul = null;
    if (source === 'main') { message = 'Le trajet a changé : vérifie les kilomètres.'; return; }
    const connus = kmConnus(j.etapes, etat.journees, j.date);
    poserKm(connus, connus ? 'memoire' : null);
    if (!connus && j.etapes.every(lieu) && !sansAdresse().length) calculer();
  }

  function chercherAdresse(l) {
    const { fermer: clore } = ouvrirFeuille((f) => [
      h('header', { class: 'barre' }, h('button', { onclick: f }, 'Annuler'), h('strong', {}, nom(l)), h('span')),
      h('div', { class: 'defile' }, h('p', { class: 'aide' }, 'Choisis la bonne adresse. Le nom sur ta note ne change pas.'),
        rechercheLieu({ lierA: l, choisi: async (trouve) => {
          await garderLieu({ ...l, ...trouve });
          clore();
          if (source !== 'main' && !sansAdresse().length) calculer();
          dessiner();
        } }))]);
  }

  // Navigation
  const suite = h('button', { class: 'btn', onclick: () => (etape === 'bilan' ? sauver() : avancer()) });
  function majSuite() {
    const sansKm = etape === 'km' && !j.km && !calcul;
    suite.disabled = etape === 'arrets' && j.etapes.length < 2;
    suite.textContent = etape === 'bilan' ? 'Enregistrer le trajet' : sansKm ? 'Compléter plus tard' : correction && etape !== 'arrets' ? 'Valider' : 'Suivant';
    suite.classList.toggle('second', sansKm);
  }
  function montrer(cible, sens) {
    etape = cible;
    if (etape === 'km') preparerKm();
    dessiner();
    entrer(zone, sens);
    zone.querySelector('h2')?.focus();
  }
  async function avancer() {
    if (etape === 'jour' && !await jourAccepte()) return;
    // Un trajet corrigé repasse par ses kilomètres.
    if (correction && etape === 'arrets') { montrer('km', 1); return; }
    if (correction) { correction = false; montrer('bilan', 1); return; }
    const l = etapes();
    montrer(l[l.indexOf(etape) + 1], 1);
  }
  function reculer() {
    // Revenir depuis une correction l'annule. Les km modifiés à la suite d'un nouveau trajet y ramènent d'abord.
    if (correction && etape === 'km' && j.etapes.join('|') !== avant.etapes.join('|')) { montrer('arrets', -1); return; }
    if (correction) {
      if (etape !== 'km') {
        Object.assign(j, { date: avant.date, etapes: avant.etapes, km: avant.km });
        ({ source, message, trajetDesKm } = avant);
        numero += 1; calcul = null; saisieKm.value = j.km ?? '';
      }
      correction = false; montrer('bilan', -1); return;
    }
    const l = etapes();
    montrer(l[l.indexOf(etape) - 1], -1);
  }
  let avant; // l'état à retrouver si une correction est annulée
  async function corriger(cible) {
    if (calcul) await calcul;
    avant = { date: j.date, etapes: j.etapes, km: j.km, source, message, trajetDesKm };
    correction = true;
    montrer(cible, 1);
  }

  async function jourAccepte() {
    if (j.date === existant?.date) return true;
    const autre = etat.journees.find((x) => x.date === j.date);
    if (autre?.etapes.length) {
      if (await demander('Il y a déjà un trajet ce jour-là', `${trajetAffiche(autre.etapes, etat.lieux, domicile())}. Tu peux l’ouvrir pour le compléter.`, [{ nom: 'Ouvrir ce trajet', valeur: true }], 'Choisir un autre jour')) {
        fermer();
        ouvrirTrajet({ date: j.date, apres });
      }
      return false;
    }
    return !transmise(j.date) || Boolean(await confirmerTransmise());
  }

  // Lieux
  function ajouterEtape(id) {
    if (etape === 'depart') { j.etapes = [id, ...j.etapes.slice(1)]; avancer(); return; }
    j.etapes = [...j.etapes, id];
    dessiner(j.etapes.length - 1);
  }
  const recherche = rechercheLieu({ choisi: async (choix) => {
    try { ajouterEtape((await garderLieu(choix)).id); } catch { annoncer('Enregistrement impossible. Réessaie.'); }
  } });
  function choixLieux() {
    const dernier = etape === 'depart' ? null : j.etapes.at(-1);
    const usage = (l) => etat.journees.filter((x) => x.etapes.includes(l.id)).length;
    const favoris = lieuxFavoris().filter((l) => l.id !== dernier);
    const maison = favoris.find((l) => l.id === domicile());
    const retour = etape === 'arrets' && j.etapes.length > 0;
    return [
      // Rentrer termine presque toujours la tournée : on passe aux kilomètres.
      maison && h('button', { class: 'choix', 'aria-pressed': String(etape === 'depart' && j.etapes[0] === maison.id), onclick: () => { ajouterEtape(maison.id); if (retour) avancer(); } }, icone('maison'), h('span', {}, retour ? 'Retour au domicile' : 'Domicile')),
      h('div', { class: 'puces' }, favoris.filter((l) => l !== maison).sort((a, b) => usage(b) - usage(a)).map((l) =>
        h('button', { class: 'puce', onclick: () => ajouterEtape(l.id) }, nom(l)))),
      recherche];
  }

  const QUESTIONS = { jour: 'Quel jour ?', depart: 'D’où pars-tu ?', km: 'Combien de km ?', bilan: modification ? 'Détail du trajet' : 'Tout est bon ?' };
  const ecrans = {
    jour: () => choixJour({ jours: joursProposes(date), valeur: j.date, poser: (d) => { j.date = d; }, choisi: avancer }),
    depart: () => [choixLieux(),
      h('div', { class: 'carte rangs' },
        h('button', { class: 'rang bleu', onclick: aucunDeplacement }, 'Pas de déplacement ce jour-là'),
        existant?.sansDeplacement && h('button', { class: 'rang rouge', onclick: effacer }, 'Effacer « Pas de déplacement »'))],
    arrets: (neuve) => [
      j.etapes.length > 0 && h('ol', { class: 'etapes' }, j.etapes.map((id, i) => h('li', { class: i === neuve ? 'neuf' : '' }, h('span', {}, nom(lieu(id))),
        h('button', { 'aria-label': `Retirer ${nom(lieu(id))}`, onclick: () => { j.etapes = j.etapes.filter((_, k) => k !== i); dessiner(); } }, icone('croix'))))),
      choixLieux()],
    km() {
      const maps = lienMaps(j.etapes, etat.lieux);
      dessinerAide();
      return [
        h('label', { class: 'montant' }, h('small', {}, 'Kilomètres de la journée'), h('span', { class: 'chiffres' }, saisieKm, ' km')),
        aideKm,
        maps && h('a', { class: 'btn second', href: maps, target: '_blank', rel: 'noopener' }, icone('carte'), 'Voir le trajet dans Google Maps'),
        j.etapes.length > 5 && h('p', { class: 'aide' }, 'Google Maps peut ignorer des étapes quand il y en a beaucoup : vérifie le trajet affiché.')];
    },
    bilan() {
      const rang = (titre, valeur, cible) => h('button', { class: 'rang', 'aria-label': `${titre} : ${valeur || 'à compléter'}. Modifier`, onclick: () => corriger(cible) },
        h('span', {}, titre), h('b', { class: valeur ? '' : 'rouge' }, valeur || 'À compléter'), icone('chevron', 'i pale'));
      const alerte = (t) => h('p', { class: 'aide alerte' }, icone('alerte'), t);
      return [
        h('div', { class: 'carte rangs' },
          rang('Jour', dateJour(j.date), 'jour'),
          rang('Trajet', trajetAffiche(j.etapes, etat.lieux, domicile()), 'arrets'),
          rang('Km', calcul ? 'Calcul…' : j.km && `${j.km} km`, 'km')),
        manqueRetour(j.etapes, domicile()) && alerte('Le trajet ne se termine pas à ton domicile.'),
        lignesNecessaires(texteTrajet(j.etapes, etat.lieux, domicile())) > 2 && alerte('Trajet très long pour la note. Donne des noms plus courts à tes lieux. Pour un favori, c’est « Sur la note Excel », dans les réglages.'),
        jourSemaine(j.date) > 4 && h('p', { class: 'aide' }, 'Sur la note, les km du week-end s’ajoutent à la ligne du vendredi.'),
        modification && h('div', { class: 'carte rangs' },
          h('button', { class: 'rang bleu', onclick: aucunDeplacement }, 'Pas de déplacement ce jour-là'),
          h('button', { class: 'rang rouge', onclick: effacer }, 'Effacer le trajet'))];
    },
  };

  function dessiner(neuve) {
    const l = etapes(), n = l.indexOf(etape);
    const parcours = !modification && !correction;
    enTete(tete, { titre: correction ? 'Modifier' : 'Trajet', n, total: parcours && l.length, reculer: (correction || (parcours && n > 0)) && reculer, annuler });
    const haut = zone.scrollTop;
    zone.dataset.etape = etape;
    const titre = etape === 'arrets' ? (j.etapes.length > 1 ? 'Et ensuite ?' : j.etapes.length ? 'Où vas-tu ?' : QUESTIONS.depart) : QUESTIONS[etape];
    const rappel = etape === 'km' ? trajetAffiche(j.etapes, etat.lieux, domicile()) : (etape === 'depart' || etape === 'arrets') && dateJour(j.date);
    remplir(zone, question(titre, rappel), ecrans[etape](neuve));
    zone.scrollTop = haut;
    // Toucher un lieu suffit pour avancer : pas de bouton au départ.
    remplir(pied, etape !== 'depart' && suite);
    pied.hidden = etape === 'depart';
    majSuite();
  }

  async function aucunDeplacement() {
    await ecrire({ date: j.date, etapes: [], km: null, sansDeplacement: true });
    fermer(); apres?.();
  }
  async function effacer() {
    if (!await demander('Effacer ce trajet ?', '', [{ nom: 'Effacer', valeur: true, danger: true }])) return;
    await enregistrer([], [['journees', existant.date]]); fermer(); apres?.();
  }
  // Un trajet déplacé à un autre jour quitte l'ancien.
  const ecrire = (journee) => enregistrer([['journees', journee]], existant && existant.date !== journee.date ? [['journees', existant.date]] : []);
  async function sauver() {
    if (calcul) { annoncer('Calcul des kilomètres…'); await calcul; }
    try { await ecrire(j); } catch { annoncer('Enregistrement impossible. Réessaie.'); return; }
    fermer(); apres?.();
    annoncer(j.km ? 'Trajet enregistré' : 'Trajet enregistré, kilomètres à compléter');
  }
  async function annuler() {
    if (depart !== JSON.stringify(j) && (j.etapes.length || modification) && !await demander(modification ? 'Abandonner les modifications ?' : 'Abandonner ce trajet ?', '', [{ nom: 'Abandonner', valeur: true, danger: true }], 'Continuer')) return;
    fermer();
  }

  const { fermer } = ouvrirFeuille(() => [tete, zone, pied], { surAnnulation: annuler, classe: 'saisie' });
  dessiner();
}
