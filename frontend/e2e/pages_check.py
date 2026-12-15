"""Verifica della build per GitHub Pages: servita sotto /svita-il-legno/, nessuna richiesta a /api, 20 livelli vinti.
Uso: python3 e2e/pages_check.py [cartella_sito] [cartella_screenshot]"""
import sys, subprocess, time, os
from playwright.sync_api import sync_playwright

site = sys.argv[1] if len(sys.argv) > 1 else '/tmp/site'
shots = sys.argv[2] if len(sys.argv) > 2 else None
srv = subprocess.Popen(['python3', '-m', 'http.server', '4180', '-d', site], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
url = 'http://localhost:4180/svita-il-legno/'
fails = 0
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': 430, 'height': 900}, device_scale_factor=1)
        errs, api, bad = [], [], []
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.on('request', lambda r: api.append(r.url) if '/api/' in r.url else None)
        pg.on('response', lambda r: bad.append((r.status, r.url)) if r.status >= 400 and 'localhost:4180' in r.url else None)
        pg.goto(url); pg.wait_for_timeout(800)
        if shots: os.makedirs(shots, exist_ok=True); pg.screenshot(path=f'{shots}/menu.png')
        pg.evaluate("document.getElementById('menu').classList.remove('show')")
        def idle():
            for _ in range(200):
                if not pg.evaluate("__sp.busy()"): return
                pg.wait_for_timeout(80)
        def hxy(h): return pg.evaluate(f"(()=>{{const h=__sp.LD().holes[{h}];return __sp.toScreen(h.x,h.y)}})()")
        for lvl in range(1, pg.evaluate("__sp.levelCount()") + 1):
            pg.evaluate(f"__sp.startLevel({lvl})"); pg.wait_for_timeout(300)
            sol = pg.evaluate("__sp.LV().sol")
            if shots and lvl in (4, 14):
                pg.screenshot(path=f'{shots}/livello{lvl}.png')
            for i, (f, t) in enumerate(sol):
                a = hxy(f); c = hxy(t)
                pg.mouse.click(a['x'], a['y']); pg.wait_for_timeout(80)
                pg.mouse.click(c['x'], c['y']); pg.wait_for_timeout(300); idle()
                if shots and lvl == 14 and i == 4:
                    pg.click('#bHole'); pg.wait_for_timeout(600); idle()
                    pg.screenshot(path=f'{shots}/strada14.png')
                    pg.click('#bHole'); pg.wait_for_timeout(300)
            pg.wait_for_timeout(2000)
            ok = pg.evaluate("document.getElementById('win').classList.contains('show')") and int(pg.evaluate("document.getElementById('winMoves').textContent")) == len(sol)
            fails += 0 if ok else 1
            print('livello', lvl, 'OK' if ok else 'KO')
            pg.evaluate("document.getElementById('win').classList.remove('show')")
        print('richieste /api:', api, '| risposte >= 400:', bad, '| errori console:', errs)
        if api or bad or errs: fails += 1
        b.close()
finally:
    srv.terminate()
sys.exit(1 if fails else 0)
