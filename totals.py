"""Add up the saved fights in results/ again and check that each file belongs to the player, scorer and game in this folder."""
import glob, hashlib, json, os
here = os.path.dirname(os.path.abspath(__file__)); sha = lambda p: hashlib.sha256(open(os.path.join(here, p), 'rb').read()).hexdigest()
for f in sorted(glob.glob(os.path.join(here, 'results', '*.json'))):
    d = json.load(open(f)); r = d['runs']; clean = sum(x['won'] and not x['deaths'] for x in r); secs = round(sum(x['seconds'] for x in r), 3); died = sum(x['deaths'] for x in r)
    same = d['playerSha256'] == sha('players/' + d['player']) and d['scorerSha256'] == sha('score.mjs') and d['gameSha256'] == sha('last-firing.html')
    adds = (clean, died) == (d['total']['winsWithoutDying'], d['total']['deaths']) and abs(secs - d['total']['seconds']) < .01
    print(f"{os.path.basename(f):36} won without dying {clean} of {len(r)}, deaths {died}, {secs:.1f} s   files match: {same}   total right: {adds}")
