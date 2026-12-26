# 1more

1more (anciennement Muscu) : app personnelle de suivi de musculation, en PWA pour iPhone (installable depuis Safari, fonctionne hors ligne).
Les données restent sur le téléphone (IndexedDB) ; sauvegarde JSON et export Excel depuis l'app.

## Développement

```bash
npm ci
npm run dev      # serveur local
npm test         # tests unitaires (Vitest)
npm run build    # vérification des types + build de production dans dist/
```

Chaque push sur `main` lance les tests, le build et la publication sur GitHub Pages (`.github/workflows/deploy.yml`).

## Importer un programme

Onglet Programme > Importer un programme Excel. Format (celui du modèle téléchargeable depuis l'app) :
un onglet par séance avec une ligne d'en-tête « Exercice | Bloc 1 | Bloc 2… | Repos | Consignes »
(+ « Muscle » et « Superset » facultatifs), et un onglet « Planning » facultatif
(« Semaine | Bloc | Type | RIR composés | RIR isolations | Objectif »). Code : `src/importProgramme.ts`, `src/importer.ts`.

Pour convertir un programme existant (photo, PDF, autre tableur), le bouton « Copier la consigne pour une IA » (et l'onglet « Pour une IA » du modèle) donne un texte à coller dans une IA avec le programme ; elle renvoie un fichier au bon format. Le texte et son exemple sont dans `src/consigneIA.ts`, l'exemple est vérifié par un test.

Cardio : une durée en minutes dans les blocs (« 15 min », « 25-30 min », « 6×1 min ») fait de la ligne un exercice
cardio ; les appareils au choix se notent après deux-points (« Cardio facile : vélo, elliptique ou marche inclinée »).
Dans l'app, une ligne cardio se saisit en minutes + effort /10, avec l'appareil et un chrono, sans charge ni repos.

## Organisation

- `src/screens` : les écrans (accueil, séance, fiche exercice, progression, programme, réglages).
- `src/repo.ts`, `src/edition.ts` : lecture et écriture des données (Dexie).
- `src/stats.ts` : statistiques (1RM estimé, records, plateau), fonctions pures.
- `src/progression.ts` : objectifs de la prochaine séance. Base : la meilleure perf connue de l'exercice, RIR compris (toutes séances,
  ou la dernière selon les réglages). Toutes les séries visent un cran au-dessus, au RIR de la semaine, dans la fourchette de reps ;
  décharge à -10 % au moins, série lourde + séries à -10 % au bloc 3.
- `src/exportExcel.ts`, `src/sauvegarde.ts` : export .xlsx et sauvegarde JSON.
- `src/bonus.ts` : séances bonus (push, pull, bras, pecs, dos, épaules, dos épaules), ajoutées à chaque programme et modifiables. Une séance `bonus`
  ne change pas l'avancement de la semaine, mais ses séries comptent dans l'historique, les objectifs et les records.
- `src/seed.ts` : le programme Upper/Lower 12 semaines pré-chargé.
- `scripts/build_catalogue.py` : génère `public/data/catalogue.json` et `src/data/programme-media.json`.

## Sources et licences

- Catalogue d'exercices (noms traduits, muscles, matériel, consignes en français) : données de
  [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset), licence MIT
  (`public/data/LICENCE-catalogue.txt`). Les médias de ce dépôt (© Gym visual) ne sont pas utilisés.
- Images de démonstration : [free-exercise-db](https://github.com/yuhonas/free-exercise-db), domaine public (Unlicense).
