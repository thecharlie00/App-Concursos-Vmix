# Cómo se dibuja un concurso en la salida

Este documento resuelve PL-015 (fase 1 del testeo).

Los dibujos de cada concurso están en `web/salida.js` y `web/salida34.js`, dentro del objeto `RENDER`. Sus nombres están en inglés (`build`, `apply`) y no se cambian: tocarlos supondría riesgo sin ganar nada. A cambio, este es su contrato.

```js
RENDER.<modulo> = {
  build(Z, reg, ctx, st) { … },   // monta el HTML del concurso una vez
  apply(st, ev, anim) { … }       // pone el estado en pantalla, cada vez que cambia
};
```

`<modulo>` es el id del concurso, el mismo que `plantilla.modulo` y que la clave de `MODULOS` en `server/modulos.js`.

## `build(Z, reg, ctx, st)`

Se llama al cargar el concurso, al cambiar el diseño (completo o dividido) y tras deshacer o rehacer.

**Parámetros:**

| Parámetro | Qué es |
|---|---|
| `Z` | El contenedor del concurso (`.zona`), vacío y a pantalla completa (1920×1080). Todo el concurso va dentro. |
| `reg` | La región libre, `{ x, y, w, h }` en píxeles de 1920×1080: lo que no ocupan el letrero, el marcador ni el crono. Se calcula con `region(L)`. |
| `ctx` | El contexto: tema, plantilla, episodio con su contenido, reglas ya completadas (`ctx.reglas`) y textos. En las pantallas públicas, el contenido llega ya filtrado por `server/publico.js`: sin las respuestas que aún no se han revelado. |
| `st` | El estado actual (puede ser `null` en la primera carga). |

**Reglas:**
- Todo lo visible lleva la clase `ent`, con `--i` para escalonar la entrada.
- Nada se dibuja fuera de `reg`, salvo la animación de entrada.
- Los textos se escapan siempre con `esc()`.

## `apply(st, ev, anim)`

Se llama con cada estado que llega del servidor.

**Parámetros:**

| Parámetro | Qué es |
|---|---|
| `st` | El estado completo. El del concurso va en `st.mod`. |
| `ev` | Los eventos de esa acción (`[{ tipo: 'acierto', … }]`). Sirven para animar algo una sola vez: un destello, un sonido o el confeti. |
| `anim` | `false` cuando no hay que animar: al llegar tarde a la partida, tras deshacer o con «sin animaciones». |

**Reglas:**
- Solo se escribe en el DOM lo que cambia. Para eso están `ponHTML`, `ponTexto` y `ponClase` (PL-037).
- Tampoco se lee la maquetación (`offsetWidth`…) en cada llamada si se puede saber antes (PL-036).
- Nunca lanza: un error aquí deja la salida como estaba, y lo registra la consola.
- Tras `apply`, la salida ajusta sola los textos que no caben (PL-040): baja la letra hasta 32 px y, si aun así no caben, los corta con «…». El dibujo no tiene que hacerlo.

## Lo que no es del dibujo

Estas partes son comunes a todos los concursos y no van en `RENDER`:

| Parte | Dónde está |
|---|---|
| Letrero | `construirLetrero` |
| Marcador | `construirMarcador` |
| Crono | `construirCrono` |
| Fondo | `construirFondo` |
| Votación del público | `pintarVotacion` |
| Podio | `pintarPodio` |
| Transiciones | `TR`, de `web/transicion-runtime.js` |
| Modo seguro (PL-056) | la clase `seguro` en `#stage` |
| Zona segura (PL-045) | la clase `zona-segura` en `.world` |
