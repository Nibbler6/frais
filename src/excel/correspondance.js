// Où va chaque donnée dans le modèle Excel.
// Si l'entreprise change son modèle, c'est ce fichier qu'on adapte, et lui seul.

const ligne = (debut, fin, numero) => {
  const cases = [];
  for (let c = debut.charCodeAt(0); c <= fin.charCodeAt(0); c++) cases.push(String.fromCharCode(c) + numero);
  return cases;
};

export const correspondance = {
  annee: 'C4',
  semaine: 'E4',
  // Du lundi au vendredi
  trajets: ['B6', 'B7', 'B8', 'B9', 'B10'],
  km: ['F6', 'F7', 'F8', 'F9', 'F10'],
  vehiculePersonnel: 'B18',
  immatriculation: 'D18',
  taux: 'E19',
  natureAutres: 'B38',

  // Une case par ticket, remplies dans cet ordre
  montants: {
    hotelRestaurant: [...ligne('B', 'E', 15), ...ligne('A', 'E', 16), ...ligne('A', 'E', 17)],
    lavage: ligne('B', 'E', 21),
    train: ['C23'],
    avion: ['E23'],
    location: ['D24'],
    parkingPeage: [...ligne('B', 'E', 26), ...ligne('A', 'E', 27)],
    invites: [...ligne('B', 'E', 32), ...ligne('A', 'E', 33)],
    telephone: ligne('B', 'E', 37),
    autres: [...ligne('C', 'E', 38), ...ligne('A', 'E', 39)],
  },

  total: 'F46',

  // Contrôles faits avant de remplir : si un seul échoue, le modèle a changé.
  libelles: {
    B2: 'NOTE DE FRAIS DE', B4: 'Année', D4: 'Semaine', F5: 'Km effectués',
    A6: 'Lundi', A7: 'Mardi', A8: 'Mercredi', A9: 'Jeudi', A10: 'Vendredi',
    A15: 'Hôtels -Restaurants', A18: 'Véhicule personnel', C18: 'N° imma',
    A19: 'Frais kilométriques', A21: 'Lavage voiture', B23: 'Train', D23: 'Avion',
    B24: 'Voiture de location', A26: 'Parking et péages', A32: 'Invités',
    A37: 'Téléphone', A38: 'Autres (à préciser: papeterie…)',
    D44: 'AVANCE SUR FRAIS', C46: 'TOTAL GENERAL A PAYER',
  },
  formules: {
    F11: 'SUM(F6:F10)',
    F15: 'SUM(B15:E16,A16,A17:E17)',
    B19: 'F11',
    F19: 'B19*E19',
    F21: 'SUM(B21:E21)',
    F23: 'SUM(C23,E23,D24)',
    F26: 'SUM(B26:E27,A27)',
    F28: 'SUM(F15:F27)',
    F32: 'SUM(B32:E32,A33:E33)',
    F34: 'SUM(F31:F32)',
    F37: 'SUM(B37:E37)',
    F38: 'SUM(C38:E38,A39:E39)',
    F40: 'SUM(F37:F38)',
    F42: 'SUM(F28,F34,F40)',
    F46: 'SUM(F42,-F44)',
  },
};
