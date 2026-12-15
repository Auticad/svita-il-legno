"""Verifica di stelle e sblocco progressivo con click reali.
Uso: python3 e2e/progress_ui.py   (serve dist/ sulla porta 4174)"""
import sys, subprocess, time
from playwright.sync_api import sync_playwright

srv = subprocess.Popen(['python3', '-m', 'http.server', '4174', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
url = 'http://localhost:4174/'
fails = []
def check(name, ok, extra=''):
    print(('OK  ' if ok else 'KO  ') + name, extra)
    if not ok: fails.append(name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': 430, 'height': 900})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_timeout(700)
        def idle():
            for _ in range(200):
                if not pg.evaluate("__sp.busy()"): return
                pg.wait_for_timeout(80)
        def hxy(h): return pg.evaluate(f"(()=>{{const h=__sp.LD().holes[{h}];return __sp.toScreen(h.x,h.y)}})()")
        def play(lvl, route=False):
            pg.evaluate("document.getElementById('menu').classList.remove('show'); document.getElementById('win').classList.remove('show')")
            pg.evaluate(f"__sp.startLevel({lvl})"); pg.wait_for_timeout(300)
            if route:
                pg.click('#bHole'); pg.wait_for_timeout(1500); idle()
            sol = pg.evaluate("__sp.LV().sol")
            for i, (f, t) in enumerate(sol):
                a = hxy(f); c = hxy(t)
                pg.mouse.click(a['x'], a['y']); pg.wait_for_timeout(150)
                pg.mouse.click(c['x'], c['y']); pg.wait_for_timeout(300); idle()
            pg.wait_for_timeout(1800)
        # 1) prima del gioco: 1-6 aperti, 7 bloccato
        st = pg.evaluate("[...document.querySelectorAll('#levels .lv')].map(b=>b.disabled)")
        check('livelli 1-6 aperti', not any(st[:6]), str(st[:7]))
        check('livello 7 bloccato, 8-20 bloccati', all(st[6:]) and len(st) == 20, f'{sum(st)} bloccati su {len(st)}')
        txt = pg.evaluate("document.querySelectorAll('#levels .lv')[6].querySelector('small').textContent")
        check('testo di blocco', txt == 'Vinci il 6 per sbloccare', txt)
        # 2) livello 1 senza aiuti: 3 stelle
        play(1)
        stars = pg.evaluate("document.getElementById('winStars').textContent")
        check('livello 1 senza aiuti: 3 stelle', stars == '★★★', stars)
        # 3) livello 2 con Strada mostrata: 1 stella
        play(2, route=True)
        stars = pg.evaluate("document.getElementById('winStars').textContent")
        check('livello 2 con Strada: 1 stella', stars == '★☆☆', stars)
        # 4) sblocco: vinti 1-6 -> 7 aperto, 8 chiuso
        for l in (3, 4, 5, 6): play(l)
        pg.evaluate("document.getElementById('win').classList.remove('show')")
        pg.click('#btnMenu'); pg.wait_for_timeout(300)
        st = pg.evaluate("[...document.querySelectorAll('#levels .lv')].map(b=>b.disabled)")
        check('vinto il 6: 7 aperto, 8 chiuso', not st[6] and st[7], str(st[5:9]))
        lab = pg.evaluate("document.querySelectorAll('#levels .lv')[0].querySelector('small').textContent")
        check('menu mostra stelle e mosse', lab.startswith('★★★') and lab.endswith('mosse'), lab)
        # 5) persistenza dopo ricarica
        pg.reload(); pg.wait_for_timeout(700)
        pg.evaluate("document.getElementById('menu').classList.add('show')")
        st = pg.evaluate("[...document.querySelectorAll('#levels .lv')].map(b=>b.disabled)")
        check('dopo ricarica: 7 resta aperto', not st[6] and st[7])
        # 6) il pulsante di un livello chiuso non avvia nulla
        pg.evaluate("document.querySelectorAll('#levels .lv')[7].click()"); pg.wait_for_timeout(200)
        cur = pg.evaluate("__sp.LV().id")
        check('livello chiuso non si avvia', cur != 8, str(cur))
        pg.screenshot(path='e2e/menu_blocchi.png')
        check('nessun errore JavaScript', not errs, str(errs))
        b.close()
finally:
    srv.terminate()
sys.exit(1 if fails else 0)
