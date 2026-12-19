# GLOBAL FOOTBALL 26

Simulador de fútbol 3D independiente para navegador, desarrollado con PlayCanvas Engine y JavaScript. El proyecto está pensado para funcionar desde GitHub Pages y navegadores modernos, con especial atención al rendimiento en Chromebook.

> Proyecto independiente y no oficial. No está afiliado a FIFA, EA Sports ni a ninguna federación. Los nombres, identidades visuales y recursos del juego deben ser originales o contar con autorización.

## Prototipo 0.1

Incluye:

- Escena 3D con campo, líneas, áreas, porterías, estructura de estadio e iluminación.
- 22 futbolistas representados con modelos geométricos originales.
- Dos selecciones configurables desde el modo Partido rápido.
- Modo Mundial 2026 con las 48 selecciones clasificadas y los 12 grupos del sorteo final.
- Selección de una nación para disputar sus tres partidos de grupo dentro del campo 3D; los demás encuentros se simulan.
- Tablas de grupo con PJ, victorias, empates, derrotas, GF, GC, diferencia de goles y puntos.
- Clasificación de los dos primeros y los ocho mejores terceros a la ronda de 32.
- Eliminatorias de ronda de 32, octavos, cuartos, semifinales, tercer puesto y final; los empates eliminatorios se deciden por penales simulados.
- Control de un futbolista con cámara televisiva elevada.
- Movimiento con teclado, carrera y controles táctiles.
- Balón con velocidad, gravedad simplificada, rebote y fricción.
- Pase, pase al hueco, disparo, presión y cambio de jugador.
- Comportamiento básico de compañeros y rivales mediante IA sencilla.
- Detección de goles, marcador, cronómetro acelerado y final del partido.
- Minimapa con posiciones de los jugadores y del balón.

## Controles

| Acción | Teclado |
| --- | --- |
| Mover | W, A, S, D o flechas |
| Correr | Shift |
| Disparar | Espacio |
| Pase | X |
| Pase al hueco | C |
| Cambiar jugador | Q |
| Presionar/recuperar | E |
| Pausar | Esc |

En pantallas táctiles aparecen controles en pantalla.

## Ejecutar

No necesita instalación ni proceso de compilación para esta versión. Abre index.html desde un servidor web, por ejemplo GitHub Pages. El motor PlayCanvas se importa desde jsDelivr.

Para publicar mediante GitHub Actions:

1. En el repositorio, abre Settings → Pages.
2. En Build and deployment, selecciona GitHub Actions como fuente.
3. Haz un push a main o ejecuta manualmente el workflow Deploy GitHub Pages.
4. Abre la URL de Pages que GitHub muestre en Settings → Pages.

## Estado y limitaciones

Esta es una primera prueba jugable, no un simulador de fútbol terminado. Las reglas avanzadas todavía están pendientes:

- Fuera de juego y reinicios correctos con posición de todos los jugadores.
- Faltas, ventaja, tarjetas, tiros libres y penaltis.
- Saques de banda, de meta y de esquina con las reglas completas.
- Sustituciones, lesiones, árbitros asistentes y VAR.
- Tácticas completas, formaciones editables y comportamiento individual avanzado.
- Modelos humanos detallados, animaciones, público y audio de estadio.
- El Mundial usa los grupos oficiales, pero el emparejamiento de la ronda de 32 se genera dentro del juego y no reproduce todo el cuadro oficial partido por partido.
- Los partidos de las otras selecciones y las tandas de penales son simulaciones automáticas, no partidos jugados en el campo 3D.
- Los desempates de la tabla usan puntos, diferencia de goles, goles a favor y victorias; no se han incorporado todos los criterios disciplinarios y de enfrentamientos directos de un reglamento oficial.

El cronómetro del prototipo comprime un partido de 90 minutos en seis minutos reales. Las reglas IFAB deberán incorporarse y probarse de forma individual antes de presentar el juego como una simulación reglamentaria completa.

## Estructura

- index.html
- styles.css
- src/main.js
- .github/workflows/deploy-pages.yml
- README.md

## Tecnología

- PlayCanvas Engine — MIT.
- JavaScript ES Modules.
- HTML y CSS.
- jsDelivr para cargar una versión fijada del motor.

## Licencia del proyecto

Este repositorio publica su código original bajo MIT. La licencia del motor PlayCanvas y las licencias de cualquier recurso externo siguen siendo las de sus respectivos autores.
