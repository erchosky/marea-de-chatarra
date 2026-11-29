import type { CampaignState } from '../game/types';

export interface RadioDispatch {
  id: string;
  sender: string;
  role: string;
  text: string;
}

export interface LoreCodexEntry {
  id: string;
  tag?: string;
  title: string;
  body: string;
  unlockedAtChapter?: number;
  unlockedWhen?: (c: CampaignState) => boolean;
  lockHint?: string;
}

export type RadioDispatchId = keyof typeof RADIO_DISPATCHES;

export interface IntroSubtitleBeat {
  id: string;
  startSec: number;
  endSec: number;
  speaker: string;
  channel: string;
  text: string;
}

/**
 * Guion editable de la secuencia inicial (0–15 s: «La señal»).
 * Cambia aquí las líneas, tiempos o etiquetas de la introducción.
 */
export const PROLOGUE_INTRO_SCRIPT = {
  title: 'MAREA DE CHATARRA',
  subtitle: 'PUERTO JUNCO · ANDÉN 6',
  totalDurationSec: 13.5,
  beats: [
    {
      id: 'intro-static',
      startSec: 0.4,
      endSec: 3.0,
      speaker: 'RADIO · CANAL 03:17',
      channel: 'Estática, bilis y microondas',
      text: '[Chasquido de walkie robado del Alcampo... alguien eructa encima del micrófono]',
    },
    {
      id: 'intro-voice',
      startSec: 3.1,
      endSec: 7.4,
      speaker: 'FUNCIONARIO ANÓNIMO',
      channel: 'Compuerta 4',
      text: '«Aquí Compuerta 4. Los concejales han aprobado subirse el sueldo otra vez y algún gilipollas ha dejado un Opel Corsa cruzado en el aliviadero.»',
    },
    {
      id: 'intro-mara',
      startSec: 7.5,
      endSec: 10.6,
      speaker: 'MARA',
      channel: 'Andén 6',
      text: '«¿Y me llamas a las tres de la mañana por eso? Pensaba que esa línea la cortamos cuando dejó de pagar la derrama.»',
    },
    {
      id: 'intro-title',
      startSec: 10.7,
      endSec: 13.5,
      speaker: 'PUERTO JUNCO',
      channel: 'TEMA SERIO · 03:17',
      text: 'MAREA DE CHATARRA — Levanta el culo del sofá, Nueve, toca cobrar en B.',
    },
  ] as IntroSubtitleBeat[],
};

export const RADIO_DISPATCHES: Record<string, RadioDispatch> = {
  prologue_wake: {
    id: 'prologue_wake',
    sender: 'MARA · ANDÉN 6',
    role: 'Presidenta Vitalicia de la Comunidad',
    text: 'Nueve, mueve las plumas con WASD y pilla tu radio de la mesa con [E]. La Guardia de Sal nos acaba de cobrar un impuesto por respirar sin mascarilla homologada.',
  },
  prologue_radio_picked: {
    id: 'prologue_radio_picked',
    sender: 'MARA · CANAL 03:17',
    role: 'Marrones de Madrugada',
    text: 'El Registro de Compuerta 4 está en la Caseta de Báscula. Tráelo para ver quién te dio de baja mientras te comías unos Cheetos. Pásate antes por Teo si no quieres salir en calzoncillos.',
  },
  prologue_kit_ready: {
    id: 'prologue_kit_ready',
    sender: 'TEO · TALLER',
    role: 'Ingeniero en Pantuflas',
    text: 'Todo sujeto con bridas, loctite caducado y esperanza. Lo que metas en la Caja Segura vuelve contigo aunque te cosan a tiros; lo de la mochila pasa a ser fondo de pensiones del enemigo. Compuerta abierta.',
  },
  deploy: {
    id: 'deploy',
    sender: 'MARA · CANAL 03:17',
    role: 'Patio de Bombas · Sector 01',
    text: 'Ya estás dentro, máquina. Lee la boya naranja de los Baliceros [E] para el chivatazo del día. La Caseta de Báscula está al noroeste; sal por Túnel de Servicio (este) o Muelle Norte.',
  },
  balicero_note: {
    id: 'balicero_note',
    sender: 'BOYA #04 · LOS BALICEROS',
    role: 'Tertulianos del Pantalán',
    text: '«Oeste por depósitos: buen escondite para ratas listas. Canal central: vas enseñando el culo a tres francotiradores, pero ahorras veinte segundos. Tú mismo, genio.»',
  },
  canal_central: {
    id: 'canal_central',
    sender: 'MARA · CANAL 03:17',
    role: 'Paseo de la Vergüenza',
    text: 'Acabas de meterte en medio del Canal Central sin paraguas ni dignidad. Agáchate [C] o dispara antes de que el vigía te saque en el informativo local.',
  },
  caseta_bascula: {
    id: 'caseta_bascula',
    sender: 'MARA · CANAL 03:17',
    role: 'Caseta de Báscula',
    text: 'Bingo, Caseta de Báscula. Abre el archivador [E], birla el Registro de Compuerta 4 y lárgate al Túnel de Servicio al este antes de que llegue la inspección de Hacienda.',
  },
  logbook_picked: {
    id: 'logbook_picked',
    sender: 'MARA · CANAL 03:17',
    role: 'Chanchullo Desbloqueado',
    text: '¡De lujo! Metido en la saca. Con estas claves extorsionamos a Xavier para un -10 % en tienda cuando vuelvas. Corre al Túnel de Servicio o al Muelle Norte.',
  },
  beacon_activated: {
    id: 'beacon_activated',
    sender: 'BALIZA DE RUTA CORTA',
    role: 'Campana del Recreo',
    text: 'Atajo encendido: extracción en 2,2 s en el Túnel. Efecto secundario: suena más fuerte que una alarma de coche en domingo y vienen todos los guardias creyendo que hay croquetas gratis.',
  },
  dique_este: {
    id: 'dique_este',
    sender: 'TEO · CANAL 02',
    role: 'Contenedor de Diógenes',
    text: 'Depósito de Drenaje. Hay botiquines y chatarra rica, pero el francotirador de arriba lleva cuatro Monster y tiene la empatía de un cobrador del frac.',
  },
  estacion_norte: {
    id: 'estacion_norte',
    sender: 'ALERTA DE MULTA',
    role: 'Capitán Salmuera',
    text: 'Ahí está el Capitán Salmuera en la Estación Norte. Lleva tanto kevlar que ni gira el cuello: mete balas AP con [B] o dale en el pico antes de que te meta dos tiros y una receta.',
  },
  bleed: {
    id: 'bleed',
    sender: 'MARA · CANAL 03:17',
    role: 'Urgencias de Barrio',
    text: 'Estás perdiendo sangre como una fuente municipal, Nueve. Pulsa [3] para vendarte, que limpiar la moqueta cuesta más que tu vida.',
  },
  boss_down: {
    id: 'boss_down',
    sender: 'TEO · CANAL 02',
    role: 'Baja Sindical',
    text: '¡Capitán Salmuera tieso! Regístrale el arcón y los bolsillos hasta las pelusas: su rifle M4 y su placa pagan el wifi del búnker todo el trimestre.',
  },
  extract_start: {
    id: 'extract_start',
    sender: 'MARA · CANAL 03:17',
    role: 'Esclusa en Verde',
    text: 'Señal enganchada. Quédate quietecito dentro del círculo verde como un niño bueno; si te vas a mirar otra caja mierdosa reinicias el reloj.',
  },
  extract_cancelled: {
    id: 'extract_cancelled',
    sender: 'MARA · CANAL 03:17',
    role: 'Avaricia Castigada',
    text: '¿En serio te saliste del círculo verde? Esclusa reiniciada. Menos mal que el ansia viva aún no cotiza en bolsa, campeón.',
  },
  gate4_tape_reveal: {
    id: 'gate4_tape_reveal',
    sender: 'AUDIO FILTRADO · 03:17',
    role: 'Grupo de WhatsApp del Consejo',
    text: '«Prohibido abrir la esclusa al turno de noche; si mueren dentro cuentan como reducción de plantilla.» — Mara: Serán cabrones. Te abro la Aduana de Bajamar (Cap. 2).',
  },
  hideout_welcome: {
    id: 'hideout_welcome',
    sender: 'MARA · ANDÉN 6',
    role: 'Zulo de Confianza',
    text: 'Bienvenido al Andén 6, héroe de extrarradio. Cobra los encargos conmigo, aguanta la chapa de Teo en el taller y vacía la mochila antes de que atraiga gaviotas.',
  },
  bajamar_deploy: {
    id: 'bajamar_deploy',
    sender: 'MARA · RADIO ANDÉN 6',
    role: 'Aduana de Bajamar · Sector 02',
    text: 'Aduana de Bajamar. El muelle tiene un timbre bocazas que avisa hasta a Bruselas; el canal oeste es sigiloso pero huele a vestuario de piscina pública. La cinta está arriba en el Archivo.',
  },
  bajamar_dock: {
    id: 'bajamar_dock',
    sender: 'MARA · RADIO ANDÉN 6',
    role: 'Timbre Chivato',
    text: 'Muelle de carga. Ese panel abre el portón, pero activa una sirena digna de desfile militar. Tú sabrás si entras como John Wick o rodeas por el desagüe.',
  },
  bajamar_canal: {
    id: 'bajamar_canal',
    sender: 'MARA · RADIO ANDÉN 6',
    role: 'Alcantarilla VIP',
    text: 'Canal de inspección. Agáchate [C] tras las mamparas o cruza nadando antes de que suba la marea tóxica. Escaleras al Archivo Elevado al norte.',
  },
  bajamar_detour: {
    id: 'bajamar_detour',
    sender: 'TEO · CANAL ABIERTO',
    role: 'Misión de Cuñado',
    text: '¡Eh! En el Anexo Este dejé mis repuestos buenos antes de que nos desahuciaran. Si los pillas [E] te rebajo el taller al 50 % y prometo dejar de robar tus vendas.',
  },
  bajamar_archive: {
    id: 'bajamar_archive',
    sender: 'MARA · RADIO ANDÉN 6',
    role: 'Archivo Elevado',
    text: 'Ya estás arriba. Pilla la cinta del magnetófono [E] y baja por la Rampa de Inspección al noreste antes de que vuelvan del descanso del cigarro.',
  },
  poligono_deploy: {
    id: 'poligono_deploy',
    sender: 'MARA · CANAL +PRV',
    role: 'Sector 03 · El Polígono de la Sal',
    text: 'Bienvenido al Polígono de la Sal, donde mueren las rotondas y los derechos laborales. Revisa la guantera del Opel Corsa inundado [E] para la llave VIP. Norte: Gestoría Central y Nave 4.',
  },
  poligono_rotonda: {
    id: 'poligono_rotonda',
    sender: 'MARA · CANAL +PRV',
    role: 'Monumento Nacional',
    text: 'La Rotonda del Corsa. Ese coche lleva con los intermitentes puestos y sin seguro desde Zapatero. Mira la guantera [E] para sacar la llave VIP y calderilla negra.',
  },
  poligono_corsa_looted: {
    id: 'poligono_corsa_looted',
    sender: 'TEO · RADIO PIRATA',
    role: 'Llave VIP + Casete de Camela',
    text: '¡Ole ahí! Pillaste la llave del Corsa y 350 fichas pegadas con chicle debajo de la cinta de Camela. Ya puedes entrar a la Gestoría por la puerta trasera sin tragar láser.',
  },
  poligono_desguace: {
    id: 'poligono_desguace',
    sender: 'ALERTA CRIPTOBRO',
    role: 'Desguace Oeste',
    text: 'Ojo en el Desguace Oeste: la Guardia está minando Salcoins con una gráfica pinchada a una farola y refrigerada con agua del grifo. Rómpelo [E] para reventarles el esquema Ponzi.',
  },
  poligono_subestacion: {
    id: 'poligono_subestacion',
    sender: 'TEO · RADIO PIRATA',
    role: 'Sabotaje Eléctrico',
    text: 'Subestación Este. Baja el diferencial [E] y les apagas a la vez la barrera láser de la Gestoría y la estafa minera de Salcoin. Dos pájaros con un fusible.',
  },
  poligono_laser_cut: {
    id: 'poligono_laser_cut',
    sender: 'SISTEMA DE GESTORÍA',
    role: 'Corte por Impago',
    text: 'Barrera láser desactivada. En el altavoz suena una locución automática echándole la culpa a un fallo informático de viernes. Tira para arriba a por las nóminas.',
  },
  poligono_miner_down: {
    id: 'poligono_miner_down',
    sender: 'MARA · CANAL +PRV',
    role: 'Burbuja Pinchada',
    text: 'Rack minero frito. Sacas una Gráfica RX-580 Chamuscada (1.180 ¤) y de paso Don Rodrigo pierde escudo por llorón.',
  },
  poligono_gestoria: {
    id: 'poligono_gestoria',
    sender: 'MARA · CANAL +PRV',
    role: 'Gestoría Central (Planta Alta)',
    text: 'Gestoría Central. Saca el Disco Duro de Nóminas del servidor [E], compulsa el Modelo 303-Z para hacerles bullying legal y trinca la Cafetera Nuclear de Teo.',
  },
  poligono_payroll_taken: {
    id: 'poligono_payroll_taken',
    sender: 'MARA · CANAL +PRV',
    role: 'Hilo Filtrado (+prv)',
    text: '¡Disco Duro asegurado! Aquí sale que Don Rodrigo facturaba las balas como «material de papelería ergonómica». Extrae por Vía Oeste o Helipuerto VIP.',
  },
  poligono_coffee_taken: {
    id: 'poligono_coffee_taken',
    sender: 'TEO · PASADO DE VUELTAS',
    role: 'Cafetera Nuclear VIP',
    text: '¿¡Trincaste la Cafetera Nuclear de los jefazos?! Tráela al Andén 6 y juro que os sirvo espressos de uranio enriquecido con extra de estamina antes de cada salida.',
  },
  poligono_stamp_done: {
    id: 'poligono_stamp_done',
    sender: 'VENTANILLA AUTOMÁTICA',
    role: 'Modelo 303-Z Compulsado',
    text: 'CLACK. «Su solicitud de enviar al paro a Don Rodrigo ha sido sellada por triplicado. Pueden pasar a balearle la Sala de Juntas en Nave 4.»',
  },
  poligono_sala_juntas: {
    id: 'poligono_sala_juntas',
    sender: 'DON RODRIGO (MEGAFONÍA)',
    role: 'Nave 4 · Moderador Supremo',
    text: '«¡HILO CERRADO POR HABLAR DE POLÍTICA! ¡Becarios, formad muro humano delante de mi escritorio mientras me tomo el descafeinado!»',
  },
  poligono_rodrigo_down: {
    id: 'poligono_rodrigo_down',
    sender: 'MARA · DESATADA',
    role: 'Permaban Aplicado',
    text: '¡A LLORAR AL FORO DE QUEJAS! Pilla su Sello Oficial, su Subfusil Rotomartillo y su Traje Nv.5 y pira por el Helipuerto VIP antes de que vengan los de RR. HH. con flores.',
  },
  jlab_deploy: {
    id: 'jlab_deploy',
    sender: 'MARA · FRECUENCIA CIFRADA',
    role: 'Sector 04 · Laboratorio J',
    text: 'Esto es Laboratorio J, donde los flips de Silicon Valley montaron un apocalipsis de saldo. Inyéctate Antitormenta [6] o ponte Traje Espacial, pilla la Tarjeta Roja en Servidores Oeste y tumba a Koko.',
  },
  jlab_red_card: {
    id: 'jlab_red_card',
    sender: 'TEO · CANAL SEGURO',
    role: 'Tarjeta Roja de Jefe',
    text: '¡Tarjeta Roja en la saca! Ya entras a la Bóveda Roja al Este: dentro hay un Fusil AUG-A3, Casco Tormenta Nv.5 y el Pilón Estabilizador para quitarle gas al bicho.',
  },
  jlab_vault_opened: {
    id: 'jlab_vault_opened',
    sender: 'SISTEMA J-LAB',
    role: 'Bóveda Cuántica',
    text: 'Puerta Roja abierta. Saquea los armeros de élite y apaga el Pilón Estabilizador Este si no quieres acabar más frito que unas alitas del KFC.',
  },
  jlab_pylon_down: {
    id: 'jlab_pylon_down',
    sender: 'TEO · CANAL SEGURO',
    role: 'Pilón Desenchufado',
    text: 'Un pilón menos. A Koko le acaba de dar un ataque de ansiedad por perder tres rayas de cobertura espacial.',
  },
  jlab_storm_warning: {
    id: 'jlab_storm_warning',
    sender: 'ALERTA BIOMÉTRICA',
    role: 'Radiación Cósmica de Barrio',
    text: '¡Te estás achicharrando en el halo morado! Sal de la tormenta, apaga los pilones o chútate un Antitormenta [6] antes de que te salgan tres picos en la nuca.',
  },
  jlab_core_shutdown: {
    id: 'jlab_core_shutdown',
    sender: 'MARA · CANAL 03:17',
    role: 'Núcleo Apagado a Patadas',
    text: '¡Desenchufado! El reloj por fin sale de las 03:17 y Koko está echando espuma por el pico. Corre al Teletransportador Norte — ahora engancha en menos de 3 segundos.',
  },
  jlab_koko_spawn: {
    id: 'jlab_koko_spawn',
    sender: 'SUJETO-03:17 «KOKO»',
    role: 'CEO del Apocalipsis',
    text: '«¿Apagar MI servidor cuántico? ¡Sin las 03:17 eternas cómo voy a cobrar plus de nocturnidad y vender cursos de mindset?! ¡Centinelas, matad al pobre!»',
  },
  jlab_koko_down: {
    id: 'jlab_koko_down',
    sender: 'MARA · HISTÉRICA DE RISA',
    role: 'Koko Tormenta Cancelado',
    text: '¡FUNADO A PLOMO LIMPIO! Trinca su Francotirador SV-98, su Traje Nv.6 y la Caja Negra. Al Teletransportador Norte ya, que Teo ha puesto los chorizos al fuego.',
  },
  ending_epilogue: {
    id: 'ending_epilogue',
    sender: 'MARA Y TEO · ANDÉN 6',
    role: 'Amanecer sin Concejales (06:00)',
    text: '06:00 de la mañana. Los relojes corren, no hay peajes ni moderadores y alguien ha denunciado a la Guardia de Sal por competencia desleal. Buen trabajo, shur con plumas.',
  },
};

export const LORE_CODEX: LoreCodexEntry[] = [
  {
    id: 'puerto-junco',
    tag: 'ARCHIVO 01 · PUERTO JUNCO',
    title: 'La Estafa de las 03:17',
    body: 'Todo empezó cuando la junta directiva cerró las esclusas de Puerto Junco a las 03:17 alegando «emergencia climática». A las cinco de la mañana ya estaban vendiendo agua embotellada a 40 ¤ y declarando muertos a los operarios para ahorrar en finiquitos.',
  },
  {
    id: 'anden-6',
    tag: 'ARCHIVO 02 · REFUGIO',
    title: 'Andén 6 — Dos Locos y un Autónomo',
    body: 'Nueve es oficialmente un cadáver fiscal con pistola; Mara lleva cuatro días sin dormir gobernando una radio robada; y Teo repara blindajes militares con celo, bridas y sospechas constantes de que la CIA le espía el microondas.',
  },
  {
    id: 'facciones',
    tag: 'ARCHIVO 03 · FACCIONES',
    title: 'Los Baliceros y la Guardia de Sal',
    body: 'Los Baliceros cobran peaje por dejarte mirar sus boyas naranjas y se pasan la vida diciendo «eso en mis tiempos se arreglaba a hostias». La Guardia de Sal junta a seguratas rechazados por el Mercadona, becarios sin convenio y jefecillos enamorados del sello municipal.',
  },
  {
    id: 'manual-extraccion',
    tag: 'MANUAL DE SUPERVIVENCIA',
    title: 'Caja Segura vs. Pringar Mochila',
    body: 'Lo que quepa en tu Caja Segura (4 huecos ignífugos) vuelve contigo aunque un becario te vuele la cabeza. Todo lo demás en tu mochila acaba sorteándose en la rifa de Navidad de la Guardia de Sal, y Teo te cobra moralmente las vendas del rescate.',
  },
  {
    id: 'capitulo-2-pista',
    tag: 'PISTA CAPÍTULO 2 · 03:17',
    title: 'Tu Doble Cotizando en B',
    body: 'El Registro prueba que alguien fichó con el NIF de Nueve anoche mientras Nueve babeaba encima de una revista de pesca en el sofá. Al parecer la Guardia usa identidades de muertos para importar jamones y rifles sin declarar.',
    unlockedAtChapter: 2,
  },
  {
    id: 'capitulo-3-poligono',
    tag: 'CAPÍTULO 3 · TEMA SERIO',
    title: 'La Rotonda del Opel Corsa y los Salcoins',
    body: 'El rastro acaba en el Polígono de la Sal: un vertedero corporativo donde Don Rodrigo esclaviza becarios minando Salcoins con corriente pinchada, mientras su Opel Corsa 1.2 Swing preside la rotonda como tótem del capitalismo ibérico.',
    unlockedAtChapter: 3,
  },
  {
    id: 'rodrigo-moderador',
    tag: 'EXPEDIENTE BOSS · DON RODRIGO',
    title: 'Don Rodrigo «El Moderador Supremo»',
    body: 'Empezó moderando el grupo de Facebook de vecinos del puerto y perdió la cabeza cuando descubrió el botón de silenciar. Montó barrera láser, cafetera de polonio y un taladro percutor tuneado para resolver desacuerdos sindicales.',
    unlockedAtChapter: 3,
  },
  {
    id: 'final-anden6',
    tag: 'CAPÍTULO 4 · POLE DEL ANDÉN',
    title: 'Baja Definitiva (Y Que Les Den)',
    body: 'Con Don Rodrigo baneado del plano existencial, sus cuentas filtradas y la Cafetera Nuclear haciendo café que brilla en la oscuridad, el Andén 6 es territorio libre de derramas. Solo falta bajar al sótano friki del fondo.',
    unlockedAtChapter: 4,
  },
  {
    id: 'jlab-nucleo-0317',
    tag: 'SECTOR 04 · LABORATORIO J',
    title: 'El Chiringuito Cuántico de las 03:17',
    body: 'Sujeto-03:17 «Koko Tormenta» convenció a un inversor piramidal de que congelar el tiempo a las 03:17 dispararía el valor del Salcoin y evitaría pagar la hipoteca del puerto. Spoiler: abrió una brecha radiactiva en mitad del sótano.',
    unlockedAtChapter: 4,
  },
  {
    id: 'epilogo-tormenta',
    tag: 'EPÍLOGO · AMANECER 06:00',
    title: 'Sin Peajes Hasta la Próxima Burbuja',
    body: 'Con Koko neutralizado y el Núcleo apagado, los relojes avanzan a las 06:00, el Andén 6 mina Bitcoins por la cara y Mara ya busca a otro concejal al que hacerle una auditoría con munición perforante.',
    unlockedAtChapter: 5,
  },
];
