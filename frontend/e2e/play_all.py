"""Collaudo end-to-end: serve dist/ e gioca ogni livello con click reali del mouse sulla soluzione incorporata.
Uso: python3 e2e/play_all.py [url] [id livelli...]"""
import sys, subprocess, time, os
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith('http') else None
ids = [int(x) for x in sys.argv[1:] if x.isdigit()]
srv = None
if not url:
    srv = subprocess.Popen(['python3', '-m', 'http.server', '4173', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1); url = 'http://localhost:4173/'
fails = 0
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': 430, 'height': 900}, device_scale_factor=1)
        errs = []
        pg.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
        pg.goto(url); pg.wait_for_timeout(600)
        pg.evaluate("document.getElementById('menu').classList.remove('show')")
        def wait_idle():
            for _ in range(200):
                if not pg.evaluate("__sp.busy()"): return
                pg.wait_for_timeout(80)
        def hxy(h): return pg.evaluate(f"(()=>{{const h=__sp.LD().holes[{h}];return __sp.toScreen(h.x,h.y)}})()")
        levels = ids or list(range(1, pg.evaluate("__sp.levelCount()") + 1))
        for lvl in levels:
            pg.evaluate(f"__sp.startLevel({lvl})"); pg.wait_for_timeout(300)
            sol = pg.evaluate("__sp.LV().sol")
            for i, (f, t) in enumerate(sol):
                a = hxy(f); c = hxy(t)
                pg.mouse.click(a['x'], a['y']); pg.wait_for_timeout(80)
                pg.mouse.click(c['x'], c['y']); pg.wait_for_timeout(300); wait_idle()
                if lvl == levels[-1] and i == len(sol) // 2: pg.screenshot(path=f'e2e/mid{lvl}.png')
            pg.wait_for_timeout(2000)
            win = pg.evaluate("document.getElementById('win').classList.contains('show')")
            mv = pg.evaluate("document.getElementById('winMoves').textContent")
            ok = win and int(mv) == len(sol)
            if not ok: fails += 1
            print('livello', lvl, pg.evaluate("__sp.LV().name"), 'vinto:', win, 'mosse:', mv, 'attese:', len(sol), 'OK' if ok else 'KO')
            if lvl == levels[-1]: pg.screenshot(path=f'e2e/win{lvl}.png')
            pg.evaluate("document.getElementById('win').classList.remove('show')")
        print('errori console:', errs)
        if errs: fails += 1
        b.close()
finally:
    if srv: srv.terminate()
sys.exit(1 if fails else 0)
