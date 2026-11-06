// Aircraft presets. Core figures (max RPM, reduction ratio, blade count) are cited;
// phase RPMs are typical operating values and are marked as such. Everything is editable,
// and the numbers are a starting point, not a type certificate.

export type Category = 'warbird' | 'turboprop' | 'piston' | 'helicopter';
export type Phase = 'ground' | 'takeoff' | 'cruise';
export type Confidence = 'sourced' | 'mixed' | 'approximate';

export interface Rotor {
  id: 'main' | 'tail';
  label: string;
  rpm: number;
  blades: number;
}

export interface PhaseRpm {
  ground: number;
  takeoff: number;
  cruise: number;
}

export interface Aircraft {
  id: string;
  name: string;
  short: string;
  category: Category;
  engine: string;
  engineRpm: number;
  gearRatio: number;
  blades: number;
  phases: PhaseRpm;
  rotors?: Rotor[];
  rotorNote?: string;
  sourceLabel: string;
  sourceUrl: string;
  confidence: Confidence;
  note: string;
  custom?: boolean;
}

export const CATEGORIES: { id: Category; name: string; note: string }[] = [
  { id: 'warbird', name: 'Warbirds', note: 'Geared V12s and big radials' },
  { id: 'turboprop', name: 'Turboprops', note: 'Free-turbine, governed prop RPM' },
  { id: 'piston', name: 'Piston GA', note: 'Direct-drive light aircraft' },
  { id: 'helicopter', name: 'Helicopters', note: 'Main and tail rotors' },
];

export const PHASES: { id: Phase; name: string; short: string; note: string }[] = [
  { id: 'ground', name: 'Ground run / taxi', short: 'Ground', note: 'Idle and taxi power' },
  { id: 'takeoff', name: 'Take-off & climb', short: 'Take-off', note: 'Full power, highest RPM' },
  { id: 'cruise', name: 'Cruise / display pass', short: 'Cruise', note: 'Fast cruise or a display pass' },
];

const s = (
  id: string,
  name: string,
  short: string,
  category: Category,
  engine: string,
  engineRpm: number,
  gearRatio: number,
  blades: number,
  phases: PhaseRpm,
  sourceLabel: string,
  sourceUrl: string,
  confidence: Confidence,
  note: string,
): Aircraft => ({
  id,
  name,
  short,
  category,
  engine,
  engineRpm,
  gearRatio,
  blades,
  phases,
  sourceLabel,
  sourceUrl,
  confidence,
  note,
});

export const PRESETS: Aircraft[] = [
  // ---------------- Warbirds ----------------
  s(
    'spitfire-merlin',
    'Spitfire Mk IX — Merlin',
    'Spitfire (Merlin)',
    'warbird',
    'Rolls-Royce Merlin 66',
    3000,
    0.477,
    4,
    { ground: 1100, takeoff: 3000, cruise: 2650 },
    'Rolls-Royce Merlin (Wikipedia) — 0.477:1 reduction gear; 3,000 rpm',
    'https://en.wikipedia.org/wiki/Rolls-Royce_Merlin',
    'mixed',
    'Reduction gear 0.477:1 and 3,000 rpm are from the Merlin page; 4-blade propeller is the Mk IX fit. Phase RPMs are typical airshow values.',
  ),
  s(
    'spitfire-griffon',
    'Spitfire — Griffon',
    'Spitfire (Griffon)',
    'warbird',
    'Rolls-Royce Griffon 65',
    2750,
    0.51,
    5,
    { ground: 1200, takeoff: 2750, cruise: 2400 },
    'Rolls-Royce Griffon (Wikipedia) — 0.51:1, 2,750 rpm',
    'https://en.wikipedia.org/wiki/Rolls-Royce_Griffon',
    'mixed',
    'Griffon 65 reduction gear 0.51:1 and 2,750 rpm are stated in the specifications. Late Griffon Spitfires used five-blade props. Phase RPMs typical.',
  ),
  s(
    'hurricane',
    'Hurricane Mk I',
    'Hurricane',
    'warbird',
    'Rolls-Royce Merlin III',
    3000,
    0.477,
    3,
    { ground: 1000, takeoff: 3000, cruise: 2600 },
    'Hawker Hurricane / Rolls-Royce Merlin (Wikipedia)',
    'https://en.wikipedia.org/wiki/Hawker_Hurricane',
    'approximate',
    'Merlin III max 3,000 rpm; the 0.477:1 gear is the Merlin family figure. Three-blade Rotol/DH propeller. Phase RPMs typical.',
  ),
  s(
    'p51',
    'P-51D Mustang',
    'P-51 Mustang',
    'warbird',
    'Packard V-1650-7 Merlin',
    3000,
    0.479,
    4,
    { ground: 1200, takeoff: 3000, cruise: 2700 },
    'North American P-51 Mustang / Packard V-1650 (Wikipedia)',
    'https://en.wikipedia.org/wiki/North_American_P-51_Mustang',
    'approximate',
    'V-1650-7 rated at 3,000 rpm; 0.479:1 is the commonly quoted Packard Merlin propeller gear and is marked approximate. Four-blade Hamilton Standard. Phase RPMs typical.',
  ),
  s(
    'p47',
    'P-47D Thunderbolt',
    'P-47',
    'warbird',
    'Pratt & Whitney R-2800-59',
    2700,
    0.5,
    4,
    { ground: 1100, takeoff: 2700, cruise: 2450 },
    'Republic P-47 Thunderbolt / P&W R-2800 (Wikipedia)',
    'https://en.wikipedia.org/wiki/Republic_P-47_Thunderbolt',
    'approximate',
    'R-2800-59 take-off rating is 2,700 rpm. The 0.5:1 propeller reduction gear is representative of the B-series installation and is marked approximate. Four-blade paddle prop. Phase RPMs typical.',
  ),
  s(
    'f4u',
    'F4U-1D Corsair',
    'F4U Corsair',
    'warbird',
    'Pratt & Whitney R-2800-8W',
    2700,
    0.5,
    3,
    { ground: 1100, takeoff: 2700, cruise: 2450 },
    'Vought F4U Corsair / P&W R-2800 (Wikipedia)',
    'https://en.wikipedia.org/wiki/Vought_F4U_Corsair',
    'approximate',
    'R-2800-8W at 2,700 rpm; 0.5:1 gear representative and marked approximate. Three-blade Hamilton Standard. Phase RPMs typical.',
  ),
  s(
    'b17',
    'B-17G Flying Fortress',
    'B-17',
    'warbird',
    'Wright R-1820-97 Cyclone',
    2500,
    0.5,
    3,
    { ground: 1000, takeoff: 2500, cruise: 2250 },
    'Boeing B-17 / Wright R-1820 (Wikipedia)',
    'https://en.wikipedia.org/wiki/Boeing_B-17_Flying_Fortress',
    'approximate',
    'R-1820-97 take-off RPM around 2,500; 0.5:1 gear is representative and marked approximate. Three-blade props. Phase RPMs typical.',
  ),
  s(
    'b25',
    'B-25J Mitchell',
    'B-25',
    'warbird',
    'Wright R-2600-29 Cyclone 14',
    2600,
    0.5,
    3,
    { ground: 1000, takeoff: 2600, cruise: 2300 },
    'North American B-25 / Wright R-2600 (Wikipedia)',
    'https://en.wikipedia.org/wiki/North_American_B-25_Mitchell',
    'approximate',
    'R-2600 take-off RPM around 2,600; 0.5:1 gear representative and marked approximate. Three-blade props. Phase RPMs typical.',
  ),
  s(
    'dc3',
    'DC-3 / C-47',
    'DC-3 / C-47',
    'warbird',
    'Pratt & Whitney R-1830-92 Twin Wasp',
    2700,
    0.5,
    3,
    { ground: 1000, takeoff: 2700, cruise: 2350 },
    'Douglas DC-3 / P&W R-1830 (Wikipedia)',
    'https://en.wikipedia.org/wiki/Douglas_DC-3',
    'approximate',
    'R-1830-92 max 2,700 rpm; 0.5:1 gear representative and marked approximate. Three-blade props. Phase RPMs typical.',
  ),
  s(
    't6',
    'T-6 Harvard / Texan',
    'T-6 Harvard',
    'warbird',
    'Pratt & Whitney R-1340-AN-1',
    2250,
    1,
    2,
    { ground: 900, takeoff: 2250, cruise: 2000 },
    'North American T-6 Texan / P&W R-1340 (Wikipedia)',
    'https://en.wikipedia.org/wiki/North_American_T-6_Texan',
    'approximate',
    'R-1340-AN-1 at 2,250 rpm; direct-drive (ratio 1.0) is the usual T-6 installation and is marked approximate. Two-blade prop. Phase RPMs typical.',
  ),
  s(
    'chipmunk',
    'DHC-1 Chipmunk',
    'Chipmunk',
    'warbird',
    'de Havilland Gipsy Major 10',
    2550,
    1,
    2,
    { ground: 800, takeoff: 2550, cruise: 2300 },
    'DHC-1 Chipmunk / Gipsy Major (Wikipedia)',
    'https://en.wikipedia.org/wiki/De_Havilland_Canada_DHC-1_Chipmunk',
    'approximate',
    'Gipsy Major is direct-drive; 2,550 rpm is the usual max. Two-blade prop. Phase RPMs typical.',
  ),
  s(
    'tiger-moth',
    'Tiger Moth',
    'Tiger Moth',
    'warbird',
    'de Havilland Gipsy Major I',
    2350,
    1,
    2,
    { ground: 750, takeoff: 2350, cruise: 2100 },
    'de Havilland Tiger Moth / Gipsy Major (Wikipedia)',
    'https://en.wikipedia.org/wiki/De_Havilland_Tiger_Moth',
    'approximate',
    'Gipsy Major is direct-drive; 2,350 rpm max. Two-blade wooden prop. Phase RPMs typical.',
  ),
  s(
    'yak52',
    'Yak-52',
    'Yak-52',
    'warbird',
    'Vedeneyev M-14P',
    2600,
    0.658,
    2,
    { ground: 1000, takeoff: 2600, cruise: 2400 },
    'Yakovlev Yak-52 / Vedeneyev M-14 (Wikipedia)',
    'https://en.wikipedia.org/wiki/Yakovlev_Yak-52',
    'approximate',
    'M-14P max 2,600 rpm and 0.658:1 reduction gear are the standard Yak-52 figures; the exact ratio is marked approximate. Two-blade V530 prop. Phase RPMs typical.',
  ),
  s(
    'bf109',
    'Bf 109 G-6',
    'Bf 109',
    'warbird',
    'Daimler-Benz DB 605A',
    2800,
    0.587,
    3,
    { ground: 1100, takeoff: 2800, cruise: 2500 },
    'Messerschmitt Bf 109 / DB 605 (Wikipedia)',
    'https://en.wikipedia.org/wiki/Messerschmitt_Bf_109',
    'approximate',
    'DB 605 max around 2,800 rpm; 0.587:1 propeller reduction gear is representative and marked approximate. Three-blade VDM prop. Phase RPMs typical.',
  ),
  s(
    'buchon',
    'HA-1112 Buchón',
    'Buchón',
    'warbird',
    'Rolls-Royce Merlin 500-45',
    3000,
    0.477,
    4,
    { ground: 1200, takeoff: 3000, cruise: 2700 },
    'Hispano Aviación HA-1112 / Rolls-Royce Merlin (Wikipedia)',
    'https://en.wikipedia.org/wiki/Hispano_Aviaci%C3%B3n_HA-1112',
    'approximate',
    'Buchón uses a Merlin 500-45; 3,000 rpm and 0.477:1 are the Merlin family figures. Four-blade prop. Phase RPMs typical.',
  ),

  // ---------------- Turboprops ----------------
  s(
    'atr72',
    'ATR 72-600',
    'ATR 72',
    'turboprop',
    'Pratt & Whitney Canada PW127M',
    1200,
    1,
    6,
    { ground: 1000, takeoff: 1200, cruise: 1200 },
    'ATR 72 (Wikipedia) — PW127, six-blade propeller',
    'https://en.wikipedia.org/wiki/ATR_72',
    'mixed',
    'Turboprop: the RPM entered is propeller RPM, governed at about 1,200; ratio 1.0. Six-blade prop. Phase RPMs typical.',
  ),
  s(
    'q400',
    'Dash 8-400',
    'Dash 8-400',
    'turboprop',
    'Pratt & Whitney Canada PW150A',
    1020,
    1,
    6,
    { ground: 850, takeoff: 1020, cruise: 1020 },
    'Bombardier Dash 8 / PW150 (Wikipedia)',
    'https://en.wikipedia.org/wiki/De_Havilland_Canada_Dash_8',
    'mixed',
    'Turboprop: propeller RPM around 1,020, ratio 1.0. Six-blade Dowty R408. Phase RPMs typical.',
  ),
  s(
    'kingair350',
    'King Air 350',
    'King Air 350',
    'turboprop',
    'Pratt & Whitney Canada PT6A-60A',
    1900,
    1,
    4,
    { ground: 1500, takeoff: 1900, cruise: 1900 },
    'Beechcraft King Air (Wikipedia) — PT6A, four-blade propeller',
    'https://en.wikipedia.org/wiki/Beechcraft_King_Air',
    'mixed',
    'Turboprop: propeller RPM governed around 1,900, ratio 1.0. Four-blade Hartzell. Phase RPMs typical.',
  ),
  s(
    'pc12',
    'Pilatus PC-12 NGX',
    'PC-12',
    'turboprop',
    'Pratt & Whitney Canada PT6A-67P',
    1700,
    1,
    5,
    { ground: 1400, takeoff: 1700, cruise: 1700 },
    'Pilatus PC-12 (Wikipedia) — PT6A-67P, five-blade propeller',
    'https://en.wikipedia.org/wiki/Pilatus_PC-12',
    'mixed',
    'Turboprop: propeller RPM around 1,700, ratio 1.0. Five-blade Hartzell on the NGX. Phase RPMs typical.',
  ),
  s(
    'c130',
    'C-130H Hercules',
    'C-130',
    'turboprop',
    'Allison T56-A-15',
    1020,
    1,
    4,
    { ground: 850, takeoff: 1020, cruise: 1020 },
    'Lockheed C-130 Hercules / Allison T56 (Wikipedia)',
    'https://en.wikipedia.org/wiki/Lockheed_C-130_Hercules',
    'mixed',
    'Turboprop: propeller RPM about 1,020, ratio 1.0. Four-blade props on the H model; the J uses six-blade NP2000. Phase RPMs typical.',
  ),
  s(
    'a400m',
    'A400M Atlas',
    'A400M',
    'turboprop',
    'Europrop TP400-D6',
    730,
    1,
    8,
    { ground: 600, takeoff: 730, cruise: 730 },
    'Airbus A400M / Europrop TP400 (Wikipedia)',
    'https://en.wikipedia.org/wiki/Airbus_A400M_Atlas',
    'approximate',
    'Turboprop: eight-blade prop, take-off propeller RPM around 730 (approximate), ratio 1.0. Phase RPMs typical.',
  ),

  // ---------------- Piston GA ----------------
  s(
    'c172',
    'Cessna 172S',
    'Cessna 172',
    'piston',
    'Lycoming IO-360-L2A',
    2700,
    1,
    2,
    { ground: 1000, takeoff: 2700, cruise: 2400 },
    'Cessna 172 (Wikipedia) — IO-360, fixed-pitch two-blade prop',
    'https://en.wikipedia.org/wiki/Cessna_172',
    'mixed',
    'Direct-drive Lycoming, max 2,700 rpm, ratio 1.0. Two-blade fixed-pitch propeller on the 172S. Phase RPMs typical.',
  ),
  s(
    'pa28',
    'PA-28-181 Archer',
    'PA-28',
    'piston',
    'Lycoming O-360-A4M',
    2700,
    1,
    2,
    { ground: 1000, takeoff: 2700, cruise: 2450 },
    'Piper PA-28 Cherokee (Wikipedia) — O-360, two-blade prop',
    'https://en.wikipedia.org/wiki/Piper_PA-28_Cherokee',
    'mixed',
    'Direct-drive Lycoming, max 2,700 rpm, ratio 1.0. Two-blade prop. Phase RPMs typical.',
  ),
  s(
    'extra330',
    'Extra 330SC',
    'Extra 330',
    'piston',
    'Lycoming AEIO-580-B1A',
    2700,
    1,
    3,
    { ground: 1200, takeoff: 2700, cruise: 2600 },
    'Extra 330 (Wikipedia) — AEIO-580, three-blade prop',
    'https://en.wikipedia.org/wiki/Extra_330',
    'mixed',
    'Direct-drive AEIO-580, max 2,700 rpm, ratio 1.0. Three-blade MT prop. Phase RPMs typical.',
  ),

  // ---------------- Helicopters ----------------
  {
    ...s(
      'h125',
      'H125 / AS350 B3',
      'H125',
      'helicopter',
      'Turbomeca Arriel 2D',
      394,
      1,
      3,
      { ground: 394, takeoff: 394, cruise: 394 },
      'Airbus H125 (AS350) / GlobalSecurity AS350 data',
      'https://en.wikipedia.org/wiki/Eurocopter_AS350_%C3%89cureuil',
      'approximate',
      'Rotor RPM is entered directly (ratio 1.0). Main rotor about 394 rpm, three blades; tail rotor about 2,083 rpm, two blades. Values are typical and marked approximate.',
    ),
    rotors: [
      { id: 'main', label: 'Main rotor', rpm: 394, blades: 3 },
      { id: 'tail', label: 'Tail rotor', rpm: 2083, blades: 2 },
    ],
    rotorNote: 'Both rotors turn at governed, nearly constant RPM in flight. Pick the disc you want to blur.',
  },
  {
    ...s(
      'aw139',
      'AW139',
      'AW139',
      'helicopter',
      'Pratt & Whitney Canada PT6C-67C',
      395,
      1,
      5,
      { ground: 395, takeoff: 395, cruise: 395 },
      'Leonardo AW139 data / Wikipedia',
      'https://en.wikipedia.org/wiki/AgustaWestland_AW139',
      'approximate',
      'Rotor RPM is entered directly (ratio 1.0). Main rotor about 395 rpm, five blades; tail rotor about 2,100 rpm, four blades. Values are typical and marked approximate.',
    ),
    rotors: [
      { id: 'main', label: 'Main rotor', rpm: 395, blades: 5 },
      { id: 'tail', label: 'Tail rotor', rpm: 2100, blades: 4 },
    ],
    rotorNote: 'Both rotors turn at governed, nearly constant RPM in flight. Pick the disc you want to blur.',
  },
  {
    ...s(
      'chinook',
      'CH-47F Chinook',
      'Chinook',
      'helicopter',
      'Lycoming T55-GA-714A',
      225,
      1,
      3,
      { ground: 225, takeoff: 225, cruise: 225 },
      'GlobalSecurity CH-47D specifications — rotor speed 225 r/min',
      'https://www.globalsecurity.org/military/systems/aircraft/ch-47d-specs.htm',
      'mixed',
      'Two tandem three-blade rotors, both at 225 rpm. There is no tail rotor. Rotor speed cited by GlobalSecurity; blade count and phase values from the type.',
    ),
    rotors: [
      { id: 'main', label: 'Forward rotor', rpm: 225, blades: 3 },
      { id: 'tail', label: 'Aft rotor', rpm: 225, blades: 3 },
    ],
    rotorNote: 'Tandem rotors: forward and aft, no tail rotor. Both turn at the same governed speed.',
  },
];

export function aircraftById(id: string, custom: Aircraft[] = []): Aircraft {
  return custom.find((a) => a.id === id) || PRESETS.find((a) => a.id === id) || PRESETS[0];
}

export function categoryName(id: Category): string {
  return CATEGORIES.find((c) => c.id === id)?.name || id;
}

export function phaseRpm(a: Aircraft, phase: Phase): number {
  return a.phases[phase] || a.engineRpm;
}

export function rotorFor(a: Aircraft, rotor: 'main' | 'tail'): Rotor | undefined {
  return a.rotors?.find((r) => r.id === rotor);
}

export function sourceConfidenceLabel(c: Confidence): string {
  if (c === 'sourced') return 'Sourced';
  if (c === 'mixed') return 'Sourced core · typical phases';
  return 'Partly approximate';
}
