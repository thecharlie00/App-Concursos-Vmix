# Antes o después · ¿En qué orden pasó? 2026

Gráfico de concurso para **vMix** de la sección *Antes o después* del programa **Descubriendo Leyendas**.

El invitado ve fotos de cosas que han pasado en 2026, cada una con una letra (A, B, C…). Cuando dice una letra, realización la ilumina y la revela: el panel gira y muestra en qué posición pasó (1r, 2n, 3r…), al estilo de los paneles de *La Ruleta de la Fortuna*. Al final, las fotos se recolocan en el orden correcto.

![Comparativa con la intro del programa](docs/Comparativa_estetica.jpg)

## Qué incluye

Todo funciona con un solo archivo, `index.html`, sin instalar nada y sin internet (las tipografías van dentro).

| Vista | Para qué sirve | Quién y cuándo |
|---|---|---|
| **Preparar** | Cargar las fotos (arrastrar y soltar), ordenarlas, poner títulos, fechas, rótulos y guardar `config.js` | Producción, antes del programa |
| **Pantalla** | El gráfico que sale al aire, como entrada *Web Browser* de vMix | Se monta una vez en vMix |
| **Control** | Panel de realización: presentar, iluminar, revelar, ordenar, deshacer, cambiar de diseño y rótulos | Realización, en directo |
| **Guía** | Instrucciones paso a paso y solución de problemas | Técnicos, antes del primer ensayo |

### Funciones

- Estética de la intro y las cortinillas de *Descubriendo Leyendas*: ciudad de noche, focos, neón rosa y bombillas.
- Animaciones de directo: entrada del tablero, focos que apuntan a la foto, redoble, revelado con destello y chispas, final con confeti.
- Efectos de sonido generados por la propia app, con volumen ajustable.
- Dos diseños, que se cambian en directo:
  - Concurso a **pantalla completa**.
  - **Pantalla dividida**: invitado · concurso · presentadores, con rótulos editables en directo. Las ventanas pueden ir con foto fija o con hueco transparente para las cámaras de vMix.
- Para el directo:
  - Indicador de conexión con vMix y modo ensayo.
  - Deshacer (Ctrl+Z).
  - Comprobaciones antes de emitir.
  - Aviso si el panel y la pantalla usan configuraciones distintas.
  - Guías de encuadre para colocar las cámaras.

## Uso rápido

1. Copia la carpeta en el PC de vMix, por ejemplo en `C:\Concurso2026`.
2. Abre `index.html` con Chrome o Edge → **Preparar**: arrastra las fotos, ordénalas y guarda `config.js` en esta carpeta.
3. En vMix:
   - Activa *Settings → Web Controller* (puerto 8088, sin contraseña).
   - Añade *Add Input → Web Browser* con `file:///C:/Concurso2026/index.html?modo=pantalla` y llama a la entrada **CONCURSO**.
4. Abre `index.html` → **Control** y comprueba que el indicador dice «vMix conectado».

La guía completa, con capturas de cada paso, está en [`GUIA_TECNICO.pdf`](GUIA_TECNICO.pdf). También está dentro de la app (vista **Guía**).

## Cómo funciona

El panel de control envía cada cambio a vMix con su API (`BrowserNavigate`), poniendo el estado del concurso en la parte `#` de la URL de la entrada. La pantalla lee ese estado y se anima. Si la entrada de vMix se recarga, vuelve exactamente al mismo estado (botón **Reenviar estado**).

## Archivos

```
index.html              La aplicación (las cuatro vistas)
config.js               Fotos, textos y opciones (lo genera Preparar)
fotos/                  Fotos de ejemplo
GUIA_TECNICO.pdf        Guía del técnico con capturas
LEEME.txt               Resumen rápido
LICENCIAS_FUENTES.txt   Licencias de las tipografías
docs/                   Demos en vídeo y comparativa estética
```

## Licencias

Tipografías incluidas: Pacifico y Fraunces, ambas con licencia SIL Open Font License 1.1 (ver `LICENCIAS_FUENTES.txt`).
