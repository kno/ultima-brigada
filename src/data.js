// Static game data: characters, weapons, level metadata, story.
export const CHARS = {
  rayo: {
    id: 'rayo', name: 'RAYO', full: 'LÍA "RAYO" FERRÁN', hp: 3, speed: 104, jump: 340, fireMul: 0.8, dmgMul: 0.9,
    ability: 'doublejump', abilityName: 'DOBLE SALTO',
    desc: 'Exmensajera de Neópolis. La más rápida de la brigada y dispara a ráfagas veloces.',
    stats: { VEL: 5, FUE: 2, DEF: 2 },
    pal: { skin: '#f2b38a', hair: '#ffd23f', hair2: '#e09a12', suit: '#1fb5a8', suit2: '#0f6f73', acc: '#ff5a36', boot: '#37324a', visor: '#9ff7ff' },
  },
  yunque: {
    id: 'yunque', name: 'YUNQUE', full: 'BRUNO "YUNQUE" ALDAZ', hp: 5, speed: 82, jump: 318, fireMul: 1.1, dmgMul: 1.5,
    ability: 'slam', abilityName: 'ONDA SÍSMICA',
    desc: 'Herrero de la resistencia. Lento pero aguanta como nadie y pega muy fuerte.',
    stats: { VEL: 2, FUE: 5, DEF: 5 },
    pal: { skin: '#c98a62', hair: '#6b3d24', hair2: '#4a2716', suit: '#7c8a3a', suit2: '#4d5722', acc: '#d8332b', boot: '#3a2a20', visor: '#ffe9a8' },
  },
  sombra: {
    id: 'sombra', name: 'SOMBRA', full: 'KAI "SOMBRA" NAVARRO', hp: 3, speed: 94, jump: 335, fireMul: 1, dmgMul: 1.1,
    ability: 'dash', abilityName: 'ESQUIVA FANTASMA',
    desc: 'Infiltrado silencioso. Su esquiva lo vuelve intangible un instante.',
    stats: { VEL: 4, FUE: 3, DEF: 3 },
    pal: { skin: '#e6c0a0', hair: '#4b2a7a', hair2: '#2c1650', suit: '#3c3360', suit2: '#221c3c', acc: '#b04cff', boot: '#18142a', visor: '#47f0ff' },
  },
  tosti: {
    id: 'tosti', name: 'TOSTI', full: 'CAPITÁN TOSTI', hp: 4, speed: 92, jump: 330, fireMul: 0.9, dmgMul: 1.2,
    ability: 'hover', abilityName: 'PLANEO CRUJIENTE', secret: true,
    desc: 'Una tostadora militar con conciencia propia. Dispara tostadas. Nadie sabe por qué.',
    stats: { VEL: 3, FUE: 4, DEF: 4 },
    pal: { skin: '#d9dde6', hair: '#e8a85a', hair2: '#b06e2a', suit: '#aab2c2', suit2: '#6f7889', acc: '#ff4f6d', boot: '#3a3f4c', visor: '#7dff8a' },
  },
};
export const CHAR_ORDER = ['rayo', 'yunque', 'sombra', 'tosti'];

export const WEAPONS = {
  N: { id: 'N', name: 'BLÁSTER', color: '#ffe066', rate: 0.14 },
  M: { id: 'M', name: 'ABANICO', color: '#ff7a3d', rate: 0.26 },
  L: { id: 'L', name: 'LÁSER', color: '#57e8ff', rate: 0.32 },
  F: { id: 'F', name: 'LLAMARADA', color: '#ff4b1f', rate: 0.05 },
  R: { id: 'R', name: 'COHETES', color: '#b6ff4a', rate: 0.5 },
};
export const WEAPON_ORDER = ['N', 'M', 'L', 'F', 'R'];

export const LEVELS = [
  { name: 'SELVA ESMERALDA', sub: 'La Flora Gris brota entre los árboles.', boss: 'RAÍZ MADRE', tip: 'Dispara en 8 direcciones con las flechas.' },
  { name: 'RUINAS DE NEÓPOLIS', sub: 'Francotiradores acechan desde las ventanas.', boss: 'HALCÓN DE CHATARRA', tip: 'Cuidado con los cascotes que caen.' },
  { name: 'CAVERNAS DE CUARZO', sub: 'Plataformas que no se están quietas.', boss: 'GUSANO DE CUARZO', tip: 'Las plataformas móviles te llevan consigo.' },
  { name: 'BASTIÓN HIERRO-7', sub: 'Trampas láser y torretas automáticas.', boss: 'CENTINELA H-7', tip: 'Los láseres parpadean antes de activarse.' },
  { name: 'DUNAS DE ÓXIDO', sub: 'Vehículos injertados a toda velocidad.', boss: 'ESCORPIÓN ÓXIDO', tip: 'Salta sobre los buggies o destrúyelos.' },
  { name: 'PICO GLACIAR', sub: 'El hielo resbala. Mide bien tus pasos.', boss: 'TITÁN DE ESCARCHA', tip: 'Sobre hielo cuesta frenar.' },
  { name: 'FORJA AUTOMÁTICA', sub: 'Cintas transportadoras y prensas.', boss: 'MARTILLO PRIME', tip: 'Las cintas te empujan: aprovéchalas.' },
  { name: 'LABORATORIO GÉNESIS', sub: 'Mutantes que se dividen al morir.', boss: 'QUIMERA G-0', tip: 'Evita los charcos de ácido.' },
  { name: 'ARCA ORBITAL', sub: 'Gravedad reducida. Saltos enormes.', boss: 'NÚCLEO ORBITAL', tip: 'En el vacío no hay suelo: no caigas.' },
  { name: 'CIUDADELA ÓXIDO', sub: 'El corazón de la Flora Gris.', boss: 'MADRE ÓXIDO', tip: 'Tres fases. Una sola brigada.' },
];
export const BONUS_LEVEL = { name: 'BÓVEDA DORADA', sub: 'Nivel oculto: ¡recoge todo antes de que se cierre!', boss: null, tip: 'Tienes 30 segundos.' };

export const STORY_INTRO = [
  { scene: 'city', text: 'AÑO 2097. UN METEORITO GRIS CAE SOBRE NEÓPOLIS. DE SU INTERIOR BROTA LA FLORA GRIS: UNA PLANTA HECHA DE ÓXIDO Y CIRCUITOS.' },
  { scene: 'bloom', text: 'LA FLORA INJERTA RAÍCES EN MÁQUINAS Y PERSONAS. LOS LLAMAMOS "INJERTOS". OBEDECEN A UNA MENTE: MADRE ÓXIDO.' },
  { scene: 'squad', text: 'LOS EJÉRCITOS CAYERON EN SEMANAS. SOLO QUEDA UN PUÑADO DE REBELDES CON ARMAS IMPROVISADAS Y DEMASIADO VALOR.' },
  { scene: 'march', text: 'ELLOS SON LA ÚLTIMA BRIGADA. DIEZ ZONAS LOS SEPARAN DE LA CIUDADELA. NO HAY REFUERZOS. NO HAY VUELTA ATRÁS.' },
];
export const STORY_END = [
  { scene: 'core', text: 'EL NÚCLEO DE MADRE ÓXIDO ESTALLA. POR TODO EL PLANETA, LA FLORA GRIS PIERDE SU COLOR... Y SE CONVIERTE EN POLVO.' },
  { scene: 'dawn', text: 'LOS INJERTOS DESPIERTAN COMO SI SALIERAN DE UN LARGO SUEÑO. NEÓPOLIS VUELVE A VER EL AMANECER.' },
  { scene: 'squad', text: 'NADIE RECORDARÁ SUS NOMBRES EN LOS LIBROS. PERO CADA BROTE VERDE QUE CRECE HOY SE LO DEBE A LA ÚLTIMA BRIGADA.' },
];
export const BRIEFINGS = [
  'LA SELVA FUE EL PRIMER LUGAR EN CAER. ABRE CAMINO HACIA LA CIUDAD.',
  'NEÓPOLIS ES UN CEMENTERIO DE HORMIGÓN. MIRA HACIA ARRIBA: LAS VENTANAS DISPARAN.',
  'BAJO LA CIUDAD, LAS CAVERNAS DE CUARZO CONECTAN CON LA BASE ENEMIGA.',
  'HIERRO-7 FUE NUESTRA BASE. AHORA SUS DEFENSAS NOS APUNTAN A NOSOTROS.',
  'CRUZA LAS DUNAS ANTES DE QUE LOS CONVOYES TE ALCANCEN.',
  'EL PASO DEL GLACIAR ES TRAICIONERO. SUS LADERAS OCULTAN SECRETOS.',
  'LA FORJA FABRICA INJERTOS SIN DESCANSO. DETÉN LA CADENA.',
  'AQUÍ NACIERON LOS MUTANTES. NO DEJES QUE TE TOQUE EL ÁCIDO.',
  'EL ARCA ORBITAL ALIMENTA A LA CIUDADELA DESDE EL ESPACIO. DERRÍBALA.',
  'LA CIUDADELA ÓXIDO. MADRE TE ESPERA. ES AHORA O NUNCA.',
];
