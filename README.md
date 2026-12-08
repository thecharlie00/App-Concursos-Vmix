# Estudio de Concursos

Local program for building TV game-show segments and running them live in vMix. A Node server serves the editor, the remote control and the outputs that vMix loads as Web Browser inputs.

Version 1.4. New in 1.4: chained rounds across the run-of-show (same players, carried points, top-N advance) and a native Bitfocus Companion module (`companion/`, build with `npm run build` there). New in 1.3: one-click public link through a Cloudflare quick tunnel (only buzzer and voting pages are reachable without PIN), episode content synced from Google Sheets / CSV (manual or every N seconds, live-safe). New in 1.2: phone buzzers (`/pulsador`, clock-synced, fair within 150 ms), USB/keyboard/gamepad buzzers, cut to the buzzing player's camera (`{camara}` in vMix actions), built-in vMix API simulator, audience voting with QR (`/votar`), wagers, lifelines and tie-breaks. Modules: **paneles** (Antes o después), **ruleta**, **preguntas** (A–D, 50:50), **letras** (Wheel-of-Fortune board), **tablero** (Jeopardy-style board), **masomenos** (higher or lower), **revelado** (picture reveal: tiles, pixelate or blur), **rosco** (Pasapalabra-style letter wheel), **respuestas** (Family Feud-style hidden answers). Shared: per-template position/scale of title, game area, scoreboard and timer (drag in the editor preview), HTTP shortcuts for Stream Deck / Companion, MIDI learn (Web MIDI, mappings stored in `ajustes.midi`), run-of-show (`ajustes.escaleta`), template export/import as `.concurso` (JSON with base64 assets), scoreboard, timer, split layout with camera holes and chyrons, theme, sound per event, vMix actions per event, undo, crash recovery, rehearsal mode.

## Run

```bash
npm install
npm start            # http://localhost:8770
npm test             # engine + fuzz tests
npm run exe          # Windows executable in dist/ (@yao-pkg/pkg)
```

Env vars: `PUERTO` (8770), `ESTUDIO_DATOS` (data folder, default `./Proyectos`), `ESTUDIO_SIN_NAVEGADOR=1`.

## URLs

| Path | Use |
|---|---|
| `/` | Editor + live desk |
| `/control` | Live desk only (tablet / second PC) |
| `/presentador` | Read-only presenter cheat sheet with correct answers |
| `/salida/principal` | vMix output with background |
| `/salida/capa` | vMix output, transparent background |
| `/salida/principal?demo=<plantillaId>&sesion=<id>` | Sandbox preview used by the editor (`&editar=1` shows drag handles) |
| `/atajo/...` | GET shortcuts: `presentar`, `deshacer`, `escena/<juego|portada|vacia>`, `diseno/alternar`, `marcador/alternar`, `crono/alternar`, `turno/<j>`, `puntos/<j>/<delta>`, `rotulo/<k>/alternar`, `mod/<accion>?i=…`, `cargar/<episodio>`, `escaleta/<siguiente|anterior|primero>`, `estado` |

## Layout

```
server/
  index.js    HTTP + WebSocket, API, demo sandboxes, Antes-o-después import
  motor.js    Partida: state machine, history/undo, journal, timers
  modulos.js  Module definitions (fields, rules, actions, events, sounds)
  almacen.js  Projects on disk, assets, atomic saves, daily backups
  vmix.js     vMix HTTP API client
web/
  app.*       Editor and live desk
  salida.*    Renderer (1920×1080 stage)
  comun.*     Fonts, WebSocket client, synthesized sounds
test/         Engine tests and Playwright scripts
```

Each project is a folder: `proyecto.json`, `recursos/`, `partidas/` (live-state journal), `copias/`.

## Adding a module

Add an entry to `MODULOS` in `server/modulos.js` (`campos`, `reglas`, `init`, `acciones`, `aplicar`, `eventos`, `sonidos`) and a renderer in `RENDER` in `web/salida.js` (`build`, `apply`). If it needs controls beyond the generic buttons, add them to `controlesModulo` in `web/app.js`.

## Data safety

Projects are saved atomically. `copias/` keeps the last 40 snapshots of `proyecto.json` (daily, manual, before import, before restore). A whole project exports to a single `.estudio` file. Deleted projects go to `Proyectos/_papelera`. Console output is mirrored to `Proyectos/registro.log`.

## Remote access

Optional PIN (`ajustes.json` → `pin`): requests that are not from localhost need it for `/api/*`, `/atajo/*` (as `?pin=`) and live actions over WebSocket. Outputs (`/salida/*`, `/recursos/*`) never need it.

Docs: `docs/Manual Estudio de Concursos 1.1.pdf` (Spanish user manual), `LEEME.txt` (quick guide), `NOVEDADES.md` (changelog).

Performance check: `python3 test/rendimiento.py` (FPS and main-thread load of the output, with and without each effect).
