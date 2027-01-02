#!/usr/bin/env python3
# Copie les 17 jeux dans l'appli, depuis la branche main de chaque depot (clones a cote de celui-ci), sans les vieilles versions.
# Images en WebP et sons longs allegees ; le nom des fichiers ne change pas, les jeux ne voient pas la difference.
#   python3 outils/jeux.py [dossier des depots]
import fnmatch, io, os, shutil, subprocess, sys, tarfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
ICI = os.path.dirname(os.path.abspath(__file__)); DEPOTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ICI, '../../..')
SORTIE = os.path.join(ICI, '../app/src/main/assets/jeux')
JEUX = ['ChickenFight', 'ChickenBlast', 'ChickenMemory', 'ChickenMines', 'ChickenReflex', 'chickensnake', 'ChickenSolitaire', 'EggClicker', 'Eggsponential', 'FrancRun', 'Hormuz', 'jeuxdelettres', 'Mastermind', 'Sudoku', 'tamagotchi']
DEHORS = ['.*', '*/.*', 'README*', '*/README*', 'LICENSE*', '*.md', 'v1/*', 'versions/*', 'ancien-jeu/*', 'outils/*', 'tools/*', 'bot/*', 'docs/*', 'supabase/*', 'sw.js', 'envoi.html', '*.py', '*.psd', '*.map']
SONS = {'EggClicker/assets/ferme.mp3': 300, 'EggClicker/assets/Ferme apaisante.mp3': 300}   # duree gardee, en secondes : l'ambiance tourne en boucle

def image(b):
    try: im = Image.open(io.BytesIO(b)); im.load()
    except Exception: return b
    if getattr(im, 'is_animated', False): return b
    m = max(im.size)
    if m > 1400: im = im.resize([max(1, round(x * 1400 / m)) for x in im.size], Image.LANCZOS)
    im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P', 'PA') else 'RGB')
    o = io.BytesIO(); im.save(o, 'WEBP', quality=88, alpha_quality=92, method=5)
    return o.getvalue() if o.tell() < len(b) * .9 else b

def son(b, garde):
    c = ['ffmpeg', '-loglevel', 'error', '-i', 'pipe:0'] + (['-t', str(garde), '-af', f'afade=t=in:d=2,afade=t=out:st={garde - 3}:d=3'] if garde else []) + ['-map', '0:a', '-map_metadata', '-1', '-ac', '1', '-b:a', '64k', '-f', 'mp3', 'pipe:1']
    r = subprocess.run(c, input=b, capture_output=True)
    return r.stdout if r.returncode == 0 and 0 < len(r.stdout) < len(b) * .9 else b

def jeu(nom):
    brut = subprocess.run(['git', '-C', os.path.join(DEPOTS, nom), 'archive', 'origin/main'], capture_output=True, check=True).stdout
    avant = apres = 0
    with tarfile.open(fileobj=io.BytesIO(brut)) as t:
        for f in t:
            if not f.isfile() or any(fnmatch.fnmatch(f.name, x) for x in DEHORS): continue
            b = t.extractfile(f).read(); avant += len(b); voie = nom + '/' + f.name; e = f.name.rsplit('.', 1)[-1].lower()
            if e in ('png', 'jpg', 'jpeg') and len(b) > 20000: b = image(b)
            elif e == 'mp3' and (voie in SONS or len(b) > 300000): b = son(b, SONS.get(voie))
            p = os.path.join(SORTIE, voie); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(b); apres += len(b)
    return nom, avant, apres

shutil.rmtree(SORTIE, ignore_errors=True)
with ThreadPoolExecutor(8) as x: r = list(x.map(jeu, JEUX))
for n, a, b in r: print(f'{n:18} {a / 1e6:6.1f} Mo -> {b / 1e6:5.1f} Mo')
print(f"{'total':18} {sum(a for _, a, _ in r) / 1e6:6.1f} Mo -> {sum(b for *_, b in r) / 1e6:5.1f} Mo")
