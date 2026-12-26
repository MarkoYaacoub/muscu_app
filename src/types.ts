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
  source: 'programme' | 'catalogue' | 'perso' | string;
}

/** Une semaine du planning d'un programme (importé, ou le planning par défaut de 12 semaines). */
export interface SemainePlan {
  bloc: number; // 0 = premier bloc
  nomBloc: string;
  decharge: boolean;
  rirComposes: string;
  rirIso: string;
  objectif: string;
}

export interface Programme {
  id: string;
  nom: string;
  nbSemaines: number;
  seancesParSemaine: number;
  dateDebut: string; // AAAA-MM-JJ
  statut: 'en_cours' | 'termine';
  seedVersion?: number; // version du programme pré-chargé dont il vient
  planning?: SemainePlan[]; // absent : planning par défaut (12 semaines, 3 blocs)
  importe?: boolean; // programme importé depuis un fichier Excel
}

export interface SeanceModele {
  id: string;
  programmeId: string;
  jour: number; // 1 = lundi … 7 = dimanche
  nom: string;
  /** Séance ciblée hors programme (« push », « bras »…) : jamais prévue dans la semaine, voir bonus.ts. */
  bonus?: string;
}

export interface BlocCible {
  /** Nombre total de séries (séries lourdes comprises). */
  series: number;
  /** Fourchette des séries de travail (avec une série lourde : celle des séries allégées). */
  repsMin: number;
  repsMax: number;
  /** Série(s) lourde(s) en tête, puis séries allégées : « 1×3-5 + 3×6-8 (-10 %) ». */
  lourde?: { series: number; repsMin: number; repsMax: number };
  /** Charge des séries allégées par rapport à la série lourde (0,9 = -10 %). */
  allegement?: number;
}

export interface LigneModele {
  id: string;
  seanceModeleId: string;
  exerciceId: string;
  ordre: number;
  /** Cible de chaque bloc du programme (3 pour le programme par défaut : Fondations, Volume, Intensification). */
  blocs: BlocCible[];
  /** cardio : les « reps » sont des minutes, sans charge. */
  unite: 'reps' | 'secondes' | 'cardio';
  cote?: string; // « par jambe »
  options?: string[]; // cardio : appareils au choix (vélo, elliptique…)
  /** Polyarticulaire ou isolation : décide du RIR visé (colonnes « RIR composés » / « RIR isolations »). Deviné d'après le nom s'il manque. */
  type?: 'compose' | 'isolation';
  reposSec: number;
  reposLabel: string;
  consigne: string;
  superset?: string; // lettre du groupe, les lignes d'un groupe s'enchaînent
}

export interface SeanceRealisee {
  id: string;
  programmeId: string;
  seanceModeleId: string;
  semaine: number;
  date: string; // AAAA-MM-JJ
  debutMs: number;
  dureeSec?: number;
  ordreSuivi: string[]; // ids des exercices, dans l'ordre réellement suivi
  statut: 'en_cours' | 'terminee' | 'sautee';
  /** Faite en plus de la semaine prévue : ne change pas l'avancement du programme. */
  bonus?: boolean;
}

export interface SerieRealisee {
  id: string;
  seanceRealiseeId: string;
  exerciceId: string; // exercice réellement fait
  exercicePrevuId?: string; // exercice prévu, si remplacé
  ligneId?: string; // ligne du programme à laquelle la série appartient
  appareil?: string; // cardio : appareil utilisé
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
  seanceRealiseeId?: string; // portée « séance seule »
  ligneId: string;
}

export interface Reglages {
  id: 'reglages';
  reposSec: number;
  pasCharge: number;
  /** Perf qui sert de base aux objectifs : le record toutes séances, ou la meilleure série de la dernière séance. */
  baseObjectif: 'record' | 'derniere';
  schemaVersion: number;
  chronoAuto: boolean;
  bip: boolean;
  rappelSauvegarde: boolean;
  bienvenueVue?: boolean;
  reglagesVersion?: number;
  derniereSauvegarde?: string; // AAAA-MM-JJ
}
