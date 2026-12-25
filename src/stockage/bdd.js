// Base locale de l'iPhone (IndexedDB). Rien ne sort de l'appareil.
const NOM = 'notes-de-frais';
export const TABLES = { frais: 'id', journees: 'date', notes: 'id', photos: 'id', reglages: 'cle' };

let connexion = null;
function ouvrir() {
  connexion ??= new Promise((ok, non) => {
    const r = indexedDB.open(NOM, 1);
    r.onupgradeneeded = () => {
      for (const [table, cle] of Object.entries(TABLES)) r.result.createObjectStore(table, { keyPath: cle });
    };
    r.onsuccess = () => {
      r.result.onclose = () => { connexion = null; };
      r.result.onversionchange = () => { r.result.close(); connexion = null; };
      ok(r.result);
    };
    r.onerror = () => { connexion = null; non(r.error); };
  });
  return connexion;
}

// action(tx) peut renvoyer une requête dont on récupère le résultat.
// La promesse n'aboutit qu'une fois l'écriture réellement terminée.
async function transaction(tables, mode, action, essai = 0) {
  try {
    const base = await ouvrir();
    return await new Promise((ok, non) => {
      const tx = base.transaction(tables, mode);
      const requete = action(tx);
      tx.oncomplete = () => ok(requete?.result);
      tx.onerror = tx.onabort = () => non(tx.error ?? new Error('Écriture interrompue.'));
    });
  } catch (e) {
    // iOS coupe parfois la connexion quand l'app reste en arrière-plan : on rouvre une fois.
    if (essai || !['InvalidStateError', 'UnknownError'].includes(e?.name)) throw e;
    connexion = null;
    return transaction(tables, mode, action, 1);
  }
}

export const toutLire = (table) => transaction([table], 'readonly', (tx) => tx.objectStore(table).getAll());
export const lire = (table, cle) => transaction([table], 'readonly', (tx) => tx.objectStore(table).get(cle));

// ecrire([['frais', objet], ...], [['photos', id], ...]) : tout réussit ou rien n'est modifié.
export const ecrire = (ajouts, suppressions = []) =>
  transaction(Object.keys(TABLES), 'readwrite', (tx) => {
    for (const [table, objet] of ajouts) tx.objectStore(table).put(objet);
    for (const [table, cle] of suppressions) tx.objectStore(table).delete(cle);
  });

export const toutExporter = async () =>
  Object.fromEntries(await Promise.all(Object.keys(TABLES).map(async (t) => [t, await toutLire(t)])));

export const toutRemplacer = (donnees) =>
  transaction(Object.keys(TABLES), 'readwrite', (tx) => {
    for (const table of Object.keys(TABLES)) {
      tx.objectStore(table).clear();
      for (const objet of donnees[table]) tx.objectStore(table).put(objet);
    }
  });
