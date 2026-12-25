// Trajet d'une journée : lieux enchaînés, kilomètres, lien Google Maps.
import { remplir, h, icone, ouvrirFeuille, demander, annoncer, idNeuf } from './dom.js';
import { etat, enregistrer, noteDe } from './etat.js';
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
  let propose = false;
  const zone = h('div', { class: 'defile' });
  const lieu = (id) => etat.lieux.find((l) => l.id === id);
  const domicile = etat.reglages.domicileId;

  const changer = (etapes) => {
    j.etapes = etapes;
    const connus = kmConnus(etapes, etat.journees, date);
    if (connus && (!j.km || propose)) { j.km = connus; propose = true; } else if (propose) { j.km = null; propose = false; }
    dessiner();
  };

  async function ajouterLieu(e) {
    e.preventDefault();
    const nom = e.target.elements.nom.value.trim();
    if (!nom) return;
    let l = etat.lieux.find((x) => x.nom.toLowerCase() === nom.toLowerCase());
    if (!l) { l = { id: idNeuf(), nom, abrege: '' }; await enregistrer([['reglages', { cle: 'lieux', valeur: [...etat.lieux, l] }]]); }
    changer([...j.etapes, l.id]);
  }

  function dessiner() {
    const maps = lienMaps(j.etapes, etat.lieux);
    const texte = texteTrajet(j.etapes, etat.lieux);
    const usage = (l) => etat.journees.filter((x) => x.etapes.includes(l.id)).length + (l.id === domicile ? 1e6 : 0);
    remplir(zone, 
      h('div', { class: 'carte rangs' }, h('label', { class: 'rang' }, h('span', {}, 'Jour'), h('span', { class: 'date' }, h('b', {}, dateJour(date)),
        h('input', { type: 'date', value: date, 'aria-label': 'Jour', onchange: (e) => { if (estDate(e.target.value) && e.target.value !== date) { fermer(); ouvrirTrajet({ date: e.target.value, apres }); } } })))),
      j.etapes.length ? h('ol', { class: 'etapes' }, j.etapes.map((id, i) => h('li', {}, h('span', {}, lieu(id)?.nom ?? 'Lieu supprimé'),
        h('button', { 'aria-label': `Retirer ${lieu(id)?.nom ?? 'ce lieu'}`, onclick: () => changer(j.etapes.filter((_, k) => k !== i)) }, icone('croix'))))) :
        h('p', { class: 'vide' }, etat.lieux.length ? 'Touche les lieux dans l’ordre de ta tournée.' : 'Ajoute ton premier lieu, par exemple ta ville.'),
      h('div', { class: 'puces' }, [...etat.lieux].sort((a, b) => usage(b) - usage(a)).map((l) =>
        h('button', { class: 'puce', onclick: () => changer([...j.etapes, l.id]) }, l.id === domicile && icone('maison'), l.nom))),
      h('form', { class: 'ajout', onsubmit: ajouterLieu }, h('input', { name: 'nom', placeholder: 'Autre lieu (ville ou adresse)', 'aria-label': 'Autre lieu', autocomplete: 'off', enterkeyhint: 'done' }), h('button', { class: 'btn second' }, 'Ajouter')),
      manqueRetour(j.etapes, domicile) && h('p', { class: 'aide alerte' }, icone('alerte'), `Le trajet ne se termine pas à ${lieu(domicile)?.nom ?? 'ton domicile'}.`),
      lignesNecessaires(texte) > 2 && h('p', { class: 'aide alerte' }, icone('alerte'), 'Trajet très long pour la note. Des abréviations de lieux aident, dans les réglages.'),
      maps && h('a', { class: 'btn second', href: maps, target: '_blank', rel: 'noopener' }, icone('carte'), 'Voir les km dans Google Maps'),
      j.etapes.length > 5 && h('p', { class: 'aide' }, 'Google Maps peut ignorer des étapes quand il y en a beaucoup : vérifie le trajet affiché.'),
      h('div', { class: 'carte rangs' }, h('label', { class: 'rang' }, h('span', {}, 'Kilomètres de la journée'),
        h('input', { class: 'km', inputmode: 'numeric', pattern: '[0-9]*', placeholder: '0', value: j.km ?? '', enterkeyhint: 'done', oninput: (e) => {
          propose = false; e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); j.km = Number(e.target.value) || null;
        } }))),
      propose && h('p', { class: 'aide' }, 'Kilomètres repris de ton dernier trajet identique.'),
      jourSemaine(date) > 4 && h('p', { class: 'aide' }, 'Sur la note, les km du week-end s’ajoutent à la ligne du vendredi.'),
      h('div', { class: 'carte rangs' },
        h('button', { class: 'rang bleu', onclick: async () => { await enregistrer([['journees', { date, etapes: [], km: null, sansDeplacement: true }]]); fermer(); apres?.(); } }, 'Pas de déplacement ce jour-là'),
        existant && h('button', { class: 'rang rouge', onclick: async () => {
          if (!await demander('Effacer ce trajet ?', '', [{ nom: 'Effacer', valeur: true, danger: true }])) return;
          await enregistrer([], [['journees', date]]); fermer(); apres?.();
        } }, 'Effacer le trajet')));
  }

  async function sauver() {
    if (j.etapes.length < 2) { annoncer('Il faut au moins un départ et une arrivée.'); return; }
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
