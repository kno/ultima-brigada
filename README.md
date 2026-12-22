# ÚLTIMA BRIGADA

Run & gun 2D de desplazamiento lateral para navegador. Año 2097: la **Flora Gris**, una planta de óxido y circuitos, ha injertado sus raíces en máquinas y personas. Cuatro rebeldes cruzan diez zonas hasta la Ciudadela Óxido para derrotar a **Madre Óxido**.

## Jugar

- **En línea:** https://kno.github.io/ultima-brigada/
- **Repositorio:** https://github.com/kno/ultima-brigada
- **En local:** sirve la carpeta con cualquier servidor estático y abre `index.html`:

  ```bash
  python3 -m http.server 8000   # luego abre http://localhost:8000
  ```

## Controles

| Acción | 1 jugador | Cooperativo J1 | Cooperativo J2 | Mando |
|---|---|---|---|---|
| Mover / apuntar | Flechas o WASD | WASD | Flechas | Cruceta / stick |
| Saltar | Z, K, Espacio | K | `.` o Num2 | A |
| Disparar | X, J | J | `,` o Num1 | X / B |
| Especial | C, L | L | `/` o Num3 | Y / RB |
| Pausa | Enter, Esc, P | Esc, P | Enter | Start |

Apunta en 8 direcciones (arriba, diagonales; abajo en el aire). Pulsa abajo en el suelo para agacharte. **M** silencia el juego. En el móvil aparecen un joystick y botones táctiles.

## Contenido

- **4 personajes** con atributos, vida y habilidad propios: Rayo (doble salto), Yunque (onda sísmica), Sombra (esquiva invulnerable) y **Capitán Tosti**, que se desbloquea con el código Konami (↑↑↓↓←→←→BA en la pantalla de inicio).
- **5 armas:** bláster, abanico (disparo múltiple), láser perforante, llamarada (lanzallamas) y cohetes teledirigidos.
- **Potenciadores:** velocidad, escudo, vida extra, botiquín y monedas.
- **10 niveles** con mecánicas propias: selva, ciudad en ruinas (francotiradores en ventanas y cascotes), cavernas (plataformas móviles), base militar (láseres, torretas y minas), desierto (vehículos), glaciar (hielo resbaladizo y carámbanos), forja (cintas y prensas), laboratorio (ácido y mutantes que se dividen), nave espacial (gravedad reducida) y fortaleza final.
- **13 tipos de enemigos** terrestres, voladores y a distancia, y **10 jefes** con patrones distintos. El jefe final tiene 3 fases.
- Checkpoints, tres vidas, invulnerabilidad temporal, muros secretos destructibles, **nivel oculto** (Bóveda Dorada), combos, **14 logros**, ranking local, historia con cinemáticas, cooperativo local para 2 jugadores y soporte de mando y móvil.

## Tecnologías

- HTML5 Canvas 2D + JavaScript (ES modules), sin motor ni dependencias.
- Web Audio API: música chiptune sintetizada en tiempo real (procedural).
- Efectos de sonido: packs CC0 de [Kenney](https://kenney.nl) (*Impact Sounds*, *Sci-Fi Sounds*, *Digital Audio* e *Interface Sounds*), recortados y normalizados con `tools/sfx.py` (ffmpeg). Si no se cargan, el juego usa efectos sintetizados.
- `localStorage` para el ranking, los logros y los desbloqueos.
- Pipeline de arte en Python (Pillow): generación, recorte del fondo y conversión a WebP (`tools/`).

## Herramientas de IA

- **Claude (Anthropic)** en el arnés Pi «el Gentleman»: diseño, programación y pruebas automáticas con Playwright.
- **Pollinations.ai** con el modelo `microsoft/mai-image-2.7-flash`: todas las ilustraciones (personajes, enemigos, jefes, fondos, objetos y cinemáticas). Los prompts están en `tools/assets.json`.
- **Pollinations.ai** con modelos de ElevenLabs: el tema musical del nivel 1 (`elevenlabs/music-v2.5`) y los sonidos de jefe (carga de ataque, rugido y explosión final, `elevenlabs/eleven-text-to-sound-v3`). `tools/music.py` prepara el bucle de la música (intro + bucle en compás) y `tools/sfx.py` recorta y normaliza los efectos.

Para regenerar el arte, deja tu clave de Pollinations en `pollinations.txt` (está en `.gitignore`) y ejecuta:

```bash
python3 tools/gen.py tools/assets.json assets/raw
python3 tools/process.py
```

## Tiempo de desarrollo

Aproximadamente 1 día.
