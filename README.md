# Svita il Legno

**Gioca online:** <https://auticad.github.io/svita-il-legno/> (si installa anche come app su iPhone, vedi sotto)

Rompicapo di viti e assi di legno: sposta le viti nei fori liberi, nell'ordine giusto, per far cadere tutti i pezzi.
Una vite spostata resta bloccata, quindi esiste una sola strada vincente. Venti livelli, dall'inizio facile ai
livelli "Maestro" con intreccio vero (A sopra B, B sopra C, C sopra A).

| Menu | Livello 14 · Maestro con la "Strada" |
|---|---|
| ![Menu](docs/img/menu.png) | ![Strada](docs/img/strada14.png) |

## Caratteristiche

- Venti livelli a difficoltà crescente (Facile, Medio, Difficile, Esperto, Maestro), con numero di pezzi crescente.
- Stelle per livello (3 se vinci senza aiuti né correzioni) e sblocco progressivo: i livelli 1-6 sono sempre aperti, dal 7 in poi serve aver vinto il precedente.
- App installabile (PWA): dopo il primo caricamento funziona anche offline; su iPhone si aggiunge dalla Home con Safari ("Condividi" > "Aggiungi alla schermata Home").
- Tasto **Strada**: mostra la soluzione con frecce numerate. Dopo tre errori consecutivi arriva un suggerimento;
  se resti in un vicolo cieco il gioco propone di tornare all'ultimo punto da cui si poteva ancora vincere.
- **Intreccio vero**: ordine di sovrapposizione per coppia di assi, anche ciclico.
- Motore delle regole in due versioni equivalenti (TypeScript nel browser, Java nel backend), confrontate con un
  motore JavaScript di riferimento.
- Nessun database. Il gioco funziona anche senza backend (versione per GitHub Pages).

## Struttura

| Cartella | Contenuto |
|---|---|
| `levels/` | `levels.json` (fonte unica dei livelli), `parity.json` e `generator-parity.json` (dati di confronto tra i motori) |
| `backend/` | Spring Boot 3.4, Java 21, Maven: motore, solver, API REST, generatore di livelli |
| `frontend/` | React 18 + Vite 5 + TypeScript: motore TS, gioco su canvas, test Vitest, collaudo end-to-end |
| `tools/` | motore JavaScript di riferimento, generatori originali, script di verifica |
| `docs/` | guide HTML delle fasi F0–F7 e immagini |
| `Dockerfile`, `docker-compose.yml` | immagine unica (frontend compilato + backend) sulla porta 8090 |
| `github-workflows/` | copia di riferimento dei workflow di CI (backend, frontend, Docker) e di pubblicazione su GitHub Pages, già attivi in `.github/workflows/` |

## Avvio rapido

### Con Docker

```bash
docker compose up --build        # poi apri http://localhost:8090
```

### Senza Docker

```bash
# backend (porta 8090)
cd backend && mvn test && mvn package -DskipTests && java -jar target/svita-il-legno-backend-0.1.0.jar

# frontend (porta 5173, /api inoltrato al backend)
cd frontend && npm install && npm run dev
```

La build statica per GitHub Pages è `npm run build:pages` (cartella `frontend/dist`, base `/svita-il-legno/`).

## Pubblicazione su GitHub e Pages

CI e Pages sono attivi: a ogni push su `main` i workflow in `.github/workflows/` (`ci.yml`, `pages.yml`) eseguono i test e pubblicano il gioco. Per ripetere la procedura in un repository nuovo:

```bash
mkdir -p .github/workflows && cp github-workflows/*.yml .github/workflows/   # attiva CI e Pages
git add -A && git commit -m "Attiva CI e Pages"
git remote add origin https://github.com/Auticad/svita-il-legno.git          # repository vuoto creato su GitHub
git push -u origin main
```

Poi su GitHub: Settings, Pages, Source = GitHub Actions. Il gioco compare su `https://auticad.github.io/<utente>/<repository>/`; per questo repository è <https://auticad.github.io/svita-il-legno/>.

## Generatore di livelli

Il generatore con intreccio (porting in Java di `tools/gen8.js`) fa una ricerca locale con raffreddamento simulato
su disposizioni di assi e analizza ogni candidato in modo esatto (quante mosse vincenti per passo, vicoli ciechi).
La ricerca ha un numero fisso di iterazioni, quindi a parità di seme il risultato è lo stesso.

```bash
cd backend && mvn -q package -DskipTests
java -Dloader.main=io.github.auticad.svita.generator.GeneratorCli \
     -cp target/svita-il-legno-backend-0.1.0.jar \
     org.springframework.boot.loader.launch.PropertiesLauncher \
     <assi> <seme> <iterazioni> livello.json [Fmax] [cicliMin]
# esempio: 6 1 3000 livello.json  (circa 1-2 secondi)
```

Con poche iterazioni i livelli sono validi ma poco difficili: per i livelli Maestro inclusi sono servite ricerche
molto più lunghe, con scarto dei candidati con meno del 40% di mosse obbligate.

## Verifiche

```bash
cd backend  && mvn test                       # 15 test JUnit (parità con il motore JS, generatore, API, CORS)
cd frontend && npm test                       # 33 test Vitest (motore, stelle, sblocco)
cd frontend && npm run build && python3 e2e/play_all.py            # gioca i 20 livelli con click reali (serve Playwright)
cd frontend && npm run build:pages && python3 e2e/pages_check.py   # build Pages sotto /svita-il-legno/, nessuna chiamata a /api
cd frontend && python3 e2e/progress_ui.py                          # stelle e sblocco progressivo con click reali
cd frontend && npm run build:pages && python3 e2e/pwa_check.py /tmp/site   # PWA offline (il sito va copiato in /tmp/site/svita-il-legno/)
node tools/check_levels.js levels/levels.json # rigioca la soluzione incorporata di ogni livello
```

Per rigenerare i dati di confronto con il motore JavaScript: `node tools/make_parity.js` e `node tools/make_gen_parity.js`.

## Limiti noti

- La ricostruzione dell'immagine Docker e le pipeline GitHub Actions sono scritte ma verificate solo nei loro passaggi
  (build, test, avvio del jar che serve il frontend): la prima esecuzione reale avviene su GitHub.
- Il generatore Java porta solo la variante con intreccio (`gen8`); i generatori dei livelli classici (`gen4`, `gen7`)
  restano in JavaScript in `tools/`.
- Il frontend usa React solo per il markup; il gioco è guidato da un controller imperativo (scelta documentata in `docs/F2-frontend-react.html`).

## Licenza

[MIT](LICENSE)
