"""Construit src/data/catalogue.json à partir de :
- hasaneyldrm/exercises-dataset (données MIT : muscles, matériel, consignes en français), sans ses médias (© Gym visual) ;
- yuhonas/free-exercise-db (domaine public) pour les images de démonstration.
Usage : python3 scripts/build_catalogue.py <chemin hasan> <chemin fedb>"""
import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from catalogue_fr import traduire

HASAN, FEDB = sys.argv[1], sys.argv[2]
EQ = {'dumbbell':'Haltères','cable':'Poulie','barbell':'Barre','olympic barbell':'Barre','leverage machine':'Machine','sled machine':'Machine',
      'assisted':'Machine','smith machine':'Smith','ez barbell':'Barre EZ','body weight':'Poids du corps','weighted':'Lesté','kettlebell':'Kettlebell',
      'rope':'Poulie','trap bar':'Trap bar'}
CIBLE = {'abs':'Abdos','pectorals':'Pecs','biceps':'Biceps','glutes':'Fessiers','delts':'Épaules','triceps':'Triceps','upper back':'Dos','lats':'Dos',
         'calves':'Mollets','quads':'Quadriceps','forearms':'Avant-bras','hamstrings':'Ischios','spine':'Lombaires','traps':'Trapèzes',
         'adductors':'Adducteurs','abductors':'Fessiers','serratus anterior':'Abdos','levator scapulae':'Trapèzes'}
SECOND = {'shoulders':'Épaules','deltoids':'Épaules','rear deltoids':'Épaules','rotator cuff':'Épaules','hamstrings':'Ischios','forearms':'Avant-bras',
          'wrists':'Avant-bras','wrist flexors':'Avant-bras','wrist extensors':'Avant-bras','grip muscles':'Avant-bras','hands':'Avant-bras','triceps':'Triceps',
          'biceps':'Biceps','brachialis':'Biceps','quadriceps':'Quadriceps','calves':'Mollets','soleus':'Mollets','glutes':'Fessiers','core':'Abdos',
          'abdominals':'Abdos','lower abs':'Abdos','chest':'Pecs','upper chest':'Pecs','obliques':'Obliques','lower back':'Lombaires','rhomboids':'Dos',
          'upper back':'Dos','back':'Dos','latissimus dorsi':'Dos','lats':'Dos','trapezius':'Trapèzes','traps':'Trapèzes','inner thighs':'Adducteurs','groin':'Adducteurs'}

# Exercices du programme : (id du catalogue, image) choisis à la main.
PROGRAMME = {
 'ex-developpe-epaules-halteres': ('0405', 'Dumbbell_Shoulder_Press'), 'ex-rowing-appuye-sur-banc-incline': ('0327', 'Dumbbell_Incline_Row'),
 'ex-tirage-vertical-poulie-haute': ('0198', 'Wide-Grip_Lat_Pulldown'), 'ex-elevations-laterales-poulie-1-bras': ('0192', 'Cable_Seated_Lateral_Raise'),
 'ex-oiseau-inverse': ('0215', 'Cable_Rear_Delt_Fly'), 'ex-curl-incline-halteres': ('0318', 'Incline_Dumbbell_Curl'),
 'ex-extension-triceps-poulie-haute': ('0194', 'Cable_Rope_Overhead_Triceps_Extension'), 'ex-squat-barre': ('0043', 'Barbell_Full_Squat'),
 'ex-presse-a-cuisses': ('0739', 'Leg_Press'), 'ex-leg-extension': ('0585', 'Leg_Extensions'), 'ex-leg-curl-assis': ('0599', 'Seated_Leg_Curl'),
 'ex-mollets-debout': ('0605', 'Standing_Calf_Raises'), 'ex-elevations-laterales-assis': ('0396', 'Seated_Side_Lateral_Raise'),
 'ex-abdos-crunch-poulie-ou-releve-de-jambes': ('0175', 'Cable_Crunch'), 'ex-developpe-couche-barre': ('0025', 'Barbell_Bench_Press_-_Medium_Grip'),
 'ex-developpe-incline-halteres': ('0314', 'Incline_Dumbbell_Press'), 'ex-ecarte-poulie-ou-pec-deck': ('0179', 'Low_Cable_Crossover'),
 'ex-elevations-laterales-halteres': ('0334', 'Side_Lateral_Raise'), 'ex-face-pull': ('0203', 'Face_Pull'),
 'ex-rowing-barre-t': ('0606', 'T-Bar_Row_with_Handle'), 'ex-pull-over-poulie-haute': ('0237', 'Rope_Straight-Arm_Pulldown'),
 'ex-barre-au-front': ('0060', 'EZ-Bar_Skullcrusher'), 'ex-curl-pupitre-ou-curl-marteau': ('0070', 'Preacher_Curl'),
 'ex-souleve-de-terre-roumain': ('0085', 'Romanian_Deadlift'), 'ex-hack-squat': ('0743', 'Hack_Squat'), 'ex-hip-thrust': ('1409', 'Barbell_Hip_Thrust'),
 'ex-leg-curl-allonge': ('0586', 'Lying_Leg_Curls'), 'ex-fentes-bulgares': ('0410', 'Split_Squat_with_Dumbbells'),
 'ex-mollets-assis': ('0594', 'Seated_Calf_Raise'), 'ex-abdos-gainage-leste-ou-ab-wheel': ('2135', 'Plank'),
 # Programme retravaillé (décembre 2026) : toutes les portions des bras, des épaules et des trapèzes.
 'ex-curl-marteau-corde-ou-halteres': ('0165', 'Cable_Hammer_Curls_-_Rope_Attachment'),
 'ex-pushdown-triceps-corde-ou-barre-v': ('0200', 'Triceps_Pushdown_-_Rope_Attachment'),
 'ex-oiseau-penche-halteres-ou-poulies': ('0380', 'Seated_Bent-Over_Rear_Delt_Raise'),
 'ex-haussements-d-epaules': ('0406', 'Dumbbell_Shrug'),
 'ex-curl-pupitre-barre-ez': ('0070', 'Preacher_Curl'),
 'ex-pushdown-prise-inversee': ('0207', 'Reverse_Grip_Triceps_Pushdown'),
 'ex-curl-poulie-derriere-le-corps': ('0190', 'Standing_One-Arm_Cable_Curl'),
 # Version avec cardio (décembre 2026)
 'ex-pallof-press-a-la-poulie': ('0979', 'Pallof_Press'),
}
QUADS = ('Squat', 'Hack squat', 'Presse', 'Fente', 'Leg extension', 'Step-up', 'Goblet', 'Box squat', 'Sissy')
ISCHIOS = ('Soulevé de terre roumain', 'Soulevé de terre jambes tendues', 'Good morning', 'Leg curl')

hasan = json.load(open(os.path.join(HASAN, 'data/exercises.json')))
fedb = json.load(open(os.path.join(FEDB, 'dist/exercises.json')))

# Images : on relie les deux bases par le nom traduit en français.
images = {}
for f in fedb:
    if f.get('category') not in ('strength', 'powerlifting') or len(f.get('images', [])) < 2:
        continue
    fr, _ = traduire(f['name'])
    if fr and fr not in images:
        images[fr] = f['id']

catalogue, vus = [], set()
for x in hasan:
    if x['equipment'] not in EQ or x['category'] in ('cardio', 'neck') or x['target'] not in CIBLE:
        continue
    etapes = (x.get('instruction_steps') or {}).get('fr')
    if not etapes:
        continue
    nom, _ = traduire(x['name'])
    if not nom or nom in vus:
        continue
    vus.add(nom)
    muscle = CIBLE[x['target']]
    if muscle in ('Fessiers', 'Ischios', 'Quadriceps') and nom.startswith(QUADS):
        muscle = 'Quadriceps'
    elif muscle in ('Fessiers', 'Quadriceps') and nom.startswith(ISCHIOS):
        muscle = 'Ischios'
    secondaires = []
    if CIBLE[x['target']] != muscle:
        secondaires.append(CIBLE[x['target']])
    for m in x.get('secondary_muscles') or []:
        g = SECOND.get(m)
        if g and g != muscle and g not in secondaires:
            secondaires.append(g)
    e = {'id': 'h' + x['id'], 'nom': nom, 'muscle': muscle, 'secondaires': secondaires, 'materiel': EQ[x['equipment']], 'etapes': etapes}
    if nom in images:
        e['image'] = images[nom]
    catalogue.append(e)

catalogue.sort(key=lambda e: (e['muscle'], e['nom']))

# Enrichissement des exercices du programme (consignes FR, muscles secondaires, matériel, image).
par_id = {x['id']: x for x in hasan}
enrichi = {}
for ex_id, (hid, img) in PROGRAMME.items():
    x = par_id[hid]
    sec = []
    for m in [CIBLE.get(x['target'])] + [SECOND.get(m) for m in x.get('secondary_muscles') or []]:
        if m and m not in sec:
            sec.append(m)
    enrichi[ex_id] = {'source': 'h' + hid, 'secondaires': sec, 'materiel': EQ.get(x['equipment'], ''), 'etapes': x['instruction_steps']['fr'], 'image': img}

out = sys.argv[3]
json.dump(catalogue, open(os.path.join(out, 'catalogue.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(enrichi, open(os.path.join(out, 'programme-media.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
images = sorted({e['image'] for e in catalogue if 'image' in e} | {v['image'] for v in enrichi.values()})
open(os.path.join(out, 'images.txt'), 'w').write('\n'.join(images) + '\n')
print(len(catalogue), 'exercices au catalogue,', len(images), 'images à copier')
