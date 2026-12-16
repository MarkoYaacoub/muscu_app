// Modèle de données (voir le plan technique, section « Modèle de données »).
// Chaque série est rangée sous l'exercice réellement fait, pas sous le programme.

export interface Exercice {
  id: string;
  nom: string;
  muscleCible: string;
  musclesSecondaires: string[];
  materiel: string;
  visuel?: string;
  etapes: string[];
  source: string;
}

export interface Programme {
  id: string;
  nom: string;
  nbSemaines: number;
  seancesParSemaine: number;
  dateDebut: string; // AAAA-MM-JJ
  statut: 'en_cours' | 'termine';
}

export interface SeanceModele {
  id: string;
  programmeId: string;
  jour: number; // 1 = lundi … 7 = dimanche
  nom: string;
}

export interface LigneModele {
  id: string;
  seanceModeleId: string;
  exerciceId: string;
  ordre: number;
  seriesCibles: number;
  repsCibles: number;
}

export interface SeanceRealisee {
  id: string;
  programmeId: string;
  seanceModeleId: string;
  semaine: number;
  date: string; // AAAA-MM-JJ
  dureeSec?: number;
  ordreSuivi: string[]; // ids des exercices, dans l'ordre réellement suivi
  statut: 'en_cours' | 'terminee';
}

export interface SerieRealisee {
  id: string;
  seanceRealiseeId: string;
  exerciceId: string; // exercice réellement fait
  exercicePrevuId?: string; // exercice prévu, si remplacé
  numero: number;
  charge: number; // kg
  reps: number;
  rpe: number; // 1 à 10
  horodatage: number; // ms depuis 1970
}

export interface Remplacement {
  id: string;
  exerciceOrigineId: string;
  exerciceRemplacantId: string;
  portee: 'seance' | 'programme';
  programmeId?: string;
}

export interface Reglages {
  id: 'reglages';
  reposSec: number;
  pasCharge: number;
  schemaVersion: number;
  derniereSauvegarde?: string;
}
