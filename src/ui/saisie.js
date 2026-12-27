// Ajout et modification d'un frais.
import { remplir, h, icone, ouvrirFeuille, demander, annoncer, idNeuf } from './dom.js';
import { fondDeCarte } from './route.js';
import { etat, enregistrer, noteDe } from './etat.js';
import { ajouterPhoto, vignette } from './photos.js';
import { ouvrirTrajet } from './trajet.js';
import { taper, lireMontant, formaterMontant } from '../metier/argent.js';
import { aujourdhui, dateJour, estDate, libelleSemaine, semaineDecalee, semaineDe } from '../metier/dates.js';
import { CHAMPS } from '../metier/categories.js';
import { JUSTIFICATIFS, manques, doublons, semainePourFrais, suggestions } from '../metier/frais.js';

const BROUILLON = 'saisie-en-cours';
export const lireSaisieEnCours = () => { try { return JSON.parse(localStorage.getItem(BROUILLON)); } catch { return null; } };
const garder = (f) => { try { f ? localStorage.setItem(BROUILLON, JSON.stringify(f)) : localStorage.removeItem(BROUILLON); } catch { /* sans gravité */ } };

const vierge = (date) => ({ id: idNeuf(), creeLe: Date.now(), date, categorieId: null, montant: null, justificatif: 'original', photos: [], semaine: semainePourFrais(date, etat.notes, aujourdhui()) });
const enTexte = (c) => (c ? formaterMontant(c).replace(/[^\d,]/g, '') : '');

export async function modifierFrais(f, apres) {
  const note = noteDe(f.semaine);
  if (note?.transmiseLe) {
    const ok = await demander('Ce frais est transmis', 'L’Excel déjà envoyé ne changera pas. Modifie-le seulement pour corriger une erreur.', [{ nom: 'Modifier quand même', valeur: true, danger: true }]);
    if (!ok) return;
  }
  ouvrirSaisie({ frais: f, apres });
}
export const dupliquerFrais = (f, apres) => {
  const neuf = vierge(aujourdhui());
  ouvrirSaisie({ frais: { ...f, id: neuf.id, creeLe: neuf.creeLe, date: neuf.date, semaine: neuf.semaine, photos: [], justificatif: 'original' }, nouveau: true, apres });
};

export function ouvrirSaisie({ frais, nouveau = !frais, date = aujourdhui(), apres, reprise } = {}) {
  const f = reprise?.f ?? structuredClone(frais ?? vierge(date));
  if (reprise) nouveau = reprise.nouveau;
  const depart = JSON.stringify(f);
  const photosDepart = new Set(frais?.photos ?? []);
  let texte = reprise?.texte ?? enTexte(f.montant);
  let neuf = Boolean(f.montant) && !reprise; // la première touche remplace le montant existant
  let pave = nouveau && !f.montant || Boolean(reprise), toutes = false, details = false, semaineChoisie = !nouveau && (f.semaine !== semaineDe(f.date) || Boolean(noteDe(f.semaine)?.transmiseLe));

  const montant = h('button', { class: 'montant', 'aria-label': 'Montant', onclick: () => { document.activeElement?.blur?.(); pave = true; dessiner(); } });
  const zone = h('div', { class: 'defile' });
  const clavier = h('div', { class: 'pave' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'effacer'].map((k) =>
    h('button', { 'aria-label': k === 'effacer' ? 'Effacer' : k === ',' ? 'Virgule' : k, onclick: () => {
      texte = taper(neuf && k !== 'effacer' ? '' : texte, k); neuf = false; f.montant = lireMontant(texte) || null; majMontant(); suivre();
    } }, k === 'effacer' ? icone('effacer') : k)));
  const valider = h('button', { class: 'btn', onclick: () => sauver() });

  const suivre = () => { garder({ f, texte, nouveau }); const vide = !f.montant && !f.categorieId && !f.photos.length;
    valider.disabled = vide; valider.textContent = !vide && manques(f, etat.categories).length ? 'Garder en brouillon' : 'Enregistrer'; };
  const majMontant = () => remplir(montant, h('small', {}, etat.categories.find((c) => c.id === f.categorieId)?.nom ?? 'Montant'), h('span', { class: 'chiffres' }, h('span', { class: texte ? '' : 'pale' }, texte || '0'), ' €', pave && h('i', { class: 'curseur' })));
  const maj = (cle, valeur) => { f[cle] = valeur; suivre(); };

  function choixCategories() {
    const actives = etat.categories.filter((c) => !c.archivee || c.id === f.categorieId);
    const visibles = toutes ? actives : actives.slice(0, 6);
    const choisie = actives.find((c) => c.id === f.categorieId);
    if (choisie && !visibles.includes(choisie)) visibles[5] = choisie;
    const tuile = (nom, ic, actif, onclick) => h('button', { class: 'tuile', 'aria-pressed': String(actif), onclick }, icone(ic), h('span', {}, nom));
    return h('div', { class: 'tuiles' },
      visibles.map((c) => tuile(c.nom, c.icone, c.id === f.categorieId, () => { f.categorieId = c.id; toutes = false; suivre(); dessiner(); })),
      nouveau && tuile('Km', 'route', false, () => { fermer(); garder(null); ouvrirTrajet({ date: f.date, apres }); }),
      (actives.length > 6) && tuile(toutes ? 'Moins' : 'Plus', 'autre', false, () => { toutes = !toutes; dessiner(); }));
  }

  async function choisirPhoto(e) {
    const fichier = e.target.files?.[0];
    if (!fichier) return;
    annoncer('Photo en cours d’enregistrement…');
    try { maj('photos', [...f.photos, await ajouterPhoto(fichier)]); annoncer('Photo ajoutée'); } catch (x) { annoncer(x.message); }
    dessiner();
  }
  const voirPhoto = (id) => ouvrirFeuille((fermerPhoto) => [
    h('header', { class: 'barre' }, h('button', { onclick: fermerPhoto }, 'Fermer'), h('strong', {}, 'Ticket'),
      h('button', { class: 'rouge', onclick: async () => {
        if (!await demander('Supprimer cette photo ?', '', [{ nom: 'Supprimer', valeur: true, danger: true }])) return;
        maj('photos', f.photos.filter((x) => x !== id)); fermerPhoto(); dessiner();
      } }, 'Supprimer')),
    h('div', { class: 'photo' }, vignette(id))]);

  async function changerJustificatif(e) {
    let v = e.target.value;
    if (v === 'perdu') {
      v = await demander('Ticket perdu', 'Commence par demander un duplicata au commerçant : la comptabilité l’accepte. Sans duplicata, il faudra un courrier sur l’honneur.',
        [{ nom: 'Je demande un duplicata', valeur: 'duplicata_demande' }, { nom: 'Impossible, faire une attestation', valeur: 'attestation_a_signer' }]);
    }
    if (v) maj('justificatif', v);
    if (v === 'attestation_a_signer') annoncer('L’app ne prépare pas encore le courrier : utilise celui de l’entreprise.');
    dessiner();
  }

  function entree(cle, obligatoire) {
    const id = `liste-${cle}`;
    const c = h('input', { value: f[cle] ?? '', list: id, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', placeholder: obligatoire ? 'Obligatoire' : '',
      onfocus: () => { if (pave) { pave = false; dessinerPave(); } }, oninput: (e) => maj(cle, e.target.value), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
    return h('label', { class: 'rang' }, h('span', {}, CHAMPS[cle]), c, h('datalist', { id }, suggestions(cle, etat.frais, f.categorieId).map((s) => h('option', { value: s }))));
  }

  function dessiner() {
    majMontant();
    const c = etat.categories.find((x) => x.id === f.categorieId);
    const cles = Object.keys(CHAMPS);
    const obligatoires = cles.filter((k) => c?.champs[k] === 'obligatoire');
    const facultatifs = cles.filter((k) => (c ? c.champs[k] === 'facultatif' : ['fournisseur', 'motif', 'commentaire'].includes(k)));
    const courante = semaineDe(aujourdhui());
    const semaines = [...new Set([f.semaine, semaineDe(f.date), courante, semaineDecalee(courante, 1), semaineDecalee(f.semaine, 1)])]
      .filter((s) => s === f.semaine || !noteDe(s)?.transmiseLe).sort();
    const haut = zone.scrollTop;
    remplir(zone, 
      h('label', { class: 'date jour-frais' }, icone('calendrier'), h('span', {}, 'Date'),
        h('b', {}, `${f.date === aujourdhui() ? 'Aujourd’hui, ' : ''}${dateJour(f.date)}`), icone('bas'),
        h('input', { type: 'date', value: f.date, 'aria-label': 'Date du frais', onchange: (e) => {
          if (!estDate(e.target.value)) return;
          f.date = e.target.value;
          if (!semaineChoisie) f.semaine = semainePourFrais(f.date, etat.notes, aujourdhui());
          suivre(); dessiner();
        } })),
      choixCategories(),
      h('div', { class: 'raccourcis' },
        h('label', { class: 'prendre' }, icone('photo'), h('b', {}, f.photos.length ? 'Autre photo' : 'Photo du ticket'), h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Photo du ticket', onchange: choisirPhoto }))),
      f.photos.length > 0 && h('div', { class: 'photos' }, f.photos.map((id) => vignette(id, () => voirPhoto(id)))),
      h('div', { class: 'carte rangs' },
        h('label', { class: 'rang' }, h('span', {}, 'Justificatif'), h('select', { value: f.justificatif, onchange: changerJustificatif },
          Object.entries(JUSTIFICATIFS).map(([k, j]) => h('option', { value: k }, j.nom)), h('option', { value: 'perdu' }, 'Ticket perdu…'))),
        obligatoires.map((k) => entree(k, true))),
      c?.destination === 'invites' && h('p', { class: 'aide' }, 'Pense à noter les noms des convives sur la facture.'),
      h('button', { class: 'deplier', 'aria-expanded': String(details), onclick: () => { details = !details; pave = false; dessiner(); } }, details ? 'Moins de détails' : 'Plus de détails', icone(details ? 'haut' : 'bas')),
      details && h('div', { class: 'carte rangs' }, facultatifs.map((k) => entree(k, false)),
        h('label', { class: 'rang' }, h('span', {}, 'Note'), h('select', { value: f.semaine, onchange: (e) => { semaineChoisie = true; maj('semaine', e.target.value); dessiner(); } },
          semaines.map((s) => h('option', { value: s }, `${libelleSemaine(s)}, ${s.slice(0, 4)}`))))),
      f.semaine !== semaineDe(f.date) && h('p', { class: 'aide' }, `Ce frais partira avec la note de la ${libelleSemaine(f.semaine).toLowerCase()}.`),
      !nouveau && h('div', { class: 'carte rangs' },
        h('button', { class: 'rang bleu', onclick: () => { terminer(); dupliquerFrais(frais, apres); } }, 'Dupliquer ce frais'),
        h('button', { class: 'rang rouge', onclick: supprimer }, 'Supprimer ce frais')));
    zone.scrollTop = haut;
    dessinerPave();
    suivre();
  }
  const dessinerPave = () => { clavier.hidden = !pave; majMontant(); };

  const terminer = () => { garder(null); fermer(); };
  async function supprimer() {
    if (!await demander('Supprimer ce frais ?', 'Le frais et ses photos seront effacés.', [{ nom: 'Supprimer', valeur: true, danger: true }])) return;
    await enregistrer([], [['frais', f.id], ...f.photos.map((p) => ['photos', p])]);
    terminer(); apres?.(); annoncer('Frais supprimé');
  }
  async function sauver() {
    if (!f.montant && !f.categorieId && !f.photos.length) { annoncer('Tape un montant ou prends une photo.'); return; }
    if (doublons(f, etat.frais).length && (nouveau || depart !== JSON.stringify(f))) {
      const ok = await demander('Doublon possible', `Il y a déjà un frais de ${formaterMontant(f.montant)} le ${dateJour(f.date)}.`, [{ nom: 'Enregistrer quand même', valeur: true }], 'Revenir');
      if (!ok) return;
    }
    const m = manques(f, etat.categories);
    const retirees = [...photosDepart].filter((p) => !f.photos.includes(p));
    valider.disabled = true;
    try { await enregistrer([['frais', { ...f, modifieLe: Date.now() }]], retirees.map((p) => ['photos', p])); } catch {
      valider.disabled = false;
      annoncer('Enregistrement impossible. Vérifie l’espace libre de l’iPhone, puis réessaie.');
      return;
    }
    terminer(); apres?.();
    annoncer(m.length ? `Brouillon gardé. Il manque : ${m.join(', ').toLowerCase()}` : 'Frais enregistré');
  }
  async function annuler() {
    if (depart !== JSON.stringify(f)) {
      if (!await demander(nouveau ? 'Abandonner ce frais ?' : 'Abandonner les modifications ?', '', [{ nom: 'Abandonner', valeur: true, danger: true }], 'Continuer la saisie')) return;
      const ajoutees = f.photos.filter((p) => !photosDepart.has(p));
      if (ajoutees.length) await enregistrer([], ajoutees.map((p) => ['photos', p]));
    }
    terminer();
  }

  const { fermer } = ouvrirFeuille(() => [
    h('div', { class: 'bandeau' }, fondDeCarte(),
      h('header', { class: 'barre' }, h('button', { class: 'rond', 'aria-label': 'Annuler', onclick: annuler }, icone('croix')), h('strong', {}, nouveau ? 'Nouveau frais' : 'Frais'), h('span')),
      montant),
    zone, h('footer', { class: 'pied' }, clavier, valider)], { surAnnulation: annuler, classe: 'saisie' });
  dessiner();
}
