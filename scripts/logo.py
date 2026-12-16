"""Logo 1more (piste C2 « disques plats ») : génère les SVG, les icônes, les écrans de démarrage iOS
et l'écran de démarrage intégré à index.html.

Usage : python3 scripts/logo.py <archivo-900-75.ttf>
La police : instance wght 900 / wdth 75 d'Archivo (OFL), obtenue avec fontTools depuis @fontsource-variable/archivo.
Le texte est converti en tracés : le logo ne dépend d'aucune police installée.
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

RACINE = Path(__file__).resolve().parent.parent
ENCRE, PAPIER, CITRON = '#14130f', '#ece8df', '#d8ff3e'

police = TTFont(sys.argv[1])
glyphes = police.getGlyphSet()
cmap = police.getBestCmap()
EM = police['head'].unitsPerEm


def glyphe(car):
    nom = cmap[ord(car)]
    pen = SVGPathPen(glyphes)
    glyphes[nom].draw(pen)
    bornes = BoundsPen(glyphes)
    glyphes[nom].draw(bornes)
    return pen.getCommands(), glyphes[nom].width, bornes.bounds


# ---------- la marque (viewBox 0 0 100 100), mêmes cotes que la planche Design ----------
def r(x, y, w, h, rx, couleur):
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{rx:g}" fill="{couleur}"/>'


def un(couleur, x=64, base=64, taille=64):
    chemin, avance, _ = glyphe('1')
    s = taille / EM
    return f'<path transform="translate({x - avance * s / 2:.3f} {base}) scale({s:.5f} {-s:.5f})" d="{chemin}" fill="{couleur}"/>'


def marque(un_couleur, accent, barre):
    plus = r(31 - 13, 40 - 4.5, 26, 9, 2, accent) + r(31 - 4.5, 40 - 13, 9, 26, 2, accent)
    y = 78
    barre_ol = (
        r(3, y - 2.5, 16.5, 5, 1.5, barre) + r(80.5, y - 2.5, 16.5, 5, 1.5, barre)  # manchons
        + r(22, y - 1.5, 56, 3, 1.5, barre)                                          # barre
        + r(7.5, y - 10, 5, 20, 1.4, accent) + r(87.5, y - 10, 5, 20, 1.4, accent)  # petits disques
        + r(13, y - 14, 6, 28, 1.6, accent) + r(81, y - 14, 6, 28, 1.6, accent)     # gros disques
        + r(19.5, y - 6, 2.5, 12, 1, accent) + r(78, y - 6, 2.5, 12, 1, accent)     # bagues
    )
    return plus + un(un_couleur) + barre_ol


# Boîte du dessin (pour le centrer dans les icônes) : x 3 → 97 ; y du haut du « 1 » → bas des gros disques (92).
_, _, (gx0, gy0, gx1, gy1) = glyphe('1')
HAUT = 64 - gy1 * 64 / EM
BOITE = (3, HAUT, 97, 92)


def marque_centree(taille, part, un_couleur=PAPIER, accent=CITRON, barre=PAPIER):
    """La marque mise à l'échelle pour occuper `part` de la largeur d'un carré de `taille`, centrée sur sa boîte."""
    x0, y0, x1, y1 = BOITE
    echelle = taille * part / (x1 - x0)
    tx = taille / 2 - (x0 + x1) / 2 * echelle
    ty = taille / 2 - (y0 + y1) / 2 * echelle
    return f'<g transform="translate({tx:.2f} {ty:.2f}) scale({echelle:.4f})">{marque(un_couleur, accent, barre)}</g>'


# ---------- le nom : « 1MORE », le 1 en couleur ----------
def nom(accent=CITRON, reste=PAPIER, interlettre=-0.01):
    x, morceaux = 0.0, []
    for i, car in enumerate('1MORE'):
        chemin, avance, _ = glyphe(car)
        morceaux.append(f'<path transform="translate({x:.1f} 0) scale(1 -1)" d="{chemin}" fill="{accent if i == 0 else reste}"/>')
        x += avance + interlettre * EM
    largeur = x - interlettre * EM
    capitale = max(glyphe(c)[2][3] for c in 'MORE')
    return ''.join(morceaux), largeur, capitale


def svg(largeur, hauteur, contenu, fond=None):
    rect = f'<rect width="{largeur}" height="{hauteur}" fill="{fond}"/>' if fond else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{largeur}" height="{hauteur}" viewBox="0 0 {largeur} {hauteur}">{rect}{contenu}</svg>'


def png(contenu_svg, sortie, largeur, hauteur):
    with tempfile.NamedTemporaryFile('w', suffix='.svg', delete=False) as f:
        f.write(contenu_svg)
    subprocess.run(['rsvg-convert', '-w', str(largeur), '-h', str(hauteur), '-o', str(sortie), f.name], check=True)


def ecran(largeur, hauteur):
    """Écran de démarrage : la marque au centre, le nom dessous."""
    x0, y0, x1, y1 = BOITE
    cote = largeur * 0.42                      # carré qui porte la marque (largeur du dessin = cote)
    h_marque = cote * (y1 - y0) / (x1 - x0)    # hauteur réelle du dessin
    chemins, l_nom, cap = nom()
    echelle_nom = largeur * 0.34 / l_nom
    h_nom = cap * echelle_nom
    ecart = largeur * 0.08
    haut = (hauteur - (h_marque + ecart + h_nom)) / 2 - largeur * 0.04
    y_carre = haut - (cote - h_marque) / 2
    return (
        f'<g transform="translate({(largeur - cote) / 2:.1f} {y_carre:.1f})">{marque_centree(cote, 1.0)}</g>'
        f'<g transform="translate({(largeur - l_nom * echelle_nom) / 2:.1f} {haut + h_marque + ecart + h_nom:.1f}) scale({echelle_nom:.5f})">{chemins}</g>'
    )


# Écrans d'iPhone (portrait) : largeur, hauteur en points, densité.
IPHONES = [
    (440, 956, 3), (402, 874, 3), (420, 912, 3), (430, 932, 3), (393, 852, 3), (428, 926, 3),
    (390, 844, 3), (375, 812, 3), (414, 896, 3), (414, 896, 2), (375, 667, 2),
]


def main():
    icones = RACINE / 'public' / 'icons'
    demarrage = RACINE / 'public' / 'demarrage'
    demarrage.mkdir(exist_ok=True)

    # Icônes : fond encre plein (iOS et Android arrondissent eux-mêmes).
    for nom_fichier, cote, part in [('icon-512.png', 512, 0.74), ('icon-192.png', 192, 0.74), ('apple-touch-icon.png', 180, 0.74), ('icon-512-maskable.png', 512, 0.6)]:
        png(svg(cote, cote, marque_centree(cote, part), ENCRE), icones / nom_fichier, cote, cote)
    (RACINE / 'public' / 'icons' / 'logo.svg').write_text(svg(100, 100, marque_centree(100, 0.74), ENCRE))

    liens = []
    for l, h, d in IPHONES:
        fichier = f'demarrage-{l * d}x{h * d}.png'
        png(svg(l * d, h * d, ecran(l * d, h * d), ENCRE), demarrage / fichier, l * d, h * d)
        liens.append(
            f'    <link rel="apple-touch-startup-image" media="(device-width: {l}px) and (device-height: {h}px) and '
            f'(-webkit-device-pixel-ratio: {d}) and (orientation: portrait)" href="./demarrage/{fichier}" />'
        )

    # Pour l'app : la marque et le nom en SVG, couleurs pilotées par CSS (currentColor).
    chemins, l_nom, cap = nom('var(--logo-accent)', 'currentColor')
    data = {
        'marque': marque('currentColor', 'var(--logo-accent)', 'currentColor'),
        'nom': {'chemins': chemins, 'largeur': round(l_nom), 'hauteur': round(cap)},
    }
    (RACINE / 'src' / 'data' / 'logo.json').write_text(json.dumps(data, ensure_ascii=False))

    # Écran de démarrage intégré à la page (visible dès le premier affichage, avant le JavaScript).
    index = RACINE / 'index.html'
    html = index.read_text()
    bloc_liens = '    <!-- demarrage:debut -->\n' + '\n'.join(liens) + '\n    <!-- demarrage:fin -->'
    html = re.sub(r'    <!-- demarrage:debut -->.*?<!-- demarrage:fin -->', lambda _: bloc_liens, html, flags=re.S)
    chemins_p, l_p, cap_p = nom()
    splash = (
        '<!-- splash:debut --><div id="splash" aria-hidden="true">'
        f'<svg class="marque" viewBox="0 0 100 100">{marque_centree(100, 1.0)}</svg>'
        f'<svg class="nom" viewBox="0 {-cap_p} {l_p:.0f} {cap_p}">{chemins_p}</svg>'
        '</div><!-- splash:fin -->'
    )
    html = re.sub(r'<!-- splash:debut -->.*?<!-- splash:fin -->', lambda _: splash, html, flags=re.S)
    index.write_text(html)
    print('icônes, écrans de démarrage, logo.json et index.html à jour')


main()
