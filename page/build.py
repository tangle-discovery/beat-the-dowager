"""Put the page together, or take it apart again. Python 3, nothing to install.
  python3 page/build.py [out.html]          shell.html + game.js + replay.js + frames/ -> index.html
  python3 page/build.py --take page.html    the other way
In replay.js each entry of F is [seconds, my health, her health in percent, picture]."""
import base64, pathlib, re, sys
here = pathlib.Path(__file__).resolve().parent
read = lambda p: p.read_bytes().decode('utf-8')
write = lambda p, s: p.write_bytes(s.encode('utf-8'))
if sys.argv[1:2] == ['--take']:
    s = read(pathlib.Path(sys.argv[2]))
    (g0, g1), (r0, r1) = [m.span(1) for m in re.finditer(r'<script[^>]*>(.*?)</script>', s, re.S)]
    write(here / 'game.js', s[g0:g1])
    write(here / 'shell.html', s[:g0] + '/*GAME*/' + s[g1:r0] + '/*REPLAY*/' + s[r1:])
    (here / 'frames').mkdir(exist_ok=True); n = 0
    def out(m):
        global n
        name = f'{n:03d}.webp'; n += 1
        (here / 'frames' / name).write_bytes(base64.b64decode(m[1])); return 'frame:' + name
    write(here / 'replay.js', re.sub(r'data:image/webp;base64,([A-Za-z0-9+/=]+)', out, s[r0:r1])); print(n, 'frames')
else:
    replay = re.sub(r'frame:(\d+\.webp)', lambda m: 'data:image/webp;base64,' + base64.b64encode((here / 'frames' / m[1]).read_bytes()).decode(), read(here / 'replay.js'))
    a, rest = read(here / 'shell.html').split('/*GAME*/'); b, c = rest.split('/*REPLAY*/')
    out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / 'index.html'
    write(out, a + read(here / 'game.js') + b + replay + c); print(out, out.stat().st_size, 'bytes')
