# Testeo total de PlatóLive · Fase 8: integraciones y protocolo

Versión: **3.16.1**, con los cambios de las Fases 3–7 (pruebas y filtro). Fecha: 14-12-2026.

**Pruebas nuevas:**

| Fichero | Qué cubre |
|---|---|
| `tests/integracion/protocolo.test.js` | HTTP (gzip, ETag/304, caché de medios, rangos, errores); WebSocket (ping/pong, zombis, rol inventado); atajos desde la red (PIN); fuente de datos para vMix; enlaces de pulsador (QR) en móviles |
| `tests/e2e/midi.test.js` | Mando MIDI falso inyectado en Chrome: aprender, persistir, mensajes malformados, desconexión y vuelta |
| `tests/e2e/version-cliente.test.js` | Pantalla y app abiertas con la versión anterior mientras se actualiza el programa |

**Utilidades:** `arrancar()` admite `raiz`, para arrancar una copia del programa (la «versión anterior») con los mismos datos y el mismo puerto.

**Cómo se simula la red:** el servidor trata como local (y autoriza siempre) lo que llega de 127.0.0.1 sin cabeceras de proxy. Para probar lo que ve un PC o un móvil de la red, las peticiones y los WebSocket llevan `X-Forwarded-For: 192.168.1.x`, que el servidor ya trata como remoto (`esLocal`). Las primeras medidas de los móviles, sin esa cabecera, salían «aceptadas» por ser locales y se han descartado.

**Sin OSC.** PlatóLive no tiene entrada ni salida OSC (no hay código ni dependencia), así que esa parte del prompt no aplica. Companion y Stream Deck usan los atajos HTTP, que sí se prueban.

**Conclusión:**
- La seguridad de lo expuesto a la red aguanta: el PIN, las claves de pulsador y las rutas de recursos se comportan bien.
- El protocolo es sólido: los zombis se cierran a los 9,6 s, los mensajes basura se ignoran y los rangos y la caché van bien.
- Los fallos son de operación:
  - nadie avisa si se desconecta el mando MIDI (PL-062);
  - tras actualizar el programa, las pantallas abiertas siguen con el código viejo (PL-063);
  - un mismo enlace de pulsador puede abrirse en dos móviles (PL-061).

## Resultados, caso por caso

| Prueba | Esperado | Medido | ¿Cumple? |
|---|---|---|---|
| Textos de la app (`/web/salida.js`) | gzip, ETag, 304 al revalidar, `no-cache` | gzip real; con `If-None-Match`, 304 sin cuerpo; sin `Accept-Encoding`, sin comprimir; `Cache-Control: no-cache` | ✓ (ETag: PL-064) |
| Medios subidos (`/recursos/…`) | Caché larga, 304 y rangos | `public, max-age=31536000, immutable`; 304; `Range: bytes=0-9` → 206 | ✓ |
| `/recursos/../../etc/passwd` | No sale del directorio | 404 | ✓ |
| Errores de la API | JSON con `error` y un código coherente | 5 de 7 en JSON. `/recursos/…` y `/api/galeria/recurso` responden 404 en **texto** (uno con cuerpo vacío) | ⚠ PL-059 |
| Cliente WebSocket que deja de contestar al ping | Fuera en < 11 s | Fuera a los **9,6 s** (ping cada 5 s) | ✓ |
| `{t:'ping'}` del cliente | `pong` con la hora | `{t:'pong', ahora, c}` | ✓ |
| WebSocket con un rol inventado (`rol=administrador`) | Ningún privilegio | Recibe `completo` con la vista **pública filtrada** (sin respuestas), como una pantalla. Mandar acciones depende del PIN (`ws.autorizado`), no del rol: desde la red, sin PIN, se rechazan | ✓ |
| Atajos desde la red sin PIN, con PIN malo, con la clave de un pulsador o con la clave como PIN | Rechazados | 403 en los cuatro | ✓ |
| Atajo desde la red con el PIN bueno (4821) | Se ejecuta | 200 | ✓ |
| Fuente de datos para vMix | JSON o XML al día, válido y escapado | Solo `/api/directo/estado`: JSON válido, `no-store`, al día en 3,7 ms. **Sin nombres de jugadores** ni formato plano; `/api/datos.json`, `/api/datos.xml`, `/vmix/datos` y `/datos.xml` dan 404 | ⚠ PL-060 |
| Móvil con una clave inventada | Rechazado con un mensaje claro | «Este enlace de pulsador no es válido. Pide uno nuevo a realización.» | ✓ |
| Móvil con la clave de otro jugador o de otro proyecto | Rechazado | Rechazado en los dos casos | ✓ |
| El mismo enlace abierto en dos móviles | Uno desplaza al otro, o aviso | **Los dos conectados**: el Directo cuenta 2 pulsadores para el jugador 0. Se registra una sola pulsación (la primera) | ⚠ PL-061 |
| Caducidad de los enlaces de pulsador | Un enlace viejo no sirve en el proyecto nuevo | Rechazado en otro proyecto. En el mismo proyecto no caduca nunca: es HMAC(secreto, proyecto:jugador). Por diseño, no es fallo; ver PL-061 | ✓ |
| MIDI: aprender | Se pulsa «MIDI» en «+100 a Ana», se toca la nota 60 y queda guardado | `{clave:'nota 60 · c1', atajo:'puntos/0/100'}` en `ajustes.midi` del proyecto | ✓ |
| MIDI: persistencia | Otra pestaña (Directo) usa el mapeo sin tocar nada | La nota suma 100 a Ana (0 → 100) | ✓ |
| MIDI: mensajes malformados (vacío, SysEx, 1 y 2 bytes, nota con velocidad 0, CC, 0xFF, 300 bytes de basura) | Nada se dispara y nada se rompe | Puntos sin cambios, 0 errores en la consola | ✓ |
| MIDI: se desconecta el mando y vuelve | Sigue al volver; el operador se entera | Al volver funciona sin recargar. **Mientras no está, el Directo no dice nada** | ⚠ PL-062 |
| Pantalla y app con la versión anterior mientras se actualiza el programa | Se reconectan y se recargan, o avisan | Se reconectan (1 salida y la app de control conectadas a la nueva), pero **siguen con el código viejo**: la app dice «v3.0.0-vieja» contra un servidor 3.16.1 y no hay ningún aviso | ⚠ PL-063 |
| OSC | — | No existe en PlatóLive | N/A |

## Hallazgos nuevos

### [PL-059] Dos rutas devuelven los errores en texto, no en JSON
- Área: servidor (HTTP)
- Severidad: S4. No afecta al directo; solo a quien integre la API (Companion, scripts).
- **Evidencia:**
  - `GET /recursos/../../etc/passwd` devuelve 404 en texto («No encontrado»);
  - `GET /api/galeria/recurso?a=x&id=y` devuelve 404 con el cuerpo vacío;
  - el resto de rutas `/api/` responden en JSON con `error`.

  Prueba: `tests/integracion/protocolo.test.js` › «PL-059…» (todo).
- **Arreglo propuesto:** que todo lo que empiece por `/api/` responda con `json(res, código, { error })`. `/recursos/` puede seguir en texto, porque lo pide el navegador, no un integrador.
- Estado: abierto (propuesta)

### [PL-060] No hay una fuente de datos plana para los títulos de vMix
- Área: integración vMix
- Severidad: S4. Es una mejora: hoy los gráficos salen por el Browser Input y no hacen falta títulos de vMix.
- **Evidencia:**
  - `/api/directo/estado` es el estado interno (`mod`, `marcador.puntos[]` …), sin los nombres de los jugadores;
  - la «Data Source» de vMix necesita filas planas (JSON o XML) para enlazarlas a un título GT.

  Prueba: «PL-060…» (todo).
- **Arreglo propuesto:** `/api/datos.json` y `/api/datos.xml` con una fila por jugador (`nombre`, `puntos`, `turno`, `posicion`) más el episodio, la escena y el crono en texto. Deben ser de solo lectura y estar bajo el mismo PIN que los atajos.
- Estado: abierto (propuesta)

### [PL-061] Un mismo enlace de pulsador sirve en dos móviles a la vez
- Área: pulsadores (móviles)
- Severidad: S3. Si alguien del público fotografía el QR de un concursante, puede pulsar por él, y el operador no tiene forma de verlo: solo aparece «2 pulsadores» en el jugador.
- **Evidencia:** la misma clave se abre en dos WebSocket desde la red; los dos quedan conectados y el Directo cuenta 2 para el jugador 0. La clave no caduca nunca (`clavePulsador` = HMAC del proyecto y el jugador). Prueba: «PL-061…» (todo).
- **Arreglo propuesto:**
  - Con una clave ya conectada, el segundo móvil desplaza al primero, que ve «Este pulsador se ha abierto en otro móvil».
  - El Directo avisa: «Pulsador de Ana: cambio de móvil».
  - Un botón «Renovar enlaces» cambia la sal de las claves de ese proyecto, y los QR viejos dejan de valer.
- Estado: abierto

### [PL-062] Si el mando MIDI se desconecta en directo, nadie avisa
- Área: Directo / MIDI
- Severidad: S3. El operador pulsa el mando y no pasa nada, sin saber por qué. Hace falta que el USB se suelte o que el mando se apague.
- **Evidencia:** `iniciarMidi` (`web/app.js`) escucha `onstatechange`, pero solo vuelve a enganchar las entradas y repintar la página de Salidas. Medido: tras desconectar, ni toast ni aviso en el Directo; al volver, funciona sin recargar (bien). Prueba: `tests/e2e/midi.test.js` › «PL-062…» (todo).
- **Arreglo propuesto:** si hay mapeos MIDI y una entrada pasa a `disconnected`:
  - aviso fijo en el Directo, «Mando MIDI "X" desconectado», junto al del PIN, que se quita al volver;
  - una línea en Comprobaciones.
- Estado: abierto

### [PL-063] Tras actualizar el programa, las pantallas y la app abiertas siguen con el código viejo
- Área: salida / app (versiones)
- Severidad: S3. Caso típico: actualizar entre ensayo y emisión sin recargar las entradas de vMix. Si el protocolo cambia entre versiones (los filtros de la 3.16 lo hicieron), una pantalla vieja puede pintar mal o no pintar algo, y nada lo indica.
- **Evidencia:**
  - se reconectan solas en ~1 s, pero no se recargan;
  - la app sigue diciendo «v3.0.0-vieja» frente al servidor 3.16.1;
  - `ctx.version` llega en cada `completo`, pero ningún cliente lo mira.

  Prueba: `tests/e2e/version-cliente.test.js` › «PL-063…» (todo).
- **Arreglo propuesto:** cada página guarda la versión con la que cargó. Si un `completo` trae otra:
  - las salidas, la capa y las pantallas se recargan solas (si no hay una transición en curso; si la hay, al acabar);
  - la app enseña un aviso fijo: «Se ha actualizado PlatóLive (3.16.1). Recarga esta pestaña»;
  - el Directo lista las pantallas que siguen con la versión vieja.
- Estado: abierto

### [PL-064] La misma ETag para la versión comprimida y la sin comprimir
- Área: servidor (HTTP)
- Severidad: S4. En local no pasa nada, porque no hay cachés intermedias. Detrás de un proxy (Cloudflare, en el modo remoto) podría servirse gzip a quien no lo pidió.
- **Evidencia:** `enviarArchivo` usa `"tamaño-mtime"` para las dos representaciones; medido: iguales. Prueba: «HTTP…» (informativo).
- **Arreglo propuesto:** añadir `-gz` a la ETag cuando se envía comprimido, y mandar `Vary: Accept-Encoding` también en la respuesta sin comprimir (hoy solo va en la comprimida).
- Estado: abierto (propuesta)

## Resumen de hallazgos abiertos tras la Fase 8

| Severidad | Abiertos |
|---|---|
| S2 | PL-001, PL-002, PL-004, PL-005, PL-008, PL-017, PL-018, PL-038, PL-039, PL-051, PL-055 |
| S3 | PL-009, PL-010 (propuesto S2), PL-011 (dudoso), PL-012, PL-019, PL-021…PL-025, PL-027, PL-029…PL-034, PL-040…PL-044, PL-047, PL-050, PL-052, PL-054, PL-056, PL-057, **PL-061, PL-062, PL-063** |
| S4 | PL-006, PL-013, PL-014, PL-015 (no se arregla), PL-020, PL-026, PL-028, PL-035…PL-037, PL-045, PL-046, PL-048, PL-049, PL-053, PL-058, **PL-059, PL-060, PL-064** |
