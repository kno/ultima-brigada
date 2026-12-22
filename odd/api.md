# ÚLTIMA BRIGADA — API interna para workers

Juego en JavaScript ES modules puro (sin dependencias, sin build). Canvas interno 384x216 (`W`,`H` en `src/gfx.js`), escalado con pixelated.
Todo el arte y el sonido son procedurales (código). Nada de assets externos. Textos de pantalla en español; el código y los comentarios en inglés.

## Módulos existentes (léelos antes de escribir)
- `src/gfx.js`: `ctx` (contexto principal), `W`,`H`, `text(str,x,y,color,align('l'|'c'|'r'),scale,shadow)` fuente bitmap 5x7 (mayúsculas, acentos, ¡¿, ♥ ★ ▶ ◀ ▲ ▼), `wrap(str,maxChars)`, `rect(x,y,w,h,color)`, `sprite(key,w,h,drawFn(g))` caché de sprite con contorno automático de 1px (el lienzo mide w+2,h+2; dibuja en 0..w,0..h), `drawSprite(img, centerX, feetY, flip, flash)`, `flipped`, `shade(hex,f)`, `makeCanvas(w,h)`, `ditherBands`, `rng(seed)`.
- `src/audio.js`: `sfx(name)` (shoot, spread, laser, flame, rocket, jump, land, hit, clank, hurt, die, explode, bigexplode, pickup, weapon, oneup, shield, speed, checkpoint, menu, select, pause, bosshit, warn, block, slam, dash, enemyshot, achieve, konami, secret, coin), `playSong(song(name))`, `stopMusic()`, `toggleMute()`, `toggleMusic()`, `isMuted()`, `isMusicOn()`, `initAudio()`. Canciones: title, select, story, l1..l10, bonus, boss, finalboss, clear, gameover, victory.
- `src/input.js`: `input.menu.pressed.{up,down,left,right,confirm,back}`, `input.players[i].pressed/held.{left,right,up,down,jump,shoot,special,pause}`, `input.konami` (bool, poner a false al consumirlo), `input.coop`, `input.padCount`, `input.touchActive`.
- `src/data.js`: `CHARS` (rayo, yunque, sombra, tosti secreto), `CHAR_ORDER`, `WEAPONS`, `LEVELS[10]` ({name, sub, boss, tip}), `BONUS_LEVEL`, `STORY_INTRO`, `STORY_END` (páginas {scene, text}), `BRIEFINGS[10]`.
- `src/storage.js`: `getScores()`, `qualifies(score)`, `addScore({name,score,level,char})`, `ACHIEVEMENTS`, `getAch()`, `unlock(id)`, `getUnlocks()`, `setUnlock(id)`.
- `src/rig.js`: `rigSprite(key, {pal, style, pose, frame, aim, bulk, gun})` humanoide pixel 24x28 (poses: stand, run(frame 0-5), jump, crouch, hurt, dead(frame 0/1); styles: spiky, bandana, hood, toaster, grunt, heavy; aim 0 frente,1 diag arriba,2 arriba,3 diag abajo,4 abajo). Mira a la derecha; usa flip para la izquierda.
- `src/level.js`: `TS=16`, `T` (tipos de tile), `isSolid`, `THEMES`, `backgrounds(theme)` → {sky, far, mid} canvases, `tileSet(theme)`.
- `src/projectiles.js`: `Particle(x,y,vx,vy,life,color,size,grav,kind('sq'|'grow'|'shrink'))`, `EBullet`.
- `src/entity.js`: clase base `Enemy`, `registerEnemy(type, Class)`, `registerBoss(type, Class)`, `Item`, `Pod`.
- `src/world.js`: clase `World` (ver abajo).

## World (lo que un enemigo/jefe puede usar)
`world.t` tiempo, `world.grav` gravedad px/s², `world.cam {x,y}` (vista 384x216), `world.players` (Player: `x,y,w,h,cx,cy,alive,vx,vy,face,hurt(dmg)`), `world.enemies` (push para invocar adds), `world.particles` (push Particle), `world.diff` (1..1.8 escala de dificultad), `world.lvl.arenaX`, `world.ph` alto del nivel en px.
Métodos: `nearestPlayer(x,y)`, `fireE(x,y,vx,vy,{r,color,grav,life,dmg,kind('orb'|'shard'|'beam'|'rock'),passWalls,ax,ay,onDeath(world,bullet)})`, `explode(x,y,radius,{small, hurtPlayers, noSound})`, `spark(x,y,color)`, `shakeCam(a)`, `moveBody(body,dt)` (colisión con tiles; pone `onGround`, `hitWall`, `hitCeil`), `solidAtPx(x,y)`, `tileAt(tx,ty)`, `spawnEnemy({type,x,y,...})` (x centro, y pies), `addText(s,x,y,color)`, `onScreen(x,y,w,h,margin)`, `overlap(a,b)`.

## Clase base Enemy (`src/entity.js`)
`constructor(world, spawn, w, h)` — `spawn.x` = centro x, `spawn.y` = y de los pies (parte superior del suelo). Coloca `this.x = spawn.x - w/2`, `this.y = spawn.y - h` (esquina superior izquierda).
Campos: `hp,maxHp` (usa `this.setHp(n)`: escala por dificultad, y en jefes por `bossHpMul`), `score`, `t`, `flash` (>0 → dibujar en blanco), `dead`, `face` (-1/1), `vx,vy`, `gravity` (bool), `contact` (daña al tocar), `contactDmg`, `invuln` (balas rebotan con "clank"), `flying`, `dropChance`, `persist`.
Métodos: `update(dt)` → llama `behave(dt)`; `physics(dt)` (gravedad + moveBody); `hit(dmg)`; `die()` (explosión + puntos + evento); `shootAt(speed, opts, tx?, ty?, sx?, sy?)`; `target()`; `facePlayer()`; `onScreen()`; `draw()` (dibuja en coordenadas de MUNDO; la cámara ya está aplicada con translate). Opcional `hitbox()` → {x,y,w,h} si la zona vulnerable no es todo el cuerpo.
Para dibujar: crea sprites con `sprite('clave-unica', w, h, g => {...})` (se cachean por clave; incluye en la clave el frame de animación) y píntalos con `drawSprite(img, this.cx, this.y + this.h + 1, this.face < 0, this.flash > 0)`.

## Jefes
`constructor(world, arenaX, groundY)`: la arena ocupa x ∈ [arenaX, arenaX+384], suelo en `groundY` (px), techo en algunos temas a y=32. Los jugadores entran por la izquierda; coloca el jefe a la derecha. Pon `this.isBoss = true` ANTES de `setHp`, `this.persist = true`, `this.gravity` según convenga, `this.score` (5000+), opcional `this.phaseName` (texto que se muestra junto a la barra de vida). El mundo detecta `boss.dead` y cierra el nivel solo. Al morir, `die()` de la base ya hace explosión y puntuación.
Sé justo: telegrafía los ataques (parpadeo, aviso, pausa de ~0.4-0.8 s), deja huecos para esquivar, y que el jefe 1 sea fácil y el 10 difícil. Gravedad del nivel 9 = 0.55× (ya está en `world.grav`).

## App / escenas (`src/main.js`)
`app.go(name, data)` cambia de escena: llama `scenes[name].enter(data)`; luego cada frame `update(dt)` y `draw()`.
`app.newGame({chars:[...], coop})` crea la sesión y arranca (intro → briefing del nivel 1). `app.startLevel(idx)` crea el World y entra en 'play'. `app.session` (score, levelIdx, players[{char,lives,weapon}], coop). `app.world`. `app.toast(title, desc)` muestra un aviso de logro. `app.achieve(id)` desbloquea un logro (y hace toast si es nuevo). `app.continueGame()` reintenta el nivel actual con 3 vidas y puntuación a 0. `app.nextLevel()` avanza (o termina el juego). `app.quitToTitle()`.
La escena 'play' la implementa main.js; al pausar llama `app.go('pause')`; al completar el nivel `app.go('levelclear', {stats})`; en game over `app.go('gameover')`.
