import type { CampaignState, SectorId } from '../game/types';
import type { LoreCodexEntry } from './lore';
import type { DialogueNode } from '../ui/dialogueUI';

/**
 * Additional Codex entries unlocked by exploring field notes across ALL 4 sectors,
 * defeating bosses, and deepening refuge relationships.
 */
export const EXTRA_LORE_CODEX: LoreCodexEntry[] = [
  {
    id: 'codex_z0_pump_note',
    title: 'Memorándum de Bombeo: ¡Que No Pare el Ruido!',
    unlockedWhen: (c) => (c.worldState.discoveredNoteIds ?? []).includes('note_z0_pump'),
    lockHint: 'Explora la nota de campo cerca de la Estación de Bombeo Norte (Sector 01).',
    body: '«Circular del Comisario: dejad las turbinas 2 y 3 echando chispas aunque el dique esté seco como una mojama. Si algún operario pregunta por las luces moradas del sótano, decidle que son alergias primaverales y subidle la retención del IRPF.»',
  },
  {
    id: 'codex_z0_buoy_note',
    title: 'Panfleto Balicero (Escrito a Cera)',
    unlockedWhen: (c) => (c.worldState.discoveredNoteIds ?? []).includes('note_z0_buoy'),
    lockHint: 'Lee la nota Balicera junto a las boyas naranjas de Puerto Junco (Sector 01).',
    body: '«Regla número uno del Mensajero: dos boyas naranjas juntas = los guardias están mirando vídeos de gatitos y no cubren la Caseta de Báscula. Si tocas la baliza de ruta corta, corre como si te persiguiera tu ex pidiendo la pensión.»',
  },
  {
    id: 'codex_bajamar_annex',
    title: 'Post-it en la Puerta · Código 4719',
    unlockedWhen: (c) => (c.worldState.discoveredNoteIds ?? []).includes('note_annex_code'),
    lockHint: 'Encuentra la nota de turno en el Muelle de Bajamar (Sector 02).',
    body: '«El PIN del Anexo Este sigue siendo 4719 (el año en que nos pagaron por última vez, dice el chiste). Dejad de reventar la cerradura a culatazos, salvajes, que el cerrajero cobra 150 pavos solo por respirar cerca del portón.»',
  },
  {
    id: 'codex_ps_memo',
    title: 'Email Motivacional de Don Rodrigo',
    unlockedWhen: (c) => (c.worldState.discoveredNoteIds ?? []).includes('note_ps_memo'),
    lockHint: 'Lee la circular interna junto al Desguace del Polígono de la Sal (Sector 03).',
    body: '«¡Equipo, somos una familia! Por eso desde el lunes suprimimos los descansos, el agua fría y el sueldo base. Todo becario que no mine 0.004 Salcoins al día hará guardia en ropa interior frente a la rotonda. Un saludo cordial.»',
  },
  {
    id: 'codex_ps_corsa',
    title: 'Mitología del Opel Corsa 1.2 Swing',
    unlockedWhen: (c) => (c.worldState.discoveredNoteIds ?? []).includes('note_ps_corsa'),
    lockHint: 'Lee la placa dejada cerca de la Rotonda del Corsa (Sector 03).',
    body: '«Cuando el apocalipsis burocrático arrasó el puerto, solo sobrevivieron las cucarachas, los impuestos municipales y este Opel Corsa rojo sin ITV desde 2009. Dentro de la guantera duerme la llave VIP que abre la Gestoría por la cara.»',
  },
  {
    id: 'codex_jl_log',
    title: 'Diario Técnico J-Lab: Ideas de Bombero',
    unlockedWhen: (c) => (c.worldState.discoveredNoteIds ?? []).includes('note_jl_log'),
    lockHint: 'Recupera el registro térmico en el ala oeste del Laboratorio J (Sector 04).',
    body: '«Koko insiste en puentear los dos pilones nucleares al Reactor para "emitir el podcast del apocalipsis en 8K sin latencia". Si sube de 40 kV nos derretimos como queso de pizza en microondas, pero él dice que "el algoritmo premia la constancia".»',
  },
  {
    id: 'codex_dossier_bosses',
    title: 'Los Tres Reyes Magos del Chanchullo',
    unlockedWhen: (c) => Boolean(c.l2RewardClaimed || c.rodrigoBossDefeated || c.kokoBossDefeated),
    lockHint: 'Avanza en la campaña y enfréntate a los mandos de sector.',
    body: 'Tres luminarias sostienen el bloqueo: Capitán Salmuera poniendo multas con escopeta; Don Rodrigo baneando gente con su Opel Corsa en la rotonda; y Koko Tormenta intentando pagar el alquiler del laboratorio con energía cuántica ilegal.',
  },
  {
    id: 'codex_xavier_market',
    title: 'Contabilidad Creativa de Xavier',
    unlockedWhen: (c) => Boolean((c.baseUpgrades?.blackMarketLevel ?? 0) > 0 || c.bajamarUnlocked),
    lockHint: 'Desbloquea el acceso a Bajamar o mejora el Mercado Negro en el Búnker.',
    body: 'Xavier no tiene madre, tiene hoja de márgenes. Compra relojes de contrabandista a precio de ganga, los lava entre baterías de remolcador y luego te los revende diciendo que son edición limitada de colección.',
  },
];

export interface FieldNoteContent {
  id: string;
  title: string;
  sender: string;
  text: string;
  toast: string;
}

export const FIELD_NOTES: Record<string, FieldNoteContent> = {
  note_z0_pump: {
    id: 'note_z0_pump',
    title: 'Memorándum de Bombeo Norte',
    sender: 'Nota pegada con esparadrapo',
    text: '«Seguid bombeando a las 03:17 y no miréis por las rejillas. Quien pregunte qué es esa luz violeta pierde el bocadillo de tortilla del viernes.»',
    toast: 'Nota picante añadida al Códice (Bombeo Norte)',
  },
  note_z0_buoy: {
    id: 'note_z0_buoy',
    title: 'Panfleto Balicero',
    sender: 'Los Baliceros · Flanco Oeste',
    text: 'Las boyas naranjas marcan el caminito de los listos hacia la Caseta de Báscula. Si enciendes la baliza del túnel, echa patas antes de que vengan los pesados de la Guardia.',
    toast: 'Libreta Balicera añadida al Códice',
  },
  note_annex_code: {
    id: 'note_annex_code',
    title: 'Post-it · Código 4719',
    sender: 'Puerta de Servicio · Bajamar',
    text: '«PIN silencioso del Anexo Este: 4719. Repito: 4719. Apuntadlo en el móvil y dejad de reventar el pomo con la palanca, animalitos.»',
    toast: 'Código 4719 guardado (y sin pagar cerrajero)',
  },
  note_canal_route: {
    id: 'note_canal_route',
    title: 'Nota plastificada del canal',
    sender: 'El Sabio del Desagüe · Canal Bajo',
    text: 'Cuando sube la marea, o le das al interruptor de la bomba hidráulica o te pones a nadar como un pato en celo entre basura flotante.',
    toast: 'Nota húmeda añadida al Códice',
  },
  note_ps_memo: {
    id: 'note_ps_memo',
    title: 'Circular Motivacional de Rodrigo',
    sender: 'Tablón de Gestoría · Polígono',
    text: '«Sin 0.004 Salcoins diarios minados, nada de café. PD: La barrera láser se apaga desde el diferencial de la Subestación Este, pero vosotros sois leales y no se lo diréis a nadie.»',
    toast: 'Circular de empresa tóxica añadida al Códice',
  },
  note_ps_corsa: {
    id: 'note_ps_corsa',
    title: 'Placa del Opel Corsa de Cuenca',
    sender: 'Rotonda Central',
    text: 'Alguien dejó las llaves VIP de Gestoría dentro de la guantera del Corsa. Probablemente entre un ambientador de pino caducado y tres multas sin pagar.',
    toast: 'Secreto del Corsa de Cuenca añadido al Códice',
  },
  note_jl_log: {
    id: 'note_jl_log',
    title: 'Registro J-Lab #0317',
    sender: 'Cuaderno de Becario Desesperado',
    text: '«Apaga los dos pilones laterales antes de entrar a por el Núcleo o Koko Tormenta. O eso, o prepárate para emitir luz propia desde los empastes.»',
    toast: 'Registro J-Lab #0317 guardado en el Códice',
  },
  note_jl_reactor: {
    id: 'note_jl_reactor',
    title: 'Aviso del Reactor Este',
    sender: 'Cartel de Seguridad Ignorado',
    text: 'Tarjeta Roja = Bóveda Cuántica. Sin Antitormenta [6] ni Tótem Pararrayos, el Reactor fríe patos a la naranja en menos de ocho segundos.',
    toast: 'Aviso de Seguridad J-Lab guardado en el Códice',
  },
};

export interface InterceptedRadioEvent {
  sender: string;
  role: string;
  text: string;
  bark: string;
  toast: string;
}

const SECTOR_RADIO_EVENTS: Record<SectorId, InterceptedRadioEvent[]> = {
  zona_cero: [
    {
      sender: 'Patrulla de Dique',
      role: 'Frecuencia Guardia · Canal 3',
      text: '«Paco, acabo de ver a un pato con cara de pocos amigos mirando las boyas naranjas. O es un repartidor de Glovo o vienen a por el registro.»',
      bark: '¡Eh tú, enseña los papeles!',
      toast: 'Radio enemiga interceptada: patrulla cotilla yendo hacia tu zona.',
    },
    {
      sender: 'Vigía de Báscula',
      role: 'Frecuencia Guardia · Canal 3',
      text: '«El Capitán Salmuera está histérico porque alguien le ha rayado la placa. Si veis un bicho con mochila, disparad primero y pedid el DNI al cadáver.»',
      bark: '¡Fuego preventivo de convenio!',
      toast: 'Transmisión chunga captada en Puerto Junco.',
    },
  ],
  aduana_bajamar: [
    {
      sender: 'Patrulla de Muelle',
      role: 'Frecuencia Guardia · Canal 7',
      text: '«Me cago en la marea, se me han mojado los calcetines tácticos otra vez. Cubrid la pasarela oeste por si el colgado de Andén 6 entra nadando.»',
      bark: '¡Mirad si viene algún pato buceando!',
      toast: 'Radio interceptada: patrulla de mal humor moviéndose.',
    },
    {
      sender: 'Vigía de Grúa',
      role: 'Frecuencia Guardia · Canal 7',
      text: '«Escucho chapoteos cerca del muelle de carga. O es el espía del búnker o el becario se ha vuelto a caer al agua buscando cobertura 4G.»',
      bark: '¡Que alguien mire el muelle!',
      toast: 'Radio interceptada: guardias empanados en alerta.',
    },
  ],
  poligono_sal: [
    {
      sender: 'Moderador de Gestoría',
      role: 'Frecuencia Polígono · Canal 11',
      text: '«Chavales, Don Rodrigo dice que si el Salcoin baja un 2 % hoy nos cobra el aire acondicionado. Proteged los racks mineros aunque sea con los dientes.»',
      bark: '¡Mis criptos, cabrones, defended el rack!',
      toast: 'Radio corporativa interceptada: criptobros armados en alerta.',
    },
    {
      sender: 'Becario de Guardia',
      role: 'Frecuencia Polígono · Canal 11',
      text: '«Tío, creo que hay alguien tocando el Corsa de Don Rodrigo... Como se lleve la radio del coche nos mete 40 horas semanales no remuneradas en agosto.»',
      bark: '¡Al Corsa ni te acerques, pringao!',
      toast: 'Lloro de becarios interceptado por radio.',
    },
  ],
  jlab_tormenta: [
    {
      sender: 'Centinela de Tormenta',
      role: 'Canal Cifrado J-Lab',
      text: '«El pilón oeste está echando chispas y Koko lleva tres horas gritándole a un Excel que las 03:17 son el futuro. Sellad la bóveda si detectáis a otro listillo.»',
      bark: '¡Intruso anti-03:17 en el laboratorio!',
      toast: 'Transmisión sectaria de J-Lab interceptada.',
    },
  ],
};

export function pickSectorInterceptedRadio(sectorId: SectorId): InterceptedRadioEvent {
  const pool = SECTOR_RADIO_EVENTS[sectorId] ?? SECTOR_RADIO_EVENTS.zona_cero;
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface SecondaryRaidEventDef {
  id: string;
  sectorId: SectorId;
  title: string;
  objectiveLabel: string;
  rewardCash: number;
  rewardExp: number;
}

const SECONDARY_EVENTS: Record<SectorId, SecondaryRaidEventDef> = {
  zona_cero: {
    id: 'sec_ev_contraband_z0',
    sectorId: 'zona_cero',
    title: 'Fardo de Tabaco Balicero',
    objectiveLabel: 'Opcional: Birla la caja de contrabando en Drenaje sin que te pillen (+350 ¤)',
    rewardCash: 350,
    rewardExp: 180,
  },
  aduana_bajamar: {
    id: 'sec_ev_contraband_bj',
    sectorId: 'aduana_bajamar',
    title: 'Maletín en B de Aduana',
    objectiveLabel: 'Opcional: Levanta el alijo sumergido junto al Muelle de Carga (+450 ¤)',
    rewardCash: 450,
    rewardExp: 240,
  },
  poligono_sal: {
    id: 'sec_ev_contraband_ps',
    sectorId: 'poligono_sal',
    title: 'Sobre B del Concejal',
    objectiveLabel: 'Opcional: Confisca el maletín de comisiones del Polígono (+550 ¤)',
    rewardCash: 550,
    rewardExp: 280,
  },
  jlab_tormenta: {
    id: 'sec_ev_contraband_jl',
    sectorId: 'jlab_tormenta',
    title: 'Prototipo Robado a Hacienda',
    objectiveLabel: 'Opcional: Saquea el contenedor secreto de J-Lab (+750 ¤)',
    rewardCash: 750,
    rewardExp: 360,
  },
};

export function getSecondaryEventForSector(sectorId: SectorId): SecondaryRaidEventDef {
  return SECONDARY_EVENTS[sectorId] ?? SECONDARY_EVENTS.zona_cero;
}

/** Interactive Xavier Black-Market / Quartermaster dialogue node. */
export function buildXavierDialogue(state: CampaignState): DialogueNode {
  const hasMarketUpgrade = (state.baseUpgrades?.blackMarketLevel ?? 0) > 0;
  const shopHint = state.teoBenchUpgraded
    ? 'Ahora que Teo dejó de soldar con los ojos cerrados, tengo planos robados, tótems raros y munición que perfora hasta un coche oficial.'
    : 'Últimamente solo entran por la esclusa armas oxidadas, latas caducadas y traumas infantiles. Trae relojes o teléfonos encriptados y negociamos como mafiosos de bien.';

  return {
    id: 'xavier_market_talk',
    title: 'Xavier · Bazar & Trapicheo',
    lines: [
      {
        speaker: 'Xavier',
        text: '¿Vienes a comprar morralla legal con ticket o quieres ver lo que se cayó mágicamente de un camión de la Guardia esta madrugada?',
      },
      {
        speaker: 'Nueve',
        text: hasMarketUpgrade
          ? 'Enséñame la trastienda sucia. Traigo dinero negro y cosas brillantes.'
          : 'Solo vengo a que me atraques un poco con tus precios de aeropuerto.',
      },
      {
        speaker: 'Xavier',
        text: `${shopHint} Pásate por el Mercado Negro si quieres ver tótems y mochilas sin factura ni preguntas incómodas.`,
      },
    ],
    choices: [
      {
        id: 'open_shop',
        label: 'Abrir Bazar de Xavier (Con IVA Emocional)',
        hint: 'Todo lo que sobreviva en tu bolsa te lo compro al peso.',
      },
      {
        id: 'open_black_market',
        label: 'Entrar al Mercado Negro y Trueques',
        hint: 'Los lotes turbios rotan después de cada incursión.',
      },
      {
        id: 'bye',
        label: 'Paso, me siento sucio solo de mirarte',
      },
    ],
  };
}
