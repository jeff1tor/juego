export const PILOTS = {
  jeferson: {
    id: 'jeferson',
    name: 'Jeferson Daniel',
    shortName: 'J. DANIEL',
    code: 'JDA',
    number: '10',
    role: 'Piloto Oficial // Aero-DRS Specialist',
    visorColor: '#00e5ff',
    visorEmissive: '#006080',
    helmetPattern: 'chevron',
    heightScale: 1.02,
    hasPonytail: false,
    saluteStyle: 'visorTap',
    stats: {
      speed: 96,
      aero: 94,
      precision: 92
    }
  },
  saray: {
    id: 'saray',
    name: 'Saray Molina',
    shortName: 'S. MOLINA',
    code: 'SMO',
    number: '24',
    role: 'Piloto Oficial // Orbital Apex Master',
    visorColor: '#ff4ecd',
    visorEmissive: '#7a125c',
    helmetPattern: 'starburst',
    heightScale: 0.97,
    hasPonytail: true,
    saluteStyle: 'wave',
    stats: {
      speed: 95,
      aero: 97,
      precision: 96
    }
  }
};

export const TEAMS = {
  ferrari: {
    id: 'ferrari',
    name: 'Scuderia Ferrari',
    shortName: 'FERRARI',
    wingWordmark: 'FERRARI',
    code: 'FER',
    chassisCode: 'SF-26',
    airlinerCode: 'SF-787 CORSA',
    description: 'Rojo Corsa brillante, alerones negros y líneas amarillas/blancas.',
    primary: '#dc0000',
    secondary: '#121316',
    noseColor: '#dc0000',
    wingColor: '#111215',
    accent1: '#fff200',
    accent2: '#ffffff',
    tireStripe: '#ff2828',
    tireCompound: 'SOFT',
    airlinerUpper: '#dc0000',
    airlinerBelly: '#15161a',
    engineColor: '#dc0000',
    paintPBR: {
      metalness: 0.34,
      roughness: 0.13,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    },
    telemetrySpecs: {
      f1: { aero: 95, power: 98, grip: 93 },
      jet: { aero: 94, power: 97, grip: 91 }
    }
  },
  redbull: {
    id: 'redbull',
    name: 'Red Bull Racing',
    shortName: 'RED BULL',
    wingWordmark: 'RED BULL',
    code: 'RBR',
    chassisCode: 'RB22',
    airlinerCode: 'RBR-A350 MAX',
    description: 'Azul marino mate, nariz amarilla y detalles rojos.',
    primary: '#132048',
    secondary: '#0b1229',
    noseColor: '#fcd700',
    wingColor: '#0e1633',
    accent1: '#e10600',
    accent2: '#fcd700',
    tireStripe: '#ffd000',
    tireCompound: 'MEDIUM',
    airlinerUpper: '#132048',
    airlinerBelly: '#0b1229',
    engineColor: '#e10600',
    paintPBR: {
      metalness: 0.2,
      roughness: 0.46,
      clearcoat: 0.14,
      clearcoatRoughness: 0.45
    },
    telemetrySpecs: {
      f1: { aero: 99, power: 95, grip: 96 },
      jet: { aero: 98, power: 95, grip: 94 }
    }
  },
  mercedes: {
    id: 'mercedes',
    name: 'Mercedes-AMG',
    shortName: 'MERCEDES',
    wingWordmark: 'MERCEDES',
    code: 'MER',
    chassisCode: 'W17 E-PERF',
    airlinerCode: 'AMG-787 SILVER',
    description: 'Negro fibra de carbono, detalles plateados y líneas turquesa.',
    primary: '#171a20',
    secondary: '#cfd6de',
    noseColor: '#cfd6de',
    wingColor: '#12151a',
    accent1: '#00d2be',
    accent2: '#d5dde5',
    tireStripe: '#f4f7fa',
    tireCompound: 'HARD',
    airlinerUpper: '#181c22',
    airlinerBelly: '#bec7d1',
    engineColor: '#cfd6de',
    useCarbonBody: true,
    paintPBR: {
      metalness: 0.58,
      roughness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12
    },
    telemetrySpecs: {
      f1: { aero: 94, power: 96, grip: 95 },
      jet: { aero: 96, power: 96, grip: 93 }
    }
  },
  mclaren: {
    id: 'mclaren',
    name: 'McLaren',
    shortName: 'MCLAREN',
    wingWordmark: 'McLAREN',
    code: 'MCL',
    chassisCode: 'MCL40',
    airlinerCode: 'MCL-A350 PAPAYA',
    description: 'Naranja papaya vibrante y negro carbono.',
    primary: '#ff8000',
    secondary: '#14161b',
    noseColor: '#ff8000',
    wingColor: '#14161b',
    accent1: '#14161b',
    accent2: '#3ec6ff',
    tireStripe: '#ffd000',
    tireCompound: 'MEDIUM',
    airlinerUpper: '#ff8000',
    airlinerBelly: '#14161b',
    engineColor: '#16181e',
    paintPBR: {
      metalness: 0.32,
      roughness: 0.17,
      clearcoat: 0.96,
      clearcoatRoughness: 0.07
    },
    telemetrySpecs: {
      f1: { aero: 97, power: 96, grip: 95 },
      jet: { aero: 97, power: 95, grip: 95 }
    }
  },
  aston: {
    id: 'aston',
    name: 'Aston Martin',
    shortName: 'ASTON MARTIN',
    wingWordmark: 'ASTON MARTIN',
    code: 'AMR',
    chassisCode: 'AMR26',
    airlinerCode: 'AMR-787 VANTAGE',
    description: 'Verde británico metálico y franjas verde lima.',
    primary: '#00594f',
    secondary: '#0b1917',
    noseColor: '#00594f',
    wingColor: '#0b1917',
    accent1: '#cedc00',
    accent2: '#ffffff',
    tireStripe: '#35e066',
    tireCompound: 'INTER',
    airlinerUpper: '#00594f',
    airlinerBelly: '#091513',
    engineColor: '#00594f',
    paintPBR: {
      metalness: 0.78,
      roughness: 0.17,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    },
    telemetrySpecs: {
      f1: { aero: 95, power: 94, grip: 96 },
      jet: { aero: 96, power: 94, grip: 96 }
    }
  },
  saray_gp: {
    id: 'saray_gp',
    name: 'Saray GP Edition',
    shortName: 'SARAY GP',
    wingWordmark: 'SARAY GP',
    code: 'SGP',
    isSpecialUnlocked: true,
    chassisCode: 'SGP-01 GOLD',
    airlinerCode: 'SGP-787 ROYAL',
    description: 'Edición Especial Desbloqueada: Azul marino profundo con detalles blancos y oro imperial.',
    primary: '#0a1b3d',
    secondary: '#f4f7fc',
    noseColor: '#0a1b3d',
    wingColor: '#071229',
    accent1: '#f5c542',
    accent2: '#ffffff',
    tireStripe: '#f5c542',
    tireCompound: 'GOLD',
    airlinerUpper: '#0a1b3d',
    airlinerBelly: '#f2f6fc',
    engineColor: '#0a1b3d',
    paintPBR: {
      metalness: 0.64,
      roughness: 0.13,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04
    },
    telemetrySpecs: {
      f1: { aero: 99, power: 98, grip: 98 },
      jet: { aero: 99, power: 98, grip: 97 }
    }
  }
};

export const WEATHER_PRESETS = {
  day: {
    id: 'day',
    name: 'Día Despejado',
    shortLabel: '☀️ DÍA',
    skyTop: 0x0b3d91,
    skyMid: 0x2d8cf0,
    skyHorizon: 0x9be7ff,
    skyBottom: 0xdaf4ff,
    sunGlowColor: [1.0, 0.94, 0.78],
    sunDir: [0.55, 0.44, 0.71],
    sunLightColor: 0xfff5e0,
    sunIntensity: 2.35,
    hemiSky: 0xbbe9ff,
    hemiGround: 0x384966,
    hemiIntensity: 0.95,
    fogColor: 0x9be2ff,
    fogDensity: 0.00048,
    cloudColor: 0xffffff,
    cloudEmissive: 0x587aa8,
    cloudEmissiveIntensity: 0.28,
    starOpacity: 0.0,
    floodlightLevel: 0.0,
    envIntensity: 0.9,
    exposure: 1.12,
    nightMode: false
  },
  sunset: {
    id: 'sunset',
    name: 'Atardecer Dorado',
    shortLabel: '🌅 ATARDECER',
    skyTop: 0x1d1145,
    skyMid: 0xb93c6b,
    skyHorizon: 0xff8c3b,
    skyBottom: 0x451d3a,
    sunGlowColor: [1.0, 0.58, 0.22],
    sunDir: [0.68, 0.14, 0.72],
    sunLightColor: 0xff9d52,
    sunIntensity: 2.25,
    hemiSky: 0xffb07c,
    hemiGround: 0x381f3c,
    hemiIntensity: 0.88,
    fogColor: 0xe87b58,
    fogDensity: 0.00055,
    cloudColor: 0xffd2b8,
    cloudEmissive: 0x9e3b4e,
    cloudEmissiveIntensity: 0.42,
    starOpacity: 0.25,
    floodlightLevel: 0.35,
    envIntensity: 1.05,
    exposure: 1.16,
    nightMode: false
  },
  night: {
    id: 'night',
    name: 'Gran Premio Nocturno',
    shortLabel: '🌙 NOCTURNO',
    skyTop: 0x02040d,
    skyMid: 0x060f26,
    skyHorizon: 0x0e2147,
    skyBottom: 0x030712,
    sunGlowColor: [0.45, 0.68, 1.0],
    sunDir: [-0.45, 0.52, -0.72],
    sunLightColor: 0x7ab0ff,
    sunIntensity: 0.75,
    hemiSky: 0x3a62a8,
    hemiGround: 0x10182b,
    hemiIntensity: 0.65,
    fogColor: 0x071126,
    fogDensity: 0.00058,
    cloudColor: 0x1e2c4a,
    cloudEmissive: 0x0b1630,
    cloudEmissiveIntensity: 0.32,
    starOpacity: 0.95,
    floodlightLevel: 1.0,
    envIntensity: 0.68,
    exposure: 1.22,
    nightMode: true
  }
};

export const TEAM_ORDER = ['ferrari', 'redbull', 'mercedes', 'mclaren', 'aston', 'saray_gp'];
export const PILOT_ORDER = ['jeferson', 'saray'];
export const WEATHER_ORDER = ['day', 'sunset', 'night'];
export const LAP_OPTIONS = [1, 3, 5];

export function getDistinctRivalConfig(playerPilotId, playerTeamId) {
  const rivalPilotId = playerPilotId === 'jeferson' ? 'saray' : 'jeferson';
  const preferredRivalMap = {
    ferrari: 'redbull',
    redbull: 'ferrari',
    mercedes: 'mclaren',
    mclaren: 'ferrari',
    aston: 'mercedes',
    saray_gp: 'ferrari'
  };
  const rivalTeamId = preferredRivalMap[playerTeamId] || TEAM_ORDER.find((t) => t !== playerTeamId);
  return {
    pilot: PILOTS[rivalPilotId],
    team: TEAMS[rivalTeamId]
  };
}
