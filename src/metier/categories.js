// Champs possibles d'un frais, et catégories fournies au premier lancement.
export const CHAMPS = {
  convives: 'Convives', client: 'Client ou société', nature: 'Nature du frais', fournisseur: 'Fournisseur',
  motif: 'Motif', paiement: 'Moyen de paiement', commentaire: 'Commentaire',
};
export const REGLES = { masque: 'Masqué', facultatif: 'Facultatif', obligatoire: 'Obligatoire' };

// Lignes de l'Excel où une catégorie peut être reportée (clés de correspondance.js).
export const DESTINATIONS = {
  hotelRestaurant: 'Hôtels, restaurants', lavage: 'Lavage voiture', train: 'Train', avion: 'Avion',
  location: 'Voiture de location', parkingPeage: 'Parking et péages', invites: 'Invités',
  telephone: 'Téléphone', autres: 'Autres',
};

const cat = (id, nom, icone, destination, champs = {}) => ({
  id, nom, icone, destination, archivee: false,
  champs: { convives: 'masque', client: 'masque', nature: 'masque', fournisseur: 'facultatif', motif: 'facultatif', paiement: 'facultatif', commentaire: 'facultatif', ...champs },
});

export const categoriesDeDepart = () => [
  cat('parking', 'Parking', 'parking', 'parkingPeage'),
  cat('peage', 'Péage', 'peage', 'parkingPeage'),
  cat('repas', 'Repas', 'repas', 'hotelRestaurant'),
  cat('invitation', 'Invitation', 'invitation', 'invites', { convives: 'obligatoire', client: 'facultatif' }),
  cat('hotel', 'Hôtel', 'hotel', 'hotelRestaurant'),
  cat('lavage', 'Lavage', 'lavage', 'lavage'),
  cat('train', 'Train', 'train', 'train'),
  cat('avion', 'Avion', 'avion', 'avion'),
  cat('location', 'Location', 'voiture', 'location'),
  cat('taxi', 'Taxi, bus', 'taxi', 'autres'),
  cat('telephone', 'Téléphone', 'telephone', 'telephone'),
  cat('autre', 'Autre', 'autre', 'autres', { nature: 'obligatoire' }),
];
