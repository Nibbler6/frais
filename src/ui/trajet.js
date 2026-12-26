// Trajet d'une journée : lieux enchaînés, kilomètres, lien Google Maps.
import { remplir, h, icone, ouvrirFeuille, demander, annoncer } from './dom.js';
import { etat, enregistrer, noteDe, garderLieu, lieuxFavoris } from './etat.js';
import { rechercheLieu } from './recherche.js';
import { calculerKm } from '../services/cartes.js';
import { nomJour, semaineDe, dateJour, estDate, jourSemaine } from '../metier/dates.js';
import { texteTrajet, nomLieu, kmConnus, lienMaps, manqueRetour } from '../metier/trajets.js';
import { lignesNecessaires } from '../excel/hauteur.js';

export async function ouvrirTrajet({ date, apres }) {
  if (noteDe(semaineDe(date))?.transmiseLe &&
    !await demander('Cette semaine est transmise', 'L’Excel déjà envoyé ne changera pas.', [{ nom: 'Modifier quand même', valeur: true, danger: true }])) return;
  const existant = etat.journees.find((j) => j.date === date);
  const j = structuredClone(existant ?? { date, etapes: [], km: null, sansDeplacement: false });
  j.sansDeplacement = false;
  const depart = JSON.stringify(j);
  // D'où viennent les km affichés : 'main', 'memoire' (trajet identique déjà saisi), 'calcul', ou null.
  let source = j.km ? 'main' : null;
  let message = '';
  let numero = 0; // un calcul dépassé par une modification est ignoré
  let calcul = null;
  const zone = h('div', { class: 'defile' });
  const lieu = (id) => etat.lieux.find((l) => l.id === id);
  // Relu à chaque fois : le domicile peut être choisi depuis cet écran.
  const domicile = () => etat.reglages.domicileId;
  const nom = (l) => nomLieu(l, domicile());

  const saisieKm = h('input', { class: 'km', inputmode: 'numeric', pattern: '[0-9]*', placeholder: '0', value: j.km ?? '', enterkeyhint: 'done', oninput: () => {
    saisieKm.value = saisieKm.value.replace(/\D/g, '').slice(0, 4);
    j.km = Number(saisieKm.value) || null;
    source = j.km ? 'main' : null; message = ''; numero += 1; calcul = null;
    dessinerAide();
  } });
  const poserKm = (km, d, m = '') => { j.km = km; source = d; message = m; saisieKm.value = km ?? ''; dessinerAide(); };
  const aideKm = h('div', { class: 'aide-km', role: 'status' });
  const sansAdresse = () => [...new Set(j.etapes)].map(lieu).filter((l) => l && !Number.isFinite(l.lon));

  function dessinerAide() {
    const manquants = sansAdresse();
    const possible = j.etapes.length > 1 && j.etapes.every(lieu);
    remplir(aideKm,
      calcul ? h('p', { class: 'aide' }, 'Calcul des kilomètres…') :
        message ? h('p', { class: 'aide alerte' }, icone('alerte'), message) :
          source === 'calcul' ? h('p', { class: 'aide' }, 'Calculé par l’IGN, route la plus rapide. Tu peux corriger.') :
            source === 'memoire' && h('p', { class: 'aide' }, 'Kilomètres repris de ton dernier trajet identique.'),
      possible && !calcul && manquants.map((l) => h('button', { class: 'btn second', onclick: () => chercherAdresse(l) }, `Trouver l’adresse : ${nom(l)}`)),
      possible && !calcul && !manquants.length && source !== 'calcul' && h('button', { class: 'btn second', onclick: calculer }, j.km ? 'Recalculer les km' : 'Calculer les km'));
  }

  function calculer() {
    const n = ++numero;
    message = '';
    calcul = calculerKm(j.etapes.map(lieu)).then(
      (km) => { if (n === numero) { calcul = null; poserKm(km, 'calcul'); } },
      (e) => { if (n === numero) { calcul = null; message = `${e.message} Tu peux saisir les km à la main.`; dessinerAide(); } });
    dessinerAide();
    return calcul;
  }

  let ajoute = -1; // l'étape qui vient d'être ajoutée, à animer une fois
  const changer = (etapes) => {
    ajoute = etapes.length > j.etapes.length ? etapes.length - 1 : -1;
    j.etapes = etapes;
    numero += 1; calcul = null;
    if (source === 'main') message = 'Le trajet a changé : vérifie les kilomètres.';
    else {
      const connus = kmConnus(etapes, etat.journees, date);
      poserKm(connus, connus ? 'memoire' : null);
      if (!connus && etapes.length > 1 && etapes.every(lieu) && !sansAdresse().length) calculer();
    }
    dessiner();
  };

  function chercherAdresse(l) {
    const { fermer: clore } = ouvrirFeuille((f) => [
      h('header', { class: 'barre' }, h('button', { onclick: f }, 'Annuler'), h('strong', {}, nom(l)), h('span')),
      h('div', { class: 'defile' }, h('p', { class: 'aide' }, 'Choisis la bonne adresse. Le nom sur ta note ne change pas.'),
        rechercheLieu({ lierA: l, choisi: async (trouve) => {
          await garderLieu({ ...l, ...trouve });
          clore();
          if (source !== 'main' && j.etapes.length > 1 && !sansAdresse().length) calculer();
          dessiner();
        } }))]);
  }

  const recherche = rechercheLieu({ choisi: async (choix) => {
    try { changer([...j.etapes, (await garderLieu(choix)).id]); } catch { annoncer('Enregistrement impossible. Réessaie.'); }
  } });

  function dessiner() {
    const maps = lienMaps(j.etapes, etat.lieux);
    const texte = texteTrajet(j.etapes, etat.lieux, domicile());
    const usage = (l) => etat.journees.filter((x) => x.etapes.includes(l.id)).length + (l.id === domicile() ? 1e6 : 0);
    const favoris = lieuxFavoris();
    remplir(zone, 
      h('div', { class: 'carte rangs' }, h('label', { class: 'rang' }, h('span', {}, 'Jour'), h('span', { class: 'date' }, h('b', {}, dateJour(date)),
        h('input', { type: 'date', value: date, 'aria-label': 'Jour', onchange: (e) => { if (estDate(e.target.value) && e.target.value !== date) { fermer(); ouvrirTrajet({ date: e.target.value, apres }); } } })))),
      j.etapes.length ? h('ol', { class: 'etapes' }, j.etapes.map((id, i) => h('li', { class: i === ajoute ? 'neuf' : '' }, h('span', {}, nom(lieu(id))),
        h('button', { 'aria-label': `Retirer ${nom(lieu(id))}`, onclick: () => changer(j.etapes.filter((_, k) => k !== i)) }, icone('croix'))))) :
        h('p', { class: 'vide' }, favoris.length ? 'Touche tes favoris dans l’ordre de ta tournée, ou cherche une autre adresse.' : 'Cherche ton point de départ, par exemple ton domicile.'),
      h('div', { class: 'puces' }, favoris.sort((a, b) => usage(b) - usage(a)).map((l) =>
        h('button', { class: 'puce', onclick: () => changer([...j.etapes, l.id]) }, l.id === domicile() && icone('maison'), nom(l)))),
      recherche,
      manqueRetour(j.etapes, domicile()) && h('p', { class: 'aide alerte' }, icone('alerte'), 'Le trajet ne se termine pas à ton domicile.'),
      lignesNecessaires(texte) > 2 && h('p', { class: 'aide alerte' }, icone('alerte'), 'Trajet très long pour la note. Donne des noms plus courts à tes lieux. Pour un favori, c’est « Sur la note Excel », dans les réglages.'),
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
    ajoute = -1;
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
