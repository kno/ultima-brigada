# Feature: ÚLTIMA BRIGADA — run & gun para navegador
Juego 2D original (HTML5 Canvas + WebAudio, sin dependencias) que cumple las consignas del concurso.
Pila: JavaScript ES modules, gráficos y audio 100% procedurales.

## Specs
- S1 "Videojuego 2D de desplazamiento lateral (Run & Gun)." "Estética retro, pixel art de 8 o 16 bits." "Ambientación, personajes y universo originales." "Jugable desde el navegador."
- S2 "Mínimo **3 personajes seleccionables**." "Cada personaje debe tener habilidades, atributos y apariencia diferentes." "Animaciones de movimiento, salto, disparo, daño y muerte."
- S3 "Correr, saltar y agacharse." "Disparar en múltiples direcciones." "Plataformas y obstáculos." "Sistema de colisiones." "Tres vidas por partida." "Invulnerabilidad temporal al recibir daño." "Checkpoints."
- S4 "Disparo convencional." "Disparo múltiple." "Láser." "Lanzallamas." "Lanzacohetes." "Además, deberán existir potenciadores de velocidad, protección y vidas adicionales."
- S5 "Cada nivel debe tener una ambientación diferente y agregar alguna dificultad o mecánica nueva." (10 niveles: Selva, Ciudad destruida, Cavernas, Base militar, Desierto, Montaña nevada, Fábrica, Laboratorio, Nave espacial, Fortaleza final)
- S6 "Mínimo 8 tipos de enemigos con comportamientos diferentes." "Enemigos terrestres, voladores y a distancia." "**Un jefe al final de cada nivel.**" "Cada jefe debe tener un patrón de ataque diferente." "El jefe final debe tener al menos tres fases."
- S7 "Pantalla de inicio." "Selector de personajes." "Instrucciones y controles." "HUD con vidas, arma, puntuación y nivel." "Menú de pausa." "Pantalla de Game Over." "Pantalla de victoria." "Ranking local de puntuaciones."
- S8 "Música de estilo retro." "Efectos de sonido para disparos, explosiones, saltos y daño." "Música especial para los jefes." "Posibilidad de silenciar el juego."
- S9 "El juego debe ser completamente funcional y poder terminarse." "No se permite copiar personajes, mapas, música ni recursos originales de otros videojuegos."
- S10 Extras: "Multijugador cooperativo local." "Compatibilidad con joystick." "Compatibilidad con dispositivos móviles." "Escenarios destructibles." "Secretos y niveles ocultos." "Sistema de logros." "Cinemáticas e historia." "Código Konami con alguna sorpresa original."
- S12 "Quiero que en vez de Pixel Art sea más orgánico, más tipo cómic, líneas redondeadas, colores pastel, etc." Decisión del usuario: "Cartoon 16 bits pastel" — rejilla de píxeles a doble resolución, siluetas redondeadas, contornos gruesos de cómic, sombreado suave y paleta pastel (mantiene S1).
- S11 Entrega: "Nombre del videojuego." "Enlace para jugar directamente desde el navegador." "Repositorio de GitHub." "Tecnologías utilizadas." "Herramientas de IA utilizadas." "Tiempo de desarrollo." (README)

## Tasks
- T1 S1,S7,S8 núcleo: gráficos/fuente bitmap, audio chiptune, input (teclado/gamepad/táctil), bucle — inline
- T2 S2,S3,S4 jugador, personajes, armas, potenciadores, colisiones — inline
- T3 S5,S6 niveles+trampas inline (src/level.js, src/world.js); enemigos+jefes (src/enemies.js, src/bosses.js) — inline (delegación no disponible)
- T4 S7,S10 HUD+sesión+escena play inline (src/world.js, src/main.js); resto de escenas (src/scenes.js) — inline (delegación no disponible)
- T6 S12 reestilizado cartoon pastel: gfx (escala 2x, contornos, texto), tiles, fondos, rig, enemigos, jefes, partículas, HUD — inline
- T5 S9,S11 verificación en navegador (Playwright) + README — inline

## Log
- L1 Petición original del usuario: consignas del concurso (estilo, personajes, mecánicas, armas, 10 niveles, enemigos/jefes, interfaz, sonido, reglas técnicas, puntos extra, criterios, entrega) — texto completo en la conversación.
- L2 El repo git padre era el volumen entero; se creó un repo propio en /Volumes/Externo/contra (rama main).
- L3 Contexto del padre superó el backstop (165k): enemigos/jefes y escenas UI se delegan a dos workers con contrato en odd/api.md.
- L4 Delegación rechazada: 'Writer session Git authority changed' (git init en subdirectorio requiere /reload). Se continúa inline.
- L5 Usuario: "Antes de seguir, por lo que veo en las capturas, no me están gustando los gráficos. Quiero que en vez de Pixel Art sea más orgánico, más tipo cómic, líneas redondeadas, colores pastel, etc."
- L6 Decisión (ask_user_choice): "Cartoon 16 bits pastel (recomendada)".
- L7 Usuario: "aunque no cumplamos, vamos a intentar hacer este diseño: [Image#1]" (referencia: cartoon vivo, cielo azul, bosques en capas, castillo y cascada, tierra con adoquines redondeados, hierba con flecos, HUD azul marino con borde dorado, monedas). Se acepta alejarse del pixel art estricto.
- L8 Usuario: "no, los gráficos siguen siendo pobres, deben ser como los de la captura que te he adjuntado, aunque tengamos que olvidarnos de la resolución fijada". Decisión: arte generado con IA (Pollinations, clave en pollinations.txt, ignorada por git); el usuario cargó 2 € y se eligió microsoft/mai-image-2.7-flash tras comparar 4 modelos.
- L9 Evidencia: prueba de jefes simulada (bláster, puntería perfecta) — los 10 jefes mueren sin errores; vida de jefes x2. Flujo título→selector→historia→briefing→juego→pausa verificado con Playwright.
- L10 Usuario: "una regla nueva: usar inglés para el código y nombres de assets". Aplicado: ids de personaje rayo/yunque/sombra/tosti → bolt/anvil/shade/toasty (código, storage, assets hero_*); textos en pantalla siguen en español.
- L11 Evidencia: suelos continuos (patrón + base opaca), avisos de logro en esquina inferior derecha, pose diagup a 36 de altura; 10 jefes dibujados con arte; disparos salen del cañón en 4 direcciones x 4 personajes. Sin errores en Playwright.
- L12 Usuario: publicar "GitHub público + GitHub Pages", tiempo "Aproximadamente 1 día". Publicado en https://kno.github.io/ultima-brigada/ (repo kno/ultima-brigada); partida verificada en la URL pública sin errores.
- L13 Usuario: "cuando el personaje camina mirando hacia arriba en el no está animado de que se muevan los pies". Causa: la pose up/diagup era fija. Fix: 24 fotogramas uprun1-3/diagrun1-3 (2 regenerados con seed 23 por incoherencia) y ciclo en groundFrame(); verificado en Playwright (diagrun1→2→3 al andar con arriba+derecha).
- L14 Usuario: "eh creo que no has comprobado la animación no es correcta no parece que esté andando solo hacen una especie de glitch". Causa: fotogramas sueltos generados por separado = misma zancada con dibujo distinto. Fix: ciclos de 4 fotogramas desde una hoja de sprites por pose (run, diagrun) con recorte robusto (motas, 5 figuras, figuras juntas, viñeteado); recto-arriba al andar usa pose fija. Verificado fotograma a fotograma en el juego para los 4 personajes y disparando.
- L15 Usuario: "en el nivel uno hay una zona que no se puede pasar porque hay un recuadro que es demasiado alto para saltar sobre él". Causa: montículo del secreto de 4 tiles (64 px) > apex de salto (56-64 px). Fix: 3 tiles. RED: los 4 personajes bloqueados en col 124; GREEN: los 4 lo superan; barrido de los 11 niveles sin paredes >=4 tiles fuera de la arena.
- L16 Usuario: "el jefe final al menos el de la primera pantalla no tiene animaciones necesitamos que tenga animaciones para que se note cuando está lanzando y todo eso". Fix: animación común en Boss (respiración, temblor+brillo rojo de aviso 0,5 s al empezar cada ataque, retroceso al disparar); Raíz Madre con hoja de 4 poses (reposo, preparación con ojo abierto, golpe, rugido), semillas con 0,35 s de preparación previa, vulnerable solo con el ojo visible (poses 2 y 4), hitbox alineada al ojo. Verificado: capturas por estado, 10 jefes derrotables en simulación (RM 32 s), sin errores.
- L17 Usuario: "cómo podríamos mejorar los sonidos" → eligió "4. Muestras CC0 (Kenney)"; luego "abre un navegador y descargalas tú". Descargados con Chromium 4 packs Kenney CC0 (impact, sci-fi, digital, interface) a assets/raw/audio (ignorado). tools/sfx.py + sfx_map.json: 33 efectos, 128 MP3 mono (1 MB) con variantes y ±6 % de tono; respaldo sintetizado. Verificado: 127 MP3 cargados y reproducidos en juego; sin manifiesto el juego sigue sin errores. Créditos y README actualizados.
- L18 Usuario: "hay forma de generar sonidos y música más profesional?" → "Prueba primero (1 pista + 3 efectos)". Tras "actualizado" (clave con saldo de pago): música nivel 1 (elevenlabs/music-v2.5, 45 s, 149.75 bpm, bucle 12.72–43.17 en compás + fundido 0,3 s) y 3 efectos (carga de jefe, rugido de Raíz Madre, explosión de jefe) con eleven-text-to-sound-v3. Verificado en navegador: pista en bucle desde 13,02 s, carga antes de cada ataque, rugido, explosión al morir; sin errores.
