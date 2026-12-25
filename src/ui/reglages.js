import { remplir, h, icone, ligne, demander, annoncer, ouvrirFeuille, partager, idNeuf } from './dom.js';
import { etat, regler, enregistrer, charger, installee, garderLieu } from './etat.js';
import { rechercheLieu } from './recherche.js';
import { essayerCle } from '../services/google.js';
import * as bdd from '../stockage/bdd.js';
import { creerSauvegarde, lireSauvegarde } from '../stockage/sauvegarde.js';
import { verifierModele, lireInfosModele } from '../excel/remplir.js';
import { CHAMPS, REGLES, DESTINATIONS } from '../metier/categories.js';
import { aujourdhui, dateCourte } from '../metier/dates.js';

const octetsDe = async (f) => new Uint8Array(await f.arrayBuffer());
const choisir = (nom, accept, faire, classe = 'rang bleu') =>
  h('label', { class: classe }, nom, h('input', { type: 'file', accept, class: 'cache', onchange: async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await faire(f); } }));

export function vueReglages({ rafraichir, version }) {
  const r = etat.reglages;
  const domicile = etat.lieux.find((l) => l.id === r.domicileId);

  async function importerModele(fichier) {
    try {
      const octets = await octetsDe(fichier);
      const ecarts = verifierModele(octets);
      if (ecarts.length) { await demander('Ce modèle est différent', `L’app ne sait pas le remplir. ${ecarts.slice(0, 4).join(' ')}`, [], 'Fermer'); return; }
      const infos = lireInfosModele(octets);
      const ajouts = [['reglages', { cle: 'modele', valeur: octets.buffer }]];
      if (infos.taux && !r.taux) ajouts.push(['reglages', { cle: 'taux', valeur: infos.taux }]);
      if (infos.immatriculation && !r.immatriculation) ajouts.push(['reglages', { cle: 'immatriculation', valeur: infos.immatriculation }]);
      await enregistrer(ajouts);
      rafraichir();
      annoncer('Modèle importé');
    } catch (e) { annoncer(/xls\b|classeur/.test(e.message) ? 'Ce fichier n’est pas un .xlsx. Enregistre-le d’abord dans ce format avec Excel.' : e.message); }
  }

  async function sauvegarder() {
    const nom = `sauvegarde-frais-${aujourdhui()}.zip`;
    const octets = creerSauvegarde(await bdd.toutExporter());
    // Un second toucher est nécessaire : iOS refuse le partage s'il y a eu un temps de préparation.
    const ok = await new Promise((fin) => {
      const { fermer } = ouvrirFeuille((f) => [h('div', { class: 'centre' }, icone('sauver', 'i grande'), h('h2', {}, 'Sauvegarde prête'),
        h('p', {}, `${(octets.length / 1048576).toFixed(1).replace('.', ',')} Mo. Choisis « Enregistrer dans Fichiers », puis iCloud Drive.`),
        h('button', { class: 'btn', onclick: async () => { const x = await partager(octets, nom, 'application/zip'); if (x !== 'annule') { f(); fin(true); } } }, 'Enregistrer la sauvegarde'),
        h('button', { class: 'btn texte', onclick: () => { f(); fin(false); } }, 'Annuler'))], { surAnnulation: () => { fermer(); fin(false); } });
    });
    if (!ok) return;
    await regler('sauvegardeLe', Date.now(), { compte: false });
    rafraichir();
    annoncer('Sauvegarde créée. Vérifie qu’elle est bien dans Fichiers.');
  }

  async function restaurer(fichier) {
    try {
      const { date, donnees } = lireSauvegarde(await octetsDe(fichier));
      const ok = await demander('Remplacer toutes les données ?', `Sauvegarde du ${dateCourte(date.slice(0, 10))} : ${donnees.frais.length} frais et ${donnees.photos.length} photos. Les données actuelles de l’app seront effacées.`, [{ nom: 'Remplacer', valeur: true, danger: true }]);
      if (!ok) return;
      // La clé Google n'est pas dans la sauvegarde : on garde celle de cet iPhone.
      if (r.cleGoogle) donnees.reglages.push({ cle: 'cleGoogle', valeur: r.cleGoogle });
      await bdd.toutRemplacer(donnees);
      await charger();
      rafraichir();
      annoncer('Sauvegarde restaurée');
    } catch (e) { annoncer(e.message); }
  }

  async function changerCle(e) {
    const cle = e.target.value.trim();
    await regler('cleGoogle', cle || null, { compte: false });
    rafraichir();
    if (!cle) { annoncer('Clé Google retirée'); return; }
    annoncer('Essai de la clé…');
    const defauts = await essayerCle(cle);
    if (defauts.length) await demander('La clé ne marche pas encore', defauts.join(' '), [], 'Fermer');
    else annoncer('La clé Google fonctionne');
  }

  const enregistrerTaux = (e) => {
    const m = e.target.value.trim().match(/^(\d)(?:[.,](\d{1,3}))?$/);
    if (!m) { annoncer('Écris le taux comme 0,500'); e.target.value = r.taux ? (r.taux / 1000).toFixed(3).replace('.', ',') : ''; return; }
    regler('taux', Number(m[1]) * 1000 + Number((m[2] ?? '').padEnd(3, '0'))).then(() => annoncer('Taux enregistré'));
  };
  const texte = (nom, cle, plus = {}) => h('label', { class: 'rang' }, h('span', {}, nom), h('input', { value: r[cle] ?? '', autocomplete: 'off', enterkeyhint: 'done', onchange: (e) => regler(cle, e.target.value.trim()), ...plus }));

  const persistance = h('b', {}, '…');
  navigator.storage?.persisted?.().then((p) => { persistance.textContent = p ? 'Protégé' : 'Non garanti'; }) ?? (persistance.textContent = 'Inconnu');

  return [
    h('header', { class: 'titre' }, h('h1', {}, 'Réglages')),
    h('h2', { class: 'groupe' }, 'Sauvegarde'),
    h('section', { class: 'carte rangs' },
      h('div', { class: 'rang' }, h('span', {}, 'Dernière sauvegarde'), h('b', {}, r.sauvegardeLe ? dateCourte(aujourdhui(new Date(r.sauvegardeLe))) : 'Jamais')),
      h('button', { class: 'rang bleu', onclick: () => sauvegarder().catch(() => annoncer('Sauvegarde impossible. Réessaie.')) }, 'Sauvegarder maintenant'),
      choisir('Restaurer une sauvegarde', '.zip,application/zip', restaurer)),
    h('p', { class: 'aide' }, 'Tes données sont seulement sur cet iPhone. Si tu supprimes l’app, elles disparaissent.'),
    h('h2', { class: 'groupe' }, 'Note de frais Excel'),
    h('section', { class: 'carte rangs' },
      h('div', { class: 'rang' }, h('span', {}, 'Modèle'), h('b', {}, etat.modele ? 'Importé' : 'À importer')),
      choisir(etat.modele ? 'Remplacer le modèle' : 'Importer le modèle (.xlsx)', '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', importerModele),
      texte('Début du nom de fichier', 'nomFichier', { placeholder: 'NDF', onchange: (e) => regler('nomFichier', e.target.value.replace(/[\\/:*?"<>|]/g, '').trim()) })),
    h('h2', { class: 'groupe' }, 'Véhicule'),
    h('section', { class: 'carte rangs' },
      h('label', { class: 'rang' }, h('span', {}, 'Taux par km (€)'), h('input', { inputmode: 'decimal', placeholder: 'À renseigner', enterkeyhint: 'done', value: r.taux ? (r.taux / 1000).toFixed(3).replace('.', ',') : '', onchange: enregistrerTaux })),
      texte('Immatriculation', 'immatriculation', { autocapitalize: 'characters' })),
    h('p', { class: 'aide' }, 'Un nouveau taux s’applique aux notes en cours. Les notes transmises gardent le leur.'),
    h('h2', { class: 'groupe' }, 'Trajets'),
    h('section', { class: 'carte lignes' }, ligne({ icone: 'maison', titre: 'Lieux et domicile', detail: `${etat.lieux.length} lieu${etat.lieux.length > 1 ? 'x' : ''}${domicile ? `, domicile : ${domicile.nom}` : ''}`, onclick: () => gererLieux(rafraichir) })),
    h('section', { class: 'carte rangs' },
      h('label', { class: 'rang' }, h('span', {}, 'Clé Google Maps'), h('input', { type: 'text', class: 'secret', value: r.cleGoogle ?? '', placeholder: 'Coller la clé', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', onchange: changerCle }))),
    h('p', { class: 'aide' }, 'Elle sert à chercher les adresses et calculer les km : tes recherches et tes trajets sont alors envoyés à Google. La clé reste sur cet iPhone et n’est pas dans la sauvegarde.'),
    h('h2', { class: 'groupe' }, 'Catégories'),
    h('section', { class: 'carte lignes' }, ligne({ icone: 'autre', titre: 'Gérer les catégories', detail: `${etat.categories.filter((c) => !c.archivee).length} actives`, onclick: () => gererCategories(rafraichir) })),
    h('h2', { class: 'groupe' }, 'App'),
    h('section', { class: 'carte rangs' },
      h('div', { class: 'rang' }, h('span', {}, 'Installée'), h('b', {}, installee() ? 'Oui' : 'Non')),
      h('div', { class: 'rang' }, h('span', {}, 'Stockage'), persistance),
      h('div', { class: 'rang' }, h('span', {}, 'Version'), h('b', {}, version))),
  ];
}

const entete = (titre, fermer) => h('header', { class: 'barre' }, h('span'), h('strong', {}, titre), h('button', { onclick: fermer }, 'Terminé'));

function gererLieux(apres) {
  const zone = h('div', { class: 'defile' });
  let aLier = null;
  const garder = async (lieux) => { await regler('lieux', lieux); dessiner(); };
  const dessiner = () => remplir(zone, 
    h('p', { class: 'aide' }, 'L’abréviation, si tu en mets une, remplace le nom sur la note.'),
    ...etat.lieux.map((l) => {
      const utilise = etat.journees.some((j) => j.etapes.includes(l.id));
      const maj = (plus) => garder(etat.lieux.map((x) => (x.id === l.id ? { ...x, ...plus } : x)));
      return h('section', { class: 'carte rangs' },
        h('label', { class: 'rang' }, h('span', {}, 'Nom'), h('input', { value: l.nom, onchange: (e) => (e.target.value.trim() ? maj({ nom: e.target.value.trim() }) : dessiner()) })),
        h('label', { class: 'rang' }, h('span', {}, 'Abréviation'), h('input', { value: l.abrege, placeholder: 'Facultatif', autocapitalize: 'characters', onchange: (e) => maj({ abrege: e.target.value.trim() }) })),
        etat.reglages.cleGoogle && h('button', { class: 'rang', onclick: () => { aLier = aLier === l.id ? null : l.id; dessiner(); } }, h('span', {}, 'Adresse'), h('b', { class: 'bleu' }, l.placeId ? 'Trouvée, changer' : 'À chercher')),
        aLier === l.id && h('div', { class: 'interieur' }, rechercheLieu({ lierA: l, choisi: async ({ placeId }) => { aLier = null; await garderLieu({ ...l, placeId }); dessiner(); } })),
        h('label', { class: 'rang' }, h('span', {}, 'Domicile'), h('input', { type: 'checkbox', class: 'bascule', checked: l.id === etat.reglages.domicileId, onchange: async (e) => { await regler('domicileId', e.target.checked ? l.id : null); dessiner(); } })),
        !utilise && h('button', { class: 'rang rouge', onclick: () => garder(etat.lieux.filter((x) => x.id !== l.id)) }, 'Supprimer'));
    }),
    rechercheLieu({ choisi: async (l) => { await garderLieu(l); dessiner(); } }));
  const fin = () => { fermer(); apres(); };
  const { fermer } = ouvrirFeuille(() => [entete('Lieux', () => fin()), zone], { surAnnulation: () => fin() });
  dessiner();
}

function gererCategories(apres) {
  const zone = h('div', { class: 'defile' });
  let ouverte = null;
  const garder = async (c) => { await regler('categories', c); dessiner(); };
  const dessiner = () => {
    const cs = etat.categories;
    const haut = zone.scrollTop;
    remplir(zone, 
      h('p', { class: 'aide' }, 'Les six premières s’affichent directement à la saisie.'),
      h('section', { class: 'carte lignes' }, cs.map((c, i) => {
        const maj = (plus) => garder(cs.map((x) => (x.id === c.id ? { ...x, ...plus } : x)));
        const deplacer = (n) => { const l = [...cs]; [l[i], l[i + n]] = [l[i + n], l[i]]; garder(l); };
        return h('div', { class: 'bloc' },
          h('div', { class: 'ligne' }, h('span', { class: 'pastille' }, icone(c.icone)),
            h('button', { class: 'corps', 'aria-expanded': String(ouverte === c.id), onclick: () => { ouverte = ouverte === c.id ? null : c.id; dessiner(); } }, h('span', { class: c.archivee ? 'pale' : '' }, c.nom), h('small', {}, c.archivee ? 'Archivée' : DESTINATIONS[c.destination])),
            h('button', { class: 'rond', 'aria-label': `Monter ${c.nom}`, disabled: i === 0, onclick: () => deplacer(-1) }, icone('haut')),
            h('button', { class: 'rond', 'aria-label': `Descendre ${c.nom}`, disabled: i === cs.length - 1, onclick: () => deplacer(1) }, icone('bas'))),
          ouverte === c.id && h('div', { class: 'rangs interieur' },
            h('label', { class: 'rang' }, h('span', {}, 'Nom'), h('input', { value: c.nom, onchange: (e) => (e.target.value.trim() ? maj({ nom: e.target.value.trim() }) : dessiner()) })),
            h('label', { class: 'rang' }, h('span', {}, 'Ligne Excel'), h('select', { value: c.destination, onchange: (e) => maj({ destination: e.target.value }) }, Object.entries(DESTINATIONS).map(([k, v]) => h('option', { value: k }, v)))),
            Object.entries(CHAMPS).map(([k, nom]) => h('label', { class: 'rang' }, h('span', {}, nom), h('select', { value: c.champs[k], onchange: (e) => maj({ champs: { ...c.champs, [k]: e.target.value } }) }, Object.entries(REGLES).map(([v, t]) => h('option', { value: v }, t))))),
            h('button', { class: 'rang bleu', onclick: () => maj({ archivee: !c.archivee }) }, c.archivee ? 'Remettre en service' : 'Archiver')));
      })),
      h('form', { class: 'ajout', onsubmit: (e) => {
        e.preventDefault();
        const nom = e.target.elements.nom.value.trim();
        if (!nom) return;
        ouverte = idNeuf();
        garder([...cs, { id: ouverte, nom, icone: 'autre', destination: 'autres', archivee: false, champs: { ...Object.fromEntries(Object.keys(CHAMPS).map((k) => [k, 'facultatif'])), convives: 'masque', nature: 'masque' } }]);
      } }, h('input', { name: 'nom', placeholder: 'Nouvelle catégorie', 'aria-label': 'Nouvelle catégorie', autocomplete: 'off' }), h('button', { class: 'btn second' }, 'Ajouter')));
    zone.scrollTop = haut;
  };
  const fin = () => { fermer(); apres(); };
  const { fermer } = ouvrirFeuille(() => [entete('Catégories', () => fin()), zone], { surAnnulation: () => fin() });
  dessiner();
}
