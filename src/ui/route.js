// La carte routière : fond de carte, route de la semaine, et petite voiture à la place d'aujourd'hui.
// Le dessin est un décor : il montre l'avancement de la semaine, pas la géographie réelle.
import { h, icone } from './dom.js';
import { animer, calme } from './mouvement.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (balise, attributs = {}, ...enfants) => {
  const e = document.createElementNS(NS, balise);
  for (const [k, v] of Object.entries(attributs)) e.setAttribute(k, v);
  e.append(...enfants);
  return e;
};
const LARGEUR = 390, HAUTEUR = 520;

const relief = () => [
  ...['M-20 90C60 60 90 150 40 210S-10 300-30 280z', 'M410 230C330 220 280 270 310 330s70 60 110 40z', 'M-10 440c60-40 110-10 120 40s-60 80-130 60z'].map((d) => s('path', { d, class: 'foret' })),
  s('path', { d: 'M410 60C330 90 300 60 250 110S230 190 150 200 60 280 70 340 10 420-20 430', class: 'riviere' }),
  ...['bord', 'fond'].map((c) => s('path', { d: 'M-10 176L190 152 300 56 312-10M190 152L400 190M60 540L190 420 400 400', class: `petite-route ${c}` })),
];
export const fondDeCarte = () => s('svg', { class: 'plan', viewBox: `0 0 ${LARGEUR} 260`, preserveAspectRatio: 'xMidYMin slice', 'aria-hidden': 'true' }, ...relief(),
  ...['bord', 'fond'].map((c) => s('path', { d: 'M-20 214C70 250 90 130 195 156S320 230 410 194', class: `voie ${c}` })));

// jours : [{ nom, montant, alerte, vide, aujourdhui, futur, ouvrir }]. anime : trace la route sous nos yeux.
export function carteSemaine(jours, anime) {
  const haut = 172, pas = Math.min(62, 252 / (jours.length - 1));
  const points = jours.map((_, i) => [i % 2 ? 306 : 58, haut + i * pas]);
  const morceaux = points.map(([x, y], i) => {
    if (!i) return `M-20 ${y - 34}C30 ${y - 44} ${x} ${y - 40} ${x} ${y}`;
    const [a, b] = points[i - 1];
    return `C${a} ${b + 46} ${x} ${y - 46} ${x} ${y}`;
  });
  const ici = jours.findIndex((j) => j.aujourdhui);
  const faits = ici < 0 ? jours.length : ici + 1;
  const [fx, fy] = points[faits - 1], [dx, dy] = points.at(-1);
  const faite = morceaux.slice(0, faits).join('');
  const suite = `M${fx} ${fy}${morceaux.slice(faits).join('')}C${dx} ${dy + 46} 200 ${HAUTEUR - 30} 410 ${HAUTEUR}`;
  const traces = ['bord', 'fond'].map((c) => s('path', { d: faite, class: `voie ${c}` }));
  const arrets = points.map(([cx, cy], i) => s('circle', { cx, cy, r: jours[i].vide ? 6 : 11, class: `arret${jours[i].alerte ? ' alerte' : ''}${jours[i].vide ? ' vide' : ''}` }));
  const voiture = s('g', { class: 'voiture', transform: `translate(${fx} ${fy})` }, s('circle', { r: 18 }),
    s('use', { href: '#voiture', x: -12, y: -12, width: 24, height: 24 }));
  const etiquettes = jours.map((j, i) => {
    if (j.vide) return null;
    const b = h('button', { class: `etiquette${j.alerte ? ' alerte' : ''}${i % 2 ? ' a-droite' : ''}`, onclick: j.ouvrir },
      h('small', {}, j.alerte && icone('alerte'), j.alerte ? `${j.nom}, à compléter` : j.nom), h('b', {}, j.montant));
    b.style.top = `${((points[i][1] + 19) / HAUTEUR) * 100}%`;
    return b;
  });
  const plan = s('svg', { class: 'plan', viewBox: `0 0 ${LARGEUR} ${HAUTEUR}`, 'aria-hidden': 'true' }, ...relief(),
    s('path', { d: suite, class: 'voie-a-venir' }), ...traces, ...arrets, voiture);
  const carte = h('div', { class: 'carte-semaine' }, plan, etiquettes);

  if (anime && !calme()) {
    let longueur, seuils;
    animer(carte, 1100, (p) => {
      if (!longueur) {
        longueur = traces[0].getTotalLength();
        const mesure = s('path');
        seuils = points.map((_, i) => { mesure.setAttribute('d', morceaux.slice(0, i + 1).join('')); return i < faits ? mesure.getTotalLength() / longueur : 0; });
      }
      const fini = p === 1, { x, y } = traces[0].getPointAtLength(longueur * p);
      traces.forEach((t) => { t.style.strokeDasharray = fini ? '' : `${longueur * p} ${longueur * 2}`; });
      voiture.setAttribute('transform', fini ? `translate(${fx} ${fy})` : `translate(${x} ${y})`);
      points.forEach((_, i) => {
        const cache = !fini && p < seuils[i] - 0.02;
        arrets[i].classList.toggle('attend', cache);
        etiquettes[i]?.classList.toggle('attend', cache);
      });
    });
  }
  return carte;
}

// Écran Semaine : relie les ronds des jours, dont la hauteur dépend du contenu.
export function relierJours(liste, anime) {
  const plan = s('svg', { class: 'ruban', 'aria-hidden': 'true' });
  let premier = true;
  const tracer = () => {
    const bornes = [...liste.querySelectorAll('.borne')];
    if (!bornes.length || !liste.isConnected) return;
    const points = bornes.map((b) => [b.parentElement.offsetLeft + b.offsetLeft + b.offsetWidth / 2, b.parentElement.offsetTop + b.offsetTop + b.offsetHeight / 2]);
    const faits = bornes.filter((b) => !b.parentElement.classList.contains('futur')).length;
    const bas = liste.offsetHeight;
    const morceau = ([a, b], [x, y]) => { const m = (b + y) / 2; return `C${a} ${m} ${x} ${m} ${x} ${y}`; };
    const chemin = (liste_) => liste_.slice(1).map((p, i) => morceau(liste_[i], p)).join('');
    const entree = [-20, 6], sortie = [-20, bas - 4];
    const passes = [entree, ...points.slice(0, faits)], reste = [points[faits - 1] ?? entree, ...points.slice(faits), sortie];
    const debut = (p) => `M${p[0]} ${p[1]}`;
    plan.setAttribute('viewBox', `0 0 100 ${bas}`);
    plan.setAttribute('height', bas);
    plan.replaceChildren(
      s('path', { d: debut(reste[0]) + chemin(reste), class: 'voie-a-venir' }),
      ...(faits ? ['bord', 'fond'].map((c) => s('path', { d: debut(entree) + chemin(passes), class: `voie ${c}${anime && premier ? ' trace' : ''}`, pathLength: 1 })) : []));
    premier = false;
  };
  liste.prepend(plan);
  new ResizeObserver(tracer).observe(liste);
  return liste;
}

// Où en est une note : une petite route à quatre arrêts.
export function avancement(etapes, atteinte) {
  const rail = h('i', { class: 'fait' });
  rail.style.width = `${(atteinte / (etapes.length - 1)) * 100}%`;
  return h('div', { class: 'avancement', role: 'img', 'aria-label': `Étape atteinte : ${etapes[atteinte]}` },
    h('div', { class: 'rail' }, rail),
    etapes.map((e, i) => h('span', { class: i <= atteinte ? 'fait' : '' }, h('i', {}, i <= atteinte && icone('coche')), e)));
}
