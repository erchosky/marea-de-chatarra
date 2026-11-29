import type { CampaignState, SectorId } from '../game/types';

/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * ARQUITECTURA DE ENCARGOS BASADA EN DATOS — «MAREA DE CHATARRA»
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Para añadir o editar encargos SIN tocar el motor (engine.ts):
 * - Identificador estable (`id`): nunca cambies el `id` de un encargo ya publicado;
 *   renombrar `title`, `summary`, objetivos o diálogos NO invalida partidas guardadas.
 * - Quién lo ofrece (`giver`): 'Mara' | 'Teo' | 'Baliceros'.
 * - Destino (`sectorId`): 'zona_cero' | 'aduana_bajamar'.
 * - Objetivos alternativos (`objectives`): define uno o varios métodos válidos
 *   (`routeId`, `interactableId`, `grantsExtraIntel`, `fallbackToObjectiveId`).
 * - Condiciones (`unlockCondition`): función pura sobre CampaignState.
 * - Recompensas (`reward`): única fuente de verdad usada tanto en la ficha de
 *   despliegue como al liquidar la entrega en el refugio.
 * - Diálogos (`dialoguePreview`): textos cortos de resumen, entrega y avisos.
 */

export interface MissionAlternativeObjective {
  /** Stable objective route ID */
  id: string;
  label: string;
  location: string;
  interactableId: string;
  /** Completes the mission on extraction */
  satisfiesMain: boolean;
  /** Unlocks modified turn-in dialogue */
  grantsExtraIntel?: boolean;
  /** If this objective's hardware is out of service, journal redirects here */
  fallbackToObjectiveId?: string;
}

export interface MissionRewardDef {
  cash: number;
  exp: number;
  apAmmo?: number;
  bonusStealthCash?: number;
  bonusStealthLabel?: string;
  gearGrantLabel?: string;
  hasChoiceReward?: boolean;
}

export interface DataMissionDefinition {
  /** Stable ID persisted in saves — renaming title/dialogue never breaks saves */
  id: string;
  giver: 'Mara' | 'Teo' | 'Baliceros';
  sectorId: SectorId;
  title: string;
  shortObjective: string;
  extractObjective: string;
  destinationLabel: string;
  summary: string;
  unlockCondition: (campaign: CampaignState) => boolean;
  objectives: MissionAlternativeObjective[];
  reward: MissionRewardDef;
  isTestMission?: boolean;
  dialogueHints: {
    offerSummary: string;
    backupNotice?: string;
    turnInNote: string;
  };
}

export const DATA_MISSIONS: DataMissionDefinition[] = [
  {
    id: 'mission_gate4_log',
    giver: 'Mara',
    sectorId: 'zona_cero',
    title: 'Registro de la Compuerta 4',
    shortObjective: 'Birla el registro en la Caseta de Báscula',
    extractObjective: 'Extrae y entrega el chanchullo a Mara (-10 % en tienda)',
    destinationLabel: 'Patio de Bombas · Zona Cero',
    summary:
      'Saca el libro de bajas de las 03:17 de la Caseta de Báscula para saber por quéRR. HH. dice que estás muerto y de paso extorsionar a Xavier un -10 %.',
    unlockCondition: () => true,
    objectives: [
      {
        id: 'gate4_archive',
        label: 'Archivador de la Caseta de Báscula',
        location: 'Caseta de Báscula (Noroeste)',
        interactableId: 'c-logbook-gate4',
        satisfiesMain: true,
      },
    ],
    reward: {
      cash: 550,
      exp: 500,
      gearGrantLabel: 'Desbloqueo Sector 02 + Tarifa Shur -10 % por cojones',
    },
    dialogueHints: {
      offerSummary: 'Mara espera los papeles junto a la radio del Andén 6.',
      turnInNote: 'Abre Bajamar y le tuerce el brazo a Xavier para el -10 %.',
    },
  },
  {
    id: 'mission_night_tape',
    giver: 'Mara',
    sectorId: 'aduana_bajamar',
    title: 'Firme aquí si sigue respirando',
    shortObjective: 'Recupera la cinta del turno de noche',
    extractObjective: 'Extrae con la cinta antes de que te suban el IRPF',
    destinationLabel: 'La Aduana de Bajamar · Archivo Elevado',
    summary:
      'Un listillo fichó con tu NIF anoche en Bajamar mientras babeabas en el sofá. Sube al Archivo Elevado y trae la cinta sin que la peña llame a Bruselas.',
    unlockCondition: (c) => c.l2Stage !== 'locked',
    objectives: [
      {
        id: 'tape_archive',
        label: 'Magnetófono del Archivo Elevado',
        location: 'Archivo Elevado (Norte)',
        interactableId: 'bajamar_night_tape',
        satisfiesMain: true,
      },
    ],
    reward: {
      cash: 1200,
      exp: 650,
      apAmmo: 20,
      bonusStealthCash: 450,
      bonusStealthLabel: 'Bono rata lista: saca la cinta sin tocar la bocina del muelle (+450 ¤)',
      gearGrantLabel: 'Casco Portuario Nv. 2 + Supresor de Muelle + Munición AP',
    },
    dialogueHints: {
      offerSummary: 'Portón ruidoso con timbre o canal pestilente por detrás.',
      turnInNote: 'Pincha el audio en el búnker y desbloquea balas perforantes AP.',
    },
  },
  {
    id: 'mission_out_of_service',
    giver: 'Mara',
    sectorId: 'aduana_bajamar',
    title: 'Fuera de servicio (como tus derechos)',
    shortObjective: 'Investiga la antena pirata en la Aduana',
    extractObjective: 'Extrae y decide quién hereda la frecuencia',
    destinationLabel: 'La Aduana de Bajamar · Patio / Cabina',
    summary:
      'La antena de Bajamar está enviando spam fiscal con tu nombre otra vez. Mira el panel del patio como un vago o sube a la Cabina para robar la señal entera.',
    unlockCondition: (c) => c.l2Stage === 'completed',
    objectives: [
      {
        id: 'oos_exterior_check',
        label: 'Panel exterior (plan mínimo sindical)',
        location: 'Patio de Servicio · Panel de Antena Exterior',
        interactableId: 'bajamar_antenna_exterior',
        satisfiesMain: true,
        grantsExtraIntel: false,
      },
      {
        id: 'oos_cabin_fragment',
        label: 'Subir a Cabina (robar fragmento completo)',
        location: 'Cabina de Señalización Elevada (Norte)',
        interactableId: 'bajamar_antenna_cabin',
        satisfiesMain: true,
        grantsExtraIntel: true,
        fallbackToObjectiveId: 'oos_exterior_check',
      },
    ],
    reward: {
      cash: 1450,
      exp: 800,
      apAmmo: 25,
      gearGrantLabel: 'Premio a elegir + Casco Compuerta + Acceso a Sector 03',
      hasChoiceReward: true,
    },
    dialogueHints: {
      offerSummary: 'El cuadro eléctrico de saldo solo mueve montacargas O bomba.',
      backupNotice:
        'Consola de arriba muerta por un Windows Update de 2004. Usa el panel exterior del patio y pira.',
      turnInNote: 'Elige entre Teo meteorólogo o Baliceros luminosos y abre El Polígono.',
    },
  },
  {
    id: 'mission_corsa_rotonda',
    giver: 'Mara',
    sectorId: 'poligono_sal',
    title: 'Tema Serio: El Hilo del Polígono',
    shortObjective: 'Saquea el Opel Corsa y roba el Disco Duro de Nóminas',
    extractObjective: 'Extrae con el Disco Duro de Nóminas (+prv a Mara)',
    destinationLabel: 'El Polígono de la Sal · Rotonda y Gestoría Central',
    summary:
      'La señal pirata sale del feudo de Don Rodrigo «El Moderador». Ábrele la guantera al Opel Corsa de la rotonda (o corta láseres en Subestación Este) y sácale los chanchullos contables de Gestoría.',
    unlockCondition: (c) => c.oosStage === 'completed' || c.poligonoUnlocked === true,
    objectives: [
      {
        id: 'corsa_glovebox',
        label: 'Desvalijar guantera del Opel Corsa de Cuenca',
        location: 'Rotonda Central (Sur)',
        interactableId: 'poligono_corsa_glovebox',
        satisfiesMain: false,
        grantsExtraIntel: true,
      },
      {
        id: 'payroll_hdd',
        label: 'Bajar Disco Duro de Nóminas e Hilos +18',
        location: 'Gestoría Central · Servidores (Planta Alta)',
        interactableId: 'poligono_payroll_server',
        satisfiesMain: true,
      },
    ],
    reward: {
      cash: 1850,
      exp: 1050,
      apAmmo: 30,
      gearGrantLabel: 'Descuento -20 % permanente + Apertura de Nave 4',
    },
    dialogueHints: {
      offerSummary: 'Llave del Corsa o corte de luz en Subestación Este para esquivar láseres.',
      turnInNote: 'Chantajeas a Xavier con las cuentas y bajas toda la tienda un -20 %.',
    },
  },
  {
    id: 'mission_gestor_supremo',
    giver: 'Mara',
    sectorId: 'poligono_sal',
    title: 'Baja Definitiva (Con Copia Sellada)',
    shortObjective: 'Compulsa el Modelo 303-Z y banea a Don Rodrigo',
    extractObjective: 'Extrae con su Sello Oficial de Baneo Preventivo',
    destinationLabel: 'El Polígono de la Sal · Nave 4 (Sala de Juntas)',
    summary:
      'Don Rodrigo «El Moderador» amenaza con cerrar el foro a tiros. Sella el Modelo 303-Z en Gestoría por los jajas, pégale el baneo de su vida en Nave 4 y birla la Cafetera Nuclear para Teo.',
    unlockCondition: (c) => c.poligonoStage === 'rodrigo_down' || c.payrollExtracted === true || c.poligonoStage === 'completed',
    objectives: [
      {
        id: 'stamp_303',
        label: 'Compulsar Modelo 303-Z en Gestoría (Para el meme)',
        location: 'Gestoría Central · Mesa Compulsadora',
        interactableId: 'poligono_stamp_machine',
        satisfiesMain: false,
        grantsExtraIntel: true,
      },
      {
        id: 'ban_rodrigo',
        label: 'Enviar al paro a Don Rodrigo y robar su Sello',
        location: 'Nave 4 · Sala de Juntas (Norte)',
        interactableId: 'boss_rodrigo',
        satisfiesMain: true,
      },
    ],
    reward: {
      cash: 2600,
      exp: 1450,
      apAmmo: 40,
      gearGrantLabel: 'Rotomartillo + Traje Gestor Nv.5 + Descuento -25 % VIP',
    },
    dialogueHints: {
      offerSummary: 'Revienta los 2 racks de Salcoin para dejar al moderador llorando sin escudo.',
      turnInNote: 'Liquida el chiringuito corporativo y abre catálogo VIP.',
    },
  },
  {
    id: 'mission_test_buoy_check',
    giver: 'Baliceros',
    sectorId: 'aduana_bajamar',
    title: 'La Pegatina del Espigón Norte',
    shortObjective: 'Mira por qué pita la baliza de Bajamar',
    extractObjective: 'Extrae y cobra en Encargos por no hacer nada',
    destinationLabel: 'La Aduana de Bajamar · Muelle Sur',
    summary:
      'Los Baliceros dicen que algún gracioso pegó un anuncio de «Compro Opel Corsa con golpe» tapando su repetidor en Bajamar. Pásate y pulsa [E].',
    unlockCondition: (c) => c.bajamarUnlocked,
    objectives: [
      {
        id: 'test_buoy_ping',
        label: 'Despegar chorrada del repetidor Balicero',
        location: 'Acceso Sur · Baliza del Espigón',
        interactableId: 'bajamar_test_buoy',
        satisfiesMain: true,
      },
    ],
    reward: {
      cash: 320,
      exp: 180,
    },
    isTestMission: true,
    dialogueHints: {
      offerSummary: 'Pulsa [E] en la baliza del Acceso Sur de Bajamar y sal vivo.',
      turnInNote: 'Dinero fácil en la Mesa de Encargos del Andén 6.',
    },
  },
  {
    id: 'mission_jlab_storm',
    giver: 'Mara',
    sectorId: 'jlab_tormenta',
    title: 'El Núcleo de las 03:17',
    shortObjective: 'Desenchufa el Reactor y cancela a Koko Tormenta',
    extractObjective: 'Pira por el Teletransportador Norte con el Núcleo y la Caja Negra',
    destinationLabel: 'Laboratorio J · Núcleo de Tormenta (Sector 04)',
    summary:
      'En el sótano de Laboratorio J, el gurú criptocuántico «Koko Tormenta» mantiene el reloj atascado en las 03:17 para evadir el IVA y cobrar nocturnidad infinita. Entra con Tarjeta Roja, apaga pilones y bájale los humos.',
    unlockCondition: (c) => c.poligonoStage === 'completed' || c.jlabUnlocked === true,
    objectives: [
      {
        id: 'jlab_red_card',
        label: 'Mangar Tarjeta Roja del Lab J en Servidores Oeste',
        location: 'Ala Oeste · Servidores',
        interactableId: 'jlab_red_card_desk',
        satisfiesMain: false,
        grantsExtraIntel: true,
      },
      {
        id: 'jlab_pylon_w',
        label: 'Apagar Pilón Estabilizador Oeste',
        location: 'Ala Oeste · Estabilizador',
        interactableId: 'storm_pylon_w',
        satisfiesMain: false,
        grantsExtraIntel: true,
      },
      {
        id: 'jlab_storm_core',
        label: 'Desenchufar Consola del Núcleo 03:17',
        location: 'Cámara Central del Reactor',
        interactableId: 'storm_core_console',
        satisfiesMain: true,
      },
      {
        id: 'jlab_koko_boss',
        label: 'Funar al Sujeto-03:17 «Koko Tormenta»',
        location: 'Cámara del Reactor',
        interactableId: 'boss_koko',
        satisfiesMain: true,
      },
    ],
    reward: {
      cash: 4500,
      exp: 2400,
      apAmmo: 60,
      gearGrantLabel: 'Traje Tormenta Nv.6 + Francotirador SV-98 + Amanecer 06:00',
    },
    dialogueHints: {
      offerSummary: 'Ponte Antitormenta [6] o Traje Espacial si no quieres brillar en la oscuridad.',
      turnInNote: 'Cierra la estafa de las 03:17 y desbloquea el Epílogo Final.',
    },
  },
];

export function getMissionById(id: string): DataMissionDefinition | undefined {
  return DATA_MISSIONS.find((m) => m.id === id);
}

export function getActiveSectorMissions(
  sectorId: SectorId,
  campaign: CampaignState
): DataMissionDefinition[] {
  return DATA_MISSIONS.filter((m) => m.sectorId === sectorId && m.unlockCondition(campaign));
}
