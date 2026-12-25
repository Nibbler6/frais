// Trajet d'une journée : lieux enchaînés, kilomètres, lien Google Maps.
import { remplir, h, icone, ouvrirFeuille, demander, annoncer } from './dom.js';
import { etat, enregistrer, noteDe, garderLieu } from './etat.js';
import { rechercheLieu } from './recherche.js';
import { calculerKm } from '../services/google.js';
import { nomJour, semaineDe, dateJour, estDate, jourSemaine } from '../metier/dates.js';
import { texteTrajet, kmConnus, lienMaps, manqueRetour } from '../metier/trajets.js';
import { lignesNecessaires } from '../excel/hauteur.js';

export async function ouvrirTrajet({ date, apres }) {
  if (noteDe(semaineDe(date))?.transmiseLe &&
    !await demander('Cette semaine est transmise', 'L’Excel déjà envoyé ne changera pas.', [{ nom: 'Modifier quand même', valeur: true, danger: true }])) return;
  const existant = etat.journees.find((j) => j.date === date);
  const j = structuredClone(existant ?? { date, etapes: [], km: null, sansDeplacement: false });
  j.sansDeplacement = false;
  const depart = JSON.stringify(j);
  // D'où viennent les km affichés : 'main', 'memoire' (trajet identique déjà saisi), 'google', ou null.
  let source = j.km ? 'main' : null;
  let message = '';
  let numero = 0; // un calcul dépassé par une modification est ignoré
  let calcul = null;
  const zone = h('div', { class: 'defile' });
  const lieu = (id) => etat.lieux.find((l) => l.id === id);
  const domicile = etat.reglages.domicileId;
  const cle = etat.reglages.cleGoogle;

  const saisieKm = h('input', { class: 'km', inputmode: 'numeric', pattern: '[0-9]*', placeholder: '0', value: j.km ?? '', enterkeyhint: 'done', oninput: () => {
    saisieKm.value = saisieKm.value.replace(/\D/g, '').slice(0, 4);
    j.km = Number(saisieKm.value) || null;
    source = j.km ? 'main' : null; message = ''; numero += 1; calcul = null;
    dessinerAide();
  } });
  const poserKm = (km, d, m = '') => { j.km = km; source = d; message = m; saisieKm.value = km ?? ''; dessinerAide(); };
  const aideKm = h('div', { class: 'aide-km', role: 'status' });
  const sansAdresse = () => [...new Set(j.etapes)].map(lieu).filter((l) => l && !l.placeId);

  function dessinerAide() {
    const manquants = sansAdresse();
    const possible = Boolean(cle) && j.etapes.length > 1 && j.etapes.every(lieu);
    remplir(aideKm,
      calcul ? h('p', { class: 'aide' }, 'Calcul des kilomètres…') :
        message ? h('p', { class: 'aide alerte' }, icone('alerte'), message) :
          source === 'google' ? h('p', { class: 'aide' }, 'Calculé par ', h('span', { translate: 'no' }, 'Google Maps'), ', arrondi au km. Tu peux corriger.') :
            source === 'memoire' && h('p', { class: 'aide' }, 'Kilomètres repris de ton dernier trajet identique.'),
      possible && !calcul && manquants.map((l) => h('button', { class: 'btn second', onclick: () => chercherAdresse(l) }, `Trouver l’adresse de ${l.nom}`)),
      possible && !calcul && !manquants.length && source !== 'google' && h('button', { class: 'btn second', onclick: calculer }, j.km ? 'Recalculer les km' : 'Calculer les km'),
      !cle && j.etapes.length > 1 && h('p', { class: 'aide' }, 'Pour un calcul automatique, ajoute ta clé Google dans les réglages.'));
  }

  function calculer() {
    const n = ++numero;
    message = '';
    calcul = calculerKm(cle, j.etapes.map((id) => lieu(id).placeId)).then(
      (km) => { if (n === numero) { calcul = null; poserKm(km, 'google'); } },
      (e) => { if (n === numero) { calcul = null; message = `${e.message} Tu peux saisir les km à la main.`; dessinerAide(); } });
    dessinerAide();
    return calcul;
  }

  const changer = (etapes) => {
    j.etapes = etapes;
    numero += 1; calcul = null;
    if (source === 'main') message = 'Le trajet a changé : vérifie les kilomètres.';
    else {
      const connus = kmConnus(etapes, etat.journees, date);
      poserKm(connus, connus ? 'memoire' : null);
      if (!connus && cle && etapes.length > 1 && etapes.every(lieu) && !sansAdresse().length) calculer();
    }
    dessiner();
  };

  function chercherAdresse(l) {
    const { fermer: clore } = ouvrirFeuille((f) => [
      h('header', { class: 'barre' }, h('button', { onclick: f }, 'Annuler'), h('strong', {}, l.nom), h('span')),
      h('div', { class: 'defile' }, h('p', { class: 'aide' }, 'Choisis la bonne adresse. Le nom sur ta note ne change pas.'),
        rechercheLieu({ lierA: l, choisi: async ({ placeId }) => {
          await garderLieu({ ...l, placeId });
          clore();
          if (source !== 'main' && j.etapes.length > 1 && !sansAdresse().length) calculer();
          dessiner();
        } }))]);
  }

  const recherche = rechercheLieu({ choisi: async ({ nom, placeId }) => {
    try { changer([...j.etapes, (await garderLieu({ nom, placeId })).id]); } catch { annoncer('Enregistrement impossible. Réessaie.'); }
  } });

  function dessiner() {
    const maps = lienMaps(j.etapes, etat.lieux);
    const texte = texteTrajet(j.etapes, etat.lieux);
    const usage = (l) => etat.journees.filter((x) => x.etapes.includes(l.id)).length + (l.id === domicile ? 1e6 : 0);
    remplir(zone, 
      h('div', { class: 'carte rangs' }, h('label', { class: 'rang' }, h('span', {}, 'Jour'), h('span', { class: 'date' }, h('b', {}, dateJour(date)),
        h('input', { type: 'date', value: date, 'aria-label': 'Jour', onchange: (e) => { if (estDate(e.target.value) && e.target.value !== date) { fermer(); ouvrirTrajet({ date: e.target.value, apres }); } } })))),
      j.etapes.length ? h('ol', { class: 'etapes' }, j.etapes.map((id, i) => h('li', {}, h('span', {}, lieu(id)?.nom ?? 'Lieu supprimé'),
        h('button', { 'aria-label': `Retirer ${lieu(id)?.nom ?? 'ce lieu'}`, onclick: () => changer(j.etapes.filter((_, k) => k !== i)) }, icone('croix'))))) :
        h('p', { class: 'vide' }, etat.lieux.length ? 'Touche tes lieux dans l’ordre de ta tournée, ou cherches-en un nouveau.' : 'Cherche ton point de départ, par exemple ton domicile.'),
      h('div', { class: 'puces' }, [...etat.lieux].sort((a, b) => usage(b) - usage(a)).map((l) =>
        h('button', { class: 'puce', onclick: () => changer([...j.etapes, l.id]) }, l.id === domicile && icone('maison'), l.nom))),
      recherche,
      manqueRetour(j.etapes, domicile) && h('p', { class: 'aide alerte' }, icone('alerte'), `Le trajet ne se termine pas à ${lieu(domicile)?.nom ?? 'ton domicile'}.`),
      lignesNecessaires(texte) > 2 && h('p', { class: 'aide alerte' }, icone('alerte'), 'Trajet très long pour la note. Des abréviations de lieux aident, dans les réglages.'),
      maps && h('a', { class: 'btn second', href: maps, target: '_blank', rel: 'noopener' }, icone('carte'), 'Voir le trajet dans Google Maps'),
      j.etapes.length > 5 && h('p', { class: 'aide' }, 'Google Maps peut ignorer des étapes quand il y en a beaucoup : vérifie le trajet affiché.'),
      h('div', { class: 'carte rangs' }, h('label', { class: 'rang' }, h('span', {}, 'Kilomètres de la journée'), saisieKm)),
      aideKm,
      jourSemaine(date) > 4 && h('p', { class: 'aide' }, 'Sur la note, les km du week-end s’ajoutent à la ligne du vendredi.'),
      h('div', { class: 'carte rangs' },
        h('button', { class: 'rang bleu', onclick: async () => { await enregistrer([['journees', { date, etapes: [], km: null, sansDeplacement: true }]]); fermer(); apres?.(); } }, 'Pas de déplacement ce jour-là'),
        existant && h('button', { class: 'rang rouge', onclick: async () => {
          if (!await demander('Effacer ce trajet ?', '', [{ nom: 'Effacer', valeur: true, danger: true }])) return;
          await enregistrer([], [['journees', date]]); fermer(); apres?.();
        } }, 'Effacer le trajet')));
    dessinerAide();
  }

  async function sauver() {
    if (j.etapes.length < 2) { annoncer('Il faut au moins un départ et une arrivée.'); return; }
    if (calcul) { annoncer('Calcul des kilomètres…'); await calcul; }
    try { await enregistrer([['journees', j]]); } catch { annoncer('Enregistrement impossible. Réessaie.'); return; }
    fermer(); apres?.();
    annoncer(j.km ? 'Trajet enregistré' : 'Trajet enregistré, kilomètres à compléter');
  }
  async function annuler() {
    if (depart !== JSON.stringify(j) && !await demander('Abandonner ce trajet ?', '', [{ nom: 'Abandonner', valeur: true, danger: true }], 'Continuer')) return;
    fermer();
  }
  const { fermer } = ouvrirFeuille(() => [
    h('header', { class: 'barre' }, h('button', { onclick: annuler }, 'Annuler'), h('strong', {}, `Trajet du ${nomJour(date)}`), h('span')),
    zone, h('footer', { class: 'pied' }, h('button', { class: 'btn', onclick: sauver }, 'Enregistrer le trajet'))], { surAnnulation: annuler });
  dessiner();
}
