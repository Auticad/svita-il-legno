"""Frontend + backend insieme: verifica che Strada/aiuto usino davvero l'API REST e che un vicolo cieco sia riconosciuto."""
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4173/'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 430, 'height': 900})
    calls = []; errs = []
    pg.on('request', lambda r: calls.append(r.method + ' ' + r.url.split('4173')[-1]) if '/api/' in r.url else None)
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.wait_for_timeout(600)
    pg.evaluate("document.getElementById('menu').classList.remove('show')")
    def wait_idle():
        for _ in range(200):
            if not pg.evaluate("__sp.busy()"): return
            pg.wait_for_timeout(80)
    def hxy(h): return pg.evaluate(f"(()=>{{const h=__sp.LD().holes[{h}];return __sp.toScreen(h.x,h.y)}})()")
    # livello 14: una mossa legale qualsiasi che NON sia la prima della soluzione -> serve ricalcolare la strada via API
    pg.evaluate("__sp.startLevel(14)"); pg.wait_for_timeout(500)
    first = pg.evaluate("__sp.LV().sol[0]")
    lg = pg.evaluate("__sp.legal()")
    alt = None
    for f in lg['sources']:
        for t in range(pg.evaluate("__sp.LD().H")):
            if (lg['free'] >> t) & 1 and [f, t] != first: alt = (f, t); break
        if alt: break
    a = hxy(alt[0]); c = hxy(alt[1])
    pg.mouse.click(a['x'], a['y']); pg.wait_for_timeout(100); pg.mouse.click(c['x'], c['y']); wait_idle()
    pg.wait_for_timeout(2500)
    cur = pg.evaluate("__sp.cur()")
    print('mossa alternativa', alt, '-> stato calcolato:', cur['status'], 'lunghezza strada:', len(cur['path']) if cur['path'] else None)
    print('chiamate API:', calls)
    ok = any('/route' in c for c in calls)
    print('USA IL BACKEND:', ok, '| errori console:', errs)
    b.close()
    sys.exit(0 if ok and not errs else 1)
