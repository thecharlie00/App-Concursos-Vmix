# Pruebas de PlatóLive

`npm test` lo pasa todo. Cada carpeta:

| Carpeta | Qué va |
|---|---|
| `unit/` | Funciones puras con `node:test` (esquema de transiciones, planificador, almacén, filtro de respuestas…) |
| `modulos/` | Cada concurso y el motor con una `Partida` en memoria |
| `integracion/` | Servidor real en un puerto al azar + clientes WebSocket. `ejecutar.js` arranca uno compartido |
| `e2e/` | Navegador headless por Chrome DevTools Protocol (CDP nativo). `e2e/py/` son los guiones antiguos de Playwright, manuales |
| `caos/` | Fallos inyectados |
| `rendimiento/` | Medidas y pruebas de resistencia |
| `fixtures/` | Proyectos de ejemplo e `inventario.json` |
| `utilidades/` | Inventario, datos de prueba (`sembrar.js`) y, más adelante, reloj falso, cliente de prueba y mezcladores falsos |

`INVENTARIO.md` es la matriz de cobertura: se regenera con `node tests/utilidades/inventario.js` y `npm test` falla si hay acciones nuevas sin inventariar.
