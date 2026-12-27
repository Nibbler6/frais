// Ajout d'un frais, une question par écran, puis un récapitulatif. Modifier un frais ouvre directement le récapitulatif.
import { remplir, h, icone, ouvrirFeuille, demander, annoncer, idNeuf } from './dom.js';
import { fondDeCarte } from './route.js';
import { etat, enregistrer, noteDe } from './etat.js';
import { ajouterPhoto, vignette } from './photos.js';
import { ouvrirTrajet } from './trajet.js';
import { taper, lireMontant, formaterMontant } from '../metier/argent.js';
import { ajouterJours, aujourdhui, dateJour, estDate, joursDe, libelleSemaine, semaineDecalee, semaineDe } from '../metier/dates.js';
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

const QUESTIONS = { categorie: 'Quel frais ?', montant: 'Quel montant ?', date: 'Quel jour ?', infos: 'À préciser', ticket: 'Le ticket', bilan: 'Tout est bon ?' };

export function ouvrirSaisie({ frais, nouveau = !frais, date = aujourdhui(), apres, reprise } = {}) {
  const f = reprise?.f ?? structuredClone(frais ?? vierge(date));
  if (reprise) nouveau = reprise.nouveau;
  const depart = JSON.stringify(f);
  const photosDepart = new Set(frais?.photos ?? []);
  let texte = reprise?.texte ?? enTexte(f.montant);
  let neuf = false; // vrai quand la première touche doit remplacer le montant existant
  let details = false, semaineChoisie = !nouveau && (f.semaine !== semaineDe(f.date) || Boolean(noteDe(f.semaine)?.transmiseLe));
  let etape = reprise?.etape ?? (frais ? 'bilan' : 'categorie');
  let correction = false; // une seule étape rouverte depuis le récapitulatif
  // Sur une semaine passée, on propose ses jours ; sinon aujourd'hui et les quatre jours d'avant.
  const jour = aujourdhui();
  const jours = semaineDe(f.date) < semaineDe(jour) ? joursDe(semaineDe(f.date)) : [0, 1, 2, 3, 4].map((n) => ajouterJours(jour, -n));

  const categorie = () => etat.categories.find((c) => c.id === f.categorieId);
  const champs = (regle) => Object.keys(CHAMPS).filter((k) => { const c = categorie(); return c ? c.champs[k] === regle : regle === 'facultatif' && ['fournisseur', 'motif', 'commentaire'].includes(k); });
  const etapes = () => ['categorie', 'montant', 'date', champs('obligatoire').length && 'infos', 'ticket', 'bilan'].filter(Boolean);
  const vide = () => !f.montant && !f.categorieId && !f.photos.length;

  const tete = h('div', { class: 'bandeau' });
  const zone = h('div', { class: 'defile' });
  const pied = h('footer', { class: 'pied' });
  const montant = h('div', { class: 'montant', role: 'status' });
  const clavier = h('div', { class: 'pave' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'effacer'].map((k) =>
    h('button', { 'aria-label': k === 'effacer' ? 'Effacer' : k === ',' ? 'Virgule' : k, onclick: () => {
      texte = taper(neuf && k !== 'effacer' ? '' : texte, k); neuf = false; f.montant = lireMontant(texte) || null; majMontant(); suivre();
    } }, k === 'effacer' ? icone('effacer') : k)));
  const majMontant = () => remplir(montant, h('small', {}, categorie()?.nom ?? 'Montant'), h('span', { class: 'chiffres' }, h('span', { class: texte ? '' : 'pale' }, texte || '0'), ' €', h('i', { class: 'curseur' })));
  const suite = h('button', { class: 'btn', onclick: () => (etape === 'bilan' ? sauver() : avancer()) });

  // Garde la saisie en cours (iOS peut fermer l'app pendant la photo) et ajuste le bouton du bas.
  function suivre() {
    garder(nouveau && vide() ? null : { f, texte, nouveau, etape });
    const reste = { montant: !f.montant, infos: champs('obligatoire').some((k) => !String(f[k] ?? '').trim()) }[etape];
    suite.disabled = etape === 'bilan' && vide();
    suite.textContent = etape === 'bilan' ? (manques(f, etat.categories).length ? 'Garder en brouillon' : 'Enregistrer') :
      reste ? 'Compléter plus tard' : etape === 'ticket' && !f.photos.length && !correction ? 'Continuer sans photo' : correction ? 'Valider' : 'Suivant';
    suite.classList.toggle('second', Boolean(reste));
  }
  const maj = (cle, valeur) => { f[cle] = valeur; suivre(); };

  function montrer(nom, sens) {
    etape = nom;
    neuf = nom === 'montant' && Boolean(f.montant);
    dessiner();
    zone.scrollTop = 0;
    zone.classList.remove('avance', 'recule');
    void zone.offsetWidth;
    zone.classList.add(sens > 0 ? 'avance' : 'recule');
    // Le champ à remplir s'il y en a un, sinon la question, pour la lecture d'écran.
    (nom === 'infos' ? zone.querySelector('input') : zone.querySelector('h2'))?.focus();
  }
  function avancer() {
    if (correction) { correction = false; montrer('bilan', 1); return; }
    const l = etapes();
    montrer(l[l.indexOf(etape) + 1], 1);
  }
  function reculer() {
    if (correction) { correction = false; montrer('bilan', -1); return; }
    const l = etapes();
    montrer(l[l.indexOf(etape) - 1], -1);
  }
  const corriger = (nom) => { correction = true; montrer(nom, 1); };

  function poserDate(d) {
    f.date = d;
    if (!semaineChoisie) f.semaine = semainePourFrais(d, etat.notes, aujourdhui());
    suivre();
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
  const photos = () => f.photos.length > 0 && h('div', { class: 'photos' }, f.photos.map((id) => vignette(id, () => voirPhoto(id))));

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
      oninput: (e) => maj(cle, e.target.value), onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
    return h('label', { class: 'rang' }, h('span', {}, CHAMPS[cle]), c, h('datalist', { id }, suggestions(cle, etat.frais, f.categorieId).map((s) => h('option', { value: s }))));
  }

  const ecrans = {
    categorie() {
      const tuile = (nom, ic, actif, onclick) => h('button', { class: 'tuile', 'aria-pressed': String(actif), onclick }, icone(ic), h('span', {}, nom));
      return h('div', { class: 'tuiles' },
        etat.categories.filter((c) => !c.archivee || c.id === f.categorieId).map((c) => tuile(c.nom, c.icone, c.id === f.categorieId, () => { f.categorieId = c.id; avancer(); })),
        nouveau && !correction && tuile('Km', 'route', false, () => { fermer(); garder(null); ouvrirTrajet({ date: f.date, apres }); }));
    },
    montant() { majMontant(); return montant; },
    date() {
      const nom = (d) => ({ [jour]: 'Aujourd’hui', [ajouterJours(jour, -1)]: 'Hier' })[d];
      const autre = h('b', {});
      const choix = jours.map((d) => h('button', { class: 'choix', onclick: () => { poserDate(d); avancer(); } }, h('span', {}, nom(d) ?? dateJour(d)), nom(d) && h('small', {}, dateJour(d))));
      const ailleurs = h('label', { class: 'choix date' }, icone('calendrier'), h('span', {}, 'Autre date'), autre,
        // Le calendrier de l'iPhone reste ouvert pendant le choix : on ne redessine pas l'écran.
        h('input', { type: 'date', value: f.date, 'aria-label': 'Autre date', onchange: (e) => { if (estDate(e.target.value)) { poserDate(e.target.value); marquer(); } } }));
      const marquer = () => {
        jours.forEach((d, i) => choix[i].setAttribute('aria-pressed', String(d === f.date)));
        const horsListe = !jours.includes(f.date);
        ailleurs.classList.toggle('actif', horsListe);
        autre.textContent = horsListe ? dateJour(f.date) : '';
      };
      marquer();
      return h('div', { class: 'liste-choix' }, choix, ailleurs);
    },
    infos: () => [h('div', { class: 'carte rangs' }, champs('obligatoire').map((k) => entree(k, true))),
      categorie()?.destination === 'invites' && h('p', { class: 'aide' }, 'Pense à noter les noms des convives sur la facture.')],
    ticket: () => [
      h('label', { class: 'prendre' }, icone('photo'), h('b', {}, f.photos.length ? 'Ajouter une autre photo' : 'Photo du ticket'), h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Photo du ticket', onchange: choisirPhoto })),
      photos(),
      h('div', { class: 'carte rangs' }, h('label', { class: 'rang' }, h('span', {}, 'Justificatif'), h('select', { value: f.justificatif, onchange: changerJustificatif },
        Object.entries(JUSTIFICATIFS).map(([k, j]) => h('option', { value: k }, j.nom)), h('option', { value: 'perdu' }, 'Ticket perdu…'))))],
    bilan() {
      const courante = semaineDe(aujourdhui());
      const semaines = [...new Set([f.semaine, semaineDe(f.date), courante, semaineDecalee(courante, 1), semaineDecalee(f.semaine, 1)])]
        .filter((s) => s === f.semaine || !noteDe(s)?.transmiseLe).sort();
      const rang = (nom, valeur, cible) => h('button', { class: 'rang', 'aria-label': `${nom} : ${valeur || 'à compléter'}. Modifier`, onclick: () => corriger(cible) },
        h('span', {}, nom), h('b', { class: valeur ? '' : 'rouge' }, valeur || 'À compléter'), icone('chevron', 'i pale'));
      return [
        h('div', { class: 'carte rangs' },
          rang('Frais', categorie()?.nom, 'categorie'),
          rang('Montant', f.montant && formaterMontant(f.montant), 'montant'),
          rang('Date', dateJour(f.date), 'date'),
          champs('obligatoire').map((k) => rang(CHAMPS[k], String(f[k] ?? '').trim(), 'infos')),
          rang('Ticket', `${JUSTIFICATIFS[f.justificatif].nom}${f.photos.length ? '' : ', sans photo'}`, 'ticket')),
        photos(),
        f.semaine !== semaineDe(f.date) && h('p', { class: 'aide' }, `Ce frais partira avec la note de la ${libelleSemaine(f.semaine).toLowerCase()}.`),
        h('button', { class: 'deplier', 'aria-expanded': String(details), onclick: () => { details = !details; dessiner(); } }, details ? 'Moins de détails' : 'Plus de détails', icone(details ? 'haut' : 'bas')),
        details && h('div', { class: 'carte rangs' }, champs('facultatif').map((k) => entree(k, false)),
          h('label', { class: 'rang' }, h('span', {}, 'Note'), h('select', { value: f.semaine, onchange: (e) => { semaineChoisie = true; maj('semaine', e.target.value); dessiner(); } },
            semaines.map((s) => h('option', { value: s }, `${libelleSemaine(s)}, ${s.slice(0, 4)}`))))),
        !nouveau && h('div', { class: 'carte rangs' },
          h('button', { class: 'rang bleu', onclick: () => { terminer(); dupliquerFrais(frais, apres); } }, 'Dupliquer ce frais'),
          h('button', { class: 'rang rouge', onclick: supprimer }, 'Supprimer ce frais'))];
    },
  };

  function dessiner() {
    const l = etapes(), n = l.indexOf(etape);
    const parcours = nouveau && !correction;
    remplir(tete, fondDeCarte(),
      h('header', { class: 'barre' },
        correction || (nouveau && n > 0) ? h('button', { class: 'rond', 'aria-label': 'Étape précédente', onclick: reculer }, icone('gauche')) : h('span'),
        h('strong', {}, parcours ? `Étape ${n + 1} sur ${l.length}` : correction ? 'Modifier' : 'Frais'),
        h('button', { class: 'rond', 'aria-label': 'Annuler', onclick: annuler }, icone('croix'))),
      parcours && h('div', { class: 'jalons', 'aria-hidden': 'true' }, l.map((_, i) => h('i', { class: i <= n ? 'fait' : '' }))));
    const haut = zone.scrollTop;
    zone.dataset.etape = etape;
    const rappel = parcours && etape !== 'bilan' && etape !== 'montant' && [categorie()?.nom, f.montant && formaterMontant(f.montant), n > l.indexOf('date') && dateJour(f.date)].filter(Boolean).join(' · ');
    remplir(zone, h('div', { class: 'question-etape' }, h('h2', { tabindex: '-1' }, etape === 'bilan' && !nouveau ? 'Détail du frais' : etape === 'infos' && categorie()?.destination === 'invites' ? 'Avec qui ?' : QUESTIONS[etape]), rappel && etape !== 'categorie' && h('p', {}, rappel)), ecrans[etape]());
    zone.scrollTop = haut;
    // Toucher une catégorie suffit pour avancer : pas de bouton à cette étape.
    remplir(pied, etape === 'montant' && clavier, etape !== 'categorie' && suite);
    pied.hidden = etape === 'categorie';
    suivre();
  }

  const terminer = () => { garder(null); fermer(); };
  async function supprimer() {
    if (!await demander('Supprimer ce frais ?', 'Le frais et ses photos seront effacés.', [{ nom: 'Supprimer', valeur: true, danger: true }])) return;
    await enregistrer([], [['frais', f.id], ...f.photos.map((p) => ['photos', p])]);
    terminer(); apres?.(); annoncer('Frais supprimé');
  }
  async function sauver() {
    if (vide()) { annoncer('Tape un montant ou prends une photo.'); return; }
    if (doublons(f, etat.frais).length && (nouveau || depart !== JSON.stringify(f))) {
      const ok = await demander('Doublon possible', `Il y a déjà un frais de ${formaterMontant(f.montant)} le ${dateJour(f.date)}.`, [{ nom: 'Enregistrer quand même', valeur: true }], 'Revenir');
      if (!ok) return;
    }
    const m = manques(f, etat.categories);
    const retirees = [...photosDepart].filter((p) => !f.photos.includes(p));
    suite.disabled = true;
    try { await enregistrer([['frais', { ...f, modifieLe: Date.now() }]], retirees.map((p) => ['photos', p])); } catch {
      suite.disabled = false;
      annoncer('Enregistrement impossible. Vérifie l’espace libre de l’iPhone, puis réessaie.');
      return;
    }
    terminer(); apres?.();
    annoncer(m.length ? `Brouillon gardé. Il manque : ${m.join(', ').toLowerCase()}` : 'Frais enregistré');
  }
  async function annuler() {
    if (nouveau ? !vide() : depart !== JSON.stringify(f)) {
      const choix = await demander(nouveau ? 'Arrêter la saisie ?' : 'Abandonner les modifications ?', '',
        [nouveau && { nom: 'Garder pour plus tard', valeur: 'garder' }, { nom: 'Abandonner', valeur: 'abandonner', danger: true }].filter(Boolean), 'Continuer la saisie');
      if (!choix) return;
      if (choix === 'garder') { sauver(); return; }
      const ajoutees = f.photos.filter((p) => !photosDepart.has(p));
      if (ajoutees.length) await enregistrer([], ajoutees.map((p) => ['photos', p]));
    }
    terminer();
  }

  const { fermer } = ouvrirFeuille(() => [tete, zone, pied], { surAnnulation: annuler, classe: 'saisie' });
  dessiner();
}
