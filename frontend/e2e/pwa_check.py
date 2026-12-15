"""Verifica PWA: manifest valido, service worker attivo, gioco avviabile OFFLINE dopo il primo caricamento.
Uso: python3 e2e/pwa_check.py [cartella_sito]   (sito servito sotto /svita-il-legno/)"""
import sys, subprocess, time, json
from playwright.sync_api import sync_playwright

site = sys.argv[1] if len(sys.argv) > 1 else '/tmp/site'
srv = subprocess.Popen(['python3', '-m', 'http.server', '4181', '-d', site], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
url = 'http://localhost:4181/svita-il-legno/'
fails = []
def check(name, ok, extra=''):
    print(('OK  ' if ok else 'KO  ') + name, extra)
    if not ok: fails.append(name)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 430, 'height': 900})
        pg = ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_timeout(800)
        man = pg.evaluate("fetch(document.querySelector('link[rel=manifest]').href).then(r=>r.json())")
        check('manifest: nome e display', man['name'] == 'Svita il Legno' and man['display'] == 'standalone', man['display'])
        icons_ok = pg.evaluate("""(async()=>{const m=await fetch(document.querySelector('link[rel=manifest]').href).then(r=>r.json());
          const out=[];for(const i of m.icons){const r=await fetch(new URL(i.src,document.querySelector('link[rel=manifest]').href));out.push(r.status)}return out})()""")
        check('manifest: icone raggiungibili', all(s == 200 for s in icons_ok), str(icons_ok))
        pg.wait_for_function("navigator.serviceWorker.ready.then(()=>true)", timeout=10000)
        pg.reload(); pg.wait_for_timeout(1000)
        check('service worker attivo e pagina controllata', pg.evaluate("!!navigator.serviceWorker.controller"))
        keys = pg.evaluate("caches.keys().then(async ks=>{const c=await caches.open(ks[0]);return (await c.keys()).map(r=>new URL(r.url).pathname)})")
        check('copia locale di JavaScript e CSS', any(k.endswith('.js') and '/assets/' in k for k in keys) and any(k.endswith('.css') for k in keys), str(len(keys)) + ' file')
        ctx.set_offline(True)
        pg.reload(); pg.wait_for_timeout(1500)
        check('offline: la pagina si carica', pg.evaluate("!!document.getElementById('cv')"))
        pg.evaluate("document.getElementById('menu').classList.remove('show')")
        pg.evaluate("__sp.startLevel(1)"); pg.wait_for_timeout(300)
        n = pg.evaluate("__sp.LV().sol.length")
        check('offline: livello 1 avviato', n == 9, 'mosse attese ' + str(n))
        check('nessun errore JavaScript', not errs, str(errs))
        b.close()
finally:
    srv.terminate()
sys.exit(1 if fails else 0)
