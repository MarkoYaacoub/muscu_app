"""Traduction des noms d'exercices (anglais -> français) par glossaire.
Un nom n'est gardé que si tous ses mots sont reconnus : pas de mélange de langues."""
import re

NOISE = {'hands','full','on','with','the','to','and','of','a','male','female','v','2','3','4','exercise','pov','version','in','from','for','bench'}
# (phrase, type, libellé). Types : core, adj (incliné/décliné), eq (matériel), pos, ext (prise, côté)
PHRASES = [
 # --- mouvements (le plus long d'abord) ---
 ('incline bench press','core','Développé incliné'),('decline bench press','core','Développé décliné'),
 ('push up','core','Pompes'),('pull up','core','Tractions'),('chin up','core','Tractions supination'),('sit up','core','Relevé de buste'),('step up','core','Step-up'),
 ('chest dip','core','Dips pecs'),('triceps dip','core','Dips triceps'),('bench dip','core','Dips sur banc'),('triceps press','core','Développé triceps'),
 ('calf press','core','Mollets à la presse'),('donkey calf raise','core','Mollets donkey'),('rear delt row','core','Rowing deltoïdes postérieurs'),
 ('bench press','core','Développé couché'),('chest press','core','Développé machine'),('shoulder press','core','Développé épaules'),
 ('military press','core','Développé militaire'),('overhead press','core','Développé épaules'),('arnold press','core','Développé Arnold'),
 ('floor press','core','Développé au sol'),('leg press','core','Presse à cuisses'),('landmine press','core','Landmine press'),
 ('jm press','core','JM press'),('push press','core','Push press'),('press','core','Développé'),
 ('hammer curl','core','Curl marteau'),('preacher curl','core','Curl pupitre'),('concentration curl','core','Curl concentré'),
 ('spider curl','core','Curl spider'),('zottman curl','core','Curl Zottman'),('drag curl','core','Drag curl'),('leg curl','core','Leg curl'),
 ('lying leg curl','core','Leg curl allongé'),('seated leg curl','core','Leg curl assis'),('wrist curl','core','Curl poignets'),
 ('reverse wrist curl','core','Curl poignets inversé'),('reverse curl','core','Curl inversé'),('biceps curl','core','Curl biceps'),
 ('bicep curl','core','Curl biceps'),('curls','core','Curl'),('curl','core','Curl'),
 ('side lateral raise','core','Élévations latérales'),('lateral raise','core','Élévations latérales'),('front raise','core','Élévations frontales'),
 ('rear delt raise','core','Élévations postérieures'),('rear lateral raise','core','Élévations postérieures'),('calf raise','core','Mollets'),
 ('leg raise','core','Relevé de jambes'),('knee raise','core','Relevé de genoux'),('raises','core','Élévations'),('raise','core','Élévations'),
 ('upright row','core','Rowing menton'),('bent over row','core','Rowing penché'),('bent-over row','core','Rowing penché'),('inverted row','core','Rowing inversé'),
 ('t-bar row','core','Rowing barre T'),('pendlay row','core','Rowing Pendlay'),('seated row','core','Rowing assis'),('row','core','Rowing'),
 ('rear delt fly','core','Oiseau'),('reverse fly','core','Oiseau'),('rear fly','core','Oiseau'),('cross-over','core','Écarté vis-à-vis'),
 ('crossover','core','Écarté vis-à-vis'),('flyes','core','Écarté'),('fly','core','Écarté'),
 ('triceps extension','core','Extension triceps'),('tricep extension','core','Extension triceps'),('leg extension','core','Leg extension'),
 ('back extension','core','Extension lombaires'),('hip extension','core','Extension de hanche'),('extension','core','Extension'),
 ('triceps pushdown','core','Pushdown triceps'),('tricep pushdown','core','Pushdown triceps'),('pushdown','core','Pushdown triceps'),
 ('triceps kickback','core','Kickback triceps'),('kickback','core','Kickback'),('skull crusher','core','Barre au front'),('skullcrusher','core','Barre au front'),
 ('lat pulldown','core','Tirage vertical'),('straight arm pulldown','core','Tirage bras tendus'),('pulldown','core','Tirage vertical'),
 ('pull-up','core','Tractions'),('pull-ups','core','Tractions'),('chin-up','core','Tractions supination'),('chin-ups','core','Tractions supination'),
 ('pullover','core','Pull-over'),('face pull','core','Face pull'),
 ('front squat','core','Squat avant'),('hack squat','core','Hack squat'),('goblet squat','core','Goblet squat'),('sumo squat','core','Squat sumo'),
 ('bulgarian split squat','core','Fentes bulgares'),('split squat','core','Fente statique'),('box squat','core','Box squat'),('sissy squat','core','Sissy squat'),
 ('pistol squat','core','Squat pistol'),('zercher squat','core','Squat Zercher'),('full squat','core','Squat complet'),('squat','core','Squat'),
 ('walking lunge','core','Fentes marchées'),('reverse lunge','core','Fente arrière'),('lunge','core','Fentes'),('step-up','core','Step-up'),
 ('romanian deadlift','core','Soulevé de terre roumain'),('stiff leg deadlift','core','Soulevé de terre jambes tendues'),('sumo deadlift','core','Soulevé de terre sumo'),
 ('deadlift','core','Soulevé de terre'),('good morning','core','Good morning'),
 ('hip thrust','core','Hip thrust'),('glute bridge','core','Pont fessier'),('bridge','core','Pont fessier'),('hip abduction','core','Abduction de hanche'),
 ('abduction','core','Abduction de hanche'),('hip adduction','core','Adduction'),('adduction','core','Adduction'),
 ('shrug','core','Shrug'),('dips','core','Dips'),('dip','core','Dips'),('push-up','core','Pompes'),('crunch','core','Crunch'),('sit-up','core','Relevé de buste'),
 ('plank','core','Gainage'),('russian twist','core','Russian twist'),('twist','core','Rotation du buste'),('rollerout','core','Roue abdominale'),
 ('hyperextension','core','Hyperextension'),('swing','core','Swing'),
 # --- ajustements du mouvement ---
 ('incline','adj','incliné'),('decline','adj','décliné'),
 # --- matériel ---
 ('ez barbell','eq','barre EZ'),('ez-barbell','eq','barre EZ'),('ez bar','eq','barre EZ'),('ez-bar','eq','barre EZ'),('sz-bar','eq','barre EZ'),('ez','eq','barre EZ'),
 ('olympic barbell','eq','barre'),('barbell','eq','barre'),('dumbbells','eq','haltères'),('dumbbell','eq','haltères'),('cable','eq','poulie'),
 ('lever','eq','machine'),('machine','eq','machine'),('smith','eq','Smith'),('kettlebell','eq','kettlebell'),('weighted','eq','lesté'),('sled','eq','machine'),
 ('assisted','eq','assisté'),('rope','eq','corde'),('v-bar','eq','poignée V'),('trap bar','eq','trap bar'),('bodyweight','eq',''),('body weight','eq',''),
 # --- position ---
 ('seated','pos','assis'),('standing','pos','debout'),('lying','pos','allongé'),('kneeling','pos','à genoux'),('prone','pos','allongé sur le ventre'),
 ('bent over','pos','penché'),('bent-over','pos','penché'),('hanging','pos','suspendu'),('floor','pos','au sol'),('overhead','pos','au-dessus de la tête'),
 ('behind head','pos','derrière la nuque'),('behind the neck','pos','derrière la nuque'),('high','pos','poulie haute'),('low','pos','poulie basse'),
 ('45','pos','45°'),('flat','pos','banc plat'),('chest supported','pos','appui poitrine'),('side','pos','sur le côté'),('front','pos','avant'),('rear','pos','arrière'),
 # --- prise et côté ---
 ('close-grip','ext','prise serrée'),('close grip','ext','prise serrée'),('narrow grip','ext','prise serrée'),('close','ext','prise serrée'),('narrow','ext','prise serrée'),
 ('wide-grip','ext','prise large'),('wide grip','ext','prise large'),('wide','ext','prise large'),('reverse grip','ext','prise inversée'),('reverse-grip','ext','prise inversée'),
 ('underhand','ext','prise inversée'),('supinated','ext','prise supination'),('neutral grip','ext','prise neutre'),('palms in','ext','prise neutre'),('hammer grip','ext','prise marteau'),
 ('reverse','ext','inversé'),('one arm','ext','1 bras'),('single arm','ext','1 bras'),('one leg','ext','1 jambe'),('single leg','ext','1 jambe'),
 ('alternate','ext','alterné'),('straight arm','ext','bras tendus'),('straight leg','ext','jambes tendues'),('hammer','ext','prise marteau'),
 ('neutral','ext','prise neutre'),('inverse','ext','inversé'),('revers','ext','inversé'),('one hand','ext','1 main'),('arms','ext',''),('legs','ext',''),('lateral','pos','latéral'),('bar','eq','barre'),('alternating','ext','alterné'),('two arm','ext','2 bras'),('grip','ext',''),('arm','ext',''),('leg','ext',''),
]
PHRASES.sort(key=lambda p: -len(p[0]))

def traduire(nom: str):
    s = nom.lower()
    s = re.sub(r'\(.*?\)', ' ', s)
    s = re.sub(r'\bv\.\s*\d', ' ', s)
    s = re.sub(r'[,/]', ' ', s)
    s = ' ' + re.sub(r'\s+', ' ', s).strip() + ' '
    trouve = {'core': [], 'adj': [], 'eq': [], 'pos': [], 'ext': []}
    for phrase, typ, lib in PHRASES:
        motif = ' ' + phrase + ' '
        while motif in s:
            s = s.replace(motif, ' ', 1)
            if lib and lib not in trouve[typ]:
                trouve[typ].append(lib)
            elif typ == 'core' and not lib:
                pass
            if typ == 'core' and not lib:
                trouve['core'].append('')
    reste = [t for t in s.split() if t not in NOISE]
    if reste or len(trouve['core']) != 1:
        return None, reste
    core = trouve['core'][0]
    adj = trouve['adj']
    if core == 'Développé couché' and adj:
        core, adj = 'Développé ' + adj[0], adj[1:]
    if core.startswith('Développé incliné') or core.startswith('Développé décliné'):
        adj = [a for a in adj if a not in ('incliné', 'décliné')]
    eq = trouve['eq']
    if any(p.startswith('poulie ') for p in trouve['pos']):
        eq = [e for e in eq if e != 'poulie']
    parties = [core] + adj + eq + trouve['pos']
    nom_fr = ' '.join(p for p in parties if p)
    if trouve['ext']:
        nom_fr += ', ' + ', '.join(trouve['ext'])
    return nom_fr[0].upper() + nom_fr[1:], []
