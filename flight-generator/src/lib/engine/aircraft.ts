// The 32 aircraft. Data stays in the units of the original tables (nm, ft, lb, kt);
// everything shown to the user goes through units.ts (kg, m, nm, kt/Mach, ft).

export interface Aircraft {
  name: string;
  rangeNm: number;
  minRunwayFt: number;
  cruiseKt: number;
  cargo: boolean;
  /** Needs a paved runway at both ends (jets, airliners, pressurised twins). */
  paved: boolean;
  fuelCapLb: number;
  /** Average cruise fuel burn, lb per hour. */
  fuelPph: number;
  /** Typical cruise altitude on a full-length leg, feet. Short legs fly lower. */
  cruiseAltFt: number;
}

export const AIRCRAFT: Aircraft[] = [
  { name: "Boeing 727-200", rangeNm: 2400, minRunwayFt: 6000, cruiseKt: 467, cargo: false, paved: true, fuelCapLb: 54000, fuelPph: 10000, cruiseAltFt: 35000 },
  { name: "Boeing 757-200", rangeNm: 3915, minRunwayFt: 6000, cruiseKt: 470, cargo: false, paved: true, fuelCapLb: 77000, fuelPph: 8000, cruiseAltFt: 37000 },
  { name: "Boeing 767-300ER", rangeNm: 5990, minRunwayFt: 8500, cruiseKt: 470, cargo: false, paved: true, fuelCapLb: 161700, fuelPph: 11500, cruiseAltFt: 37000 },
  { name: "Boeing 777-200ER", rangeNm: 7065, minRunwayFt: 8500, cruiseKt: 490, cargo: false, paved: true, fuelCapLb: 303000, fuelPph: 18500, cruiseAltFt: 37000 },
  { name: "Boeing 777-300ER", rangeNm: 7370, minRunwayFt: 9500, cruiseKt: 490, cargo: false, paved: true, fuelCapLb: 320900, fuelPph: 19500, cruiseAltFt: 37000 },
  { name: "Boeing 777F", rangeNm: 4970, minRunwayFt: 9500, cruiseKt: 490, cargo: true, paved: true, fuelCapLb: 320900, fuelPph: 21000, cruiseAltFt: 35000 },
  { name: "Concorde", rangeNm: 3900, minRunwayFt: 11500, cruiseKt: 1170, cargo: false, paved: true, fuelCapLb: 210900, fuelPph: 45000, cruiseAltFt: 58000 },
  { name: "Cessna C337 Skymaster", rangeNm: 1325, minRunwayFt: 1700, cruiseKt: 165, cargo: false, paved: false, fuelCapLb: 888, fuelPph: 100, cruiseAltFt: 10500 },
  { name: "Cessna 208B Grand Caravan", rangeNm: 1070, minRunwayFt: 1900, cruiseKt: 185, cargo: true, paved: false, fuelCapLb: 2224, fuelPph: 350, cruiseAltFt: 10000 },
  { name: "Bombardier Dash 8 Q400", rangeNm: 1100, minRunwayFt: 4200, cruiseKt: 360, cargo: false, paved: true, fuelCapLb: 11700, fuelPph: 3000, cruiseAltFt: 25000 },
  { name: "Fokker 70", rangeNm: 1840, minRunwayFt: 4500, cruiseKt: 440, cargo: false, paved: true, fuelCapLb: 23650, fuelPph: 4800, cruiseAltFt: 35000 },
  { name: "Fokker 100", rangeNm: 1710, minRunwayFt: 6000, cruiseKt: 440, cargo: false, paved: true, fuelCapLb: 23650, fuelPph: 5300, cruiseAltFt: 35000 },
  { name: "Bombardier Global 6000", rangeNm: 6000, minRunwayFt: 6500, cruiseKt: 487, cargo: false, paved: true, fuelCapLb: 45050, fuelPph: 3300, cruiseAltFt: 43000 },
  { name: "Gulfstream G650ER", rangeNm: 7500, minRunwayFt: 6000, cruiseKt: 488, cargo: false, paved: true, fuelCapLb: 48200, fuelPph: 2900, cruiseAltFt: 45000 },
  { name: "Airbus A310-300", rangeNm: 5150, minRunwayFt: 7500, cruiseKt: 460, cargo: false, paved: true, fuelCapLb: 133000, fuelPph: 10500, cruiseAltFt: 37000 },
  { name: "Airbus A400M", rangeNm: 1800, minRunwayFt: 3000, cruiseKt: 410, cargo: true, paved: false, fuelCapLb: 111300, fuelPph: 12000, cruiseAltFt: 31000 },
  { name: "Airbus A320-200neo", rangeNm: 3400, minRunwayFt: 6400, cruiseKt: 455, cargo: false, paved: true, fuelCapLb: 42000, fuelPph: 5300, cruiseAltFt: 37000 },
  { name: "Airbus A330-900neo", rangeNm: 7200, minRunwayFt: 7500, cruiseKt: 470, cargo: false, paved: true, fuelCapLb: 245000, fuelPph: 14500, cruiseAltFt: 39000 },
  { name: "Airbus A321-200", rangeNm: 3200, minRunwayFt: 7000, cruiseKt: 455, cargo: false, paved: true, fuelCapLb: 50000, fuelPph: 6300, cruiseAltFt: 35000 },
  { name: "Airbus A320-212", rangeNm: 2700, minRunwayFt: 6400, cruiseKt: 447, cargo: false, paved: true, fuelCapLb: 42700, fuelPph: 6000, cruiseAltFt: 37000 },
  { name: "Airbus A321neo XLR", rangeNm: 4700, minRunwayFt: 7000, cruiseKt: 455, cargo: false, paved: true, fuelCapLb: 80800, fuelPph: 6800, cruiseAltFt: 37000 },
  { name: "Airbus A340-600", rangeNm: 7500, minRunwayFt: 10000, cruiseKt: 472, cargo: false, paved: true, fuelCapLb: 345000, fuelPph: 20000, cruiseAltFt: 39000 },
  { name: "Airbus A340-300", rangeNm: 7400, minRunwayFt: 10000, cruiseKt: 470, cargo: false, paved: true, fuelCapLb: 260000, fuelPph: 15000, cruiseAltFt: 39000 },
  { name: "Airbus A350-900", rangeNm: 8300, minRunwayFt: 8500, cruiseKt: 488, cargo: false, paved: true, fuelCapLb: 248700, fuelPph: 13000, cruiseAltFt: 41000 },
  { name: "Airbus A380", rangeNm: 8000, minRunwayFt: 9800, cruiseKt: 488, cargo: false, paved: true, fuelCapLb: 564000, fuelPph: 30000, cruiseAltFt: 41000 },
  { name: "Piaggio P-180 Avanti", rangeNm: 1720, minRunwayFt: 3000, cruiseKt: 402, cargo: false, paved: true, fuelCapLb: 2800, fuelPph: 600, cruiseAltFt: 39000 },
  { name: "Daher TBM 930", rangeNm: 1730, minRunwayFt: 2300, cruiseKt: 330, cargo: false, paved: false, fuelCapLb: 1950, fuelPph: 340, cruiseAltFt: 28000 },
  { name: "Diamond DA-50", rangeNm: 750, minRunwayFt: 1800, cruiseKt: 181, cargo: false, paved: false, fuelCapLb: 600, fuelPph: 87, cruiseAltFt: 12000 },
  { name: "Cessna 182", rangeNm: 915, minRunwayFt: 1400, cruiseKt: 145, cargo: false, paved: false, fuelCapLb: 522, fuelPph: 78, cruiseAltFt: 10500 },
  { name: "Draco X", rangeNm: 1000, minRunwayFt: 500, cruiseKt: 180, cargo: false, paved: false, fuelCapLb: 670, fuelPph: 110, cruiseAltFt: 7500 },
  { name: "Lockheed L-1011 Tristar 500", rangeNm: 6100, minRunwayFt: 9000, cruiseKt: 480, cargo: false, paved: true, fuelCapLb: 159600, fuelPph: 11800, cruiseAltFt: 35000 },
  { name: "Lockheed C-130 Hercules", rangeNm: 2050, minRunwayFt: 3000, cruiseKt: 292, cargo: true, paved: false, fuelCapLb: 62000, fuelPph: 5500, cruiseAltFt: 24000 },
];

export const AIRCRAFT_BY_NAME: Record<string, Aircraft> = Object.fromEntries(AIRCRAFT.map((a) => [a.name, a]));

export const CATEGORIES: Record<string, string[]> = {
  All: AIRCRAFT.map((a) => a.name),
  'GA & Light': ['Cessna 182', 'Diamond DA-50', 'Draco X', 'Cessna C337 Skymaster', 'Cessna 208B Grand Caravan'],
  Turboprop: ['Daher TBM 930', 'Piaggio P-180 Avanti', 'Bombardier Dash 8 Q400', 'Cessna 208B Grand Caravan'],
  Narrowbody: ['Fokker 70', 'Fokker 100', 'Boeing 727-200', 'Boeing 757-200', 'Airbus A320-212', 'Airbus A320-200neo', 'Airbus A321-200', 'Airbus A321neo XLR', 'Concorde'],
  Widebody: ['Boeing 767-300ER', 'Boeing 777-200ER', 'Boeing 777-300ER', 'Airbus A310-300', 'Airbus A330-900neo', 'Airbus A340-300', 'Airbus A340-600', 'Airbus A350-900', 'Airbus A380', 'Lockheed L-1011 Tristar 500', 'Gulfstream G650ER', 'Bombardier Global 6000'],
  Cargo: ['Boeing 777F', 'Lockheed C-130 Hercules', 'Airbus A400M', 'Cessna 208B Grand Caravan'],
  Special: ['Concorde', 'Draco X'],
};

/** Major freight hubs used by cargo mode. */
export const CARGO_HUBS = new Set([
  'KLAX', 'KMEM', 'KSDF', 'KORD', 'KJFK', 'KATL', 'KCVG', 'PANC', 'KMIA', 'KIAH', 'KDFW', 'KSNA', 'KONT',
  'EDDF', 'EHAM', 'EGLL', 'LFPG', 'LEMD', 'LIRF', 'ELLX', 'LEBL', 'EIDW', 'EGKK', 'EGCC',
  'OMDB', 'OERK', 'OKBK', 'VHHH', 'ZGSZ', 'ZBAA', 'ZSPD', 'RJAA', 'RKSI', 'WSSS', 'VTBS', 'VIDP', 'VABB',
  'FAOR', 'HECA', 'DNMM', 'HAAB', 'FMMI',
  'SCEL', 'SBGR', 'MMMX', 'SKBO',
  'YMML', 'YSSY', 'YPPH', 'NZAA',
]);

export const CONTINENTS: { code: string; name: string }[] = [
  { code: 'AF', name: 'Africa' },
  { code: 'AN', name: 'Antarctica' },
  { code: 'AS', name: 'Asia' },
  { code: 'EU', name: 'Europe' },
  { code: 'NA', name: 'North America' },
  { code: 'OC', name: 'Oceania' },
  { code: 'SA', name: 'South America' },
];
export const ANY = 'ANY';
export const continentName = (code: string) => CONTINENTS.find((c) => c.code === code)?.name ?? (code === ANY ? 'Anywhere' : code);

/** Hours the aircraft can fly at cruise on a full range. */
export const enduranceH = (a: Aircraft) => a.rangeNm / a.cruiseKt;
