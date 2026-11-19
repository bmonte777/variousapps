// OM-CL — Checklists, Edition 1 Rev. 0 (Phase 3 Operations Manual). Item text is the manual's, in English.
// Each template knows when it applies; the app offers the ones that match the job.
import type { Job } from './models';
import { service } from './models';

export interface CheckItem {
  id: string;
  text: string;
  group?: string;
}

export interface ChecklistDef {
  id: string;
  section: string; // OM-CL section number
  title: string;
  when: 'booking' | 'survey' | 'flight' | 'end';
  applies: (job: Job) => boolean;
  items: CheckItem[];
}

const items = (prefix: string, group: string | undefined, list: string[]): CheckItem[] =>
  list.map((text, i) => ({ id: `${prefix}${String(i + 1).padStart(2, '0')}`, text, group }));

const fam = (job: Job) => service(job.service).family;
const code = (job: Job) => job.service.toUpperCase();

export const CHECKLISTS: ChecklistDef[] = [
  {
    id: 'accept',
    section: '2',
    title: 'Job acceptance',
    when: 'booking',
    applies: () => true,
    items: [
      ...items('ab', 'Both countries', [
        'Service inside the OM scope (Part A section 2); route Open A2, or STS-02 only when declared and recognised',
        "Client's written authorisation; site access; permit to work; owner consents requested",
        'Data roles agreed (controller and processor); DPIA done for S1 or S2',
        'Insurance covers the service, the country and the configuration',
        'Service conditions window is realistic (thermal services, Part B sections 6–7)',
        'Crew needs (marshal, observers) booked and on the quote',
      ]),
    ],
  },
  {
    id: 'accept-pt',
    section: '2',
    title: 'Job acceptance · Portugal',
    when: 'booking',
    applies: (j) => j.country === 'PT',
    items: items('ap', 'Portugal', [
      'Site outside red zones; airport protection-area ceiling (30/60/80 m) above the planned height',
      'AAN: standing authorisation covers the municipality and dates, or application filed at least 10 days ahead',
      'Aerodrome director (within 2.5 km of an uncontrolled aerodrome), capitania (coast) or ICNF (protected areas) asked where needed',
    ]),
  },
  {
    id: 'accept-es',
    section: '2',
    title: 'Job acceptance · Spain',
    when: 'booking',
    applies: (j) => j.country === 'ES',
    items: items('ae', 'Spain', [
      'ENAIRE Drones checked, including ZRVF photo-restricted zones',
      'Interior notice filed for towns and crowds, at least 5 calendar days ahead',
      "Art. 39 infrastructure owner's permission; art. 40 building owner's consent",
      'Controlled airspace: at or below 60 m, line of sight and outside aerodrome zones, or an ENAIRE Planea request (at least 10 days; AENA aerodromes 20 days)',
      'Port authority, Capitanía or environmental authority where relevant',
      'STS-02 work: AESA receipt on file',
      'Times planned in Spanish local time (one hour ahead of Portugal)',
    ]),
  },
  {
    id: 'survey-desk',
    section: '3',
    title: 'Site survey · at the desk (by T−2)',
    when: 'survey',
    applies: () => true,
    items: items('sd', undefined, [
      'Satellite imagery and street-level views reviewed; obstacles and wires noted',
      'Zones and NOTAMs checked',
      'People: roads, paths, schools, markets or events nearby',
      'TOLA, pilot positions and two emergency landing spots chosen',
      'Access, parking and the route to the nearest emergency department',
      'Site risk assessment started (OM-R section 7)',
    ]),
  },
  {
    id: 'survey-site',
    section: '3',
    title: 'Site survey · on site (before the first flight)',
    when: 'survey',
    applies: () => true,
    items: items('ss', undefined, [
      'Site induction done; PPE worn',
      'Obstacle heights measured with the laser rangefinder; wires located',
      'TOLA set: 3 × 3 m pad, 5 m from obstacles, no wires above; cordon and signs in public places',
      'People buffer marked; marshals and involved persons briefed',
      'Interference sources and ATEX boundaries identified',
      'Wind at the TOLA, visibility, temperature and humidity logged',
      'RTK fix and 4G coverage confirmed',
      'Emergency: 112, site emergency number and hospital in the job file; extinguisher and first-aid kit out',
      'Site risk assessment confirmed and signed',
    ]),
  },
  {
    id: 'preflight',
    section: '4',
    title: 'Pre-flight and pre-take-off',
    when: 'flight',
    applies: () => true,
    items: [
      ...items('pf', 'Pre-flight', [
        'RPIC fit (IMSAFE) and current (day, night, STS-02 as needed)',
        'Permissions in the job file and on the controller',
        'Arms locked; frame undamaged; propellers sound and secure; motors turn freely',
        'Gimbal cover off; lenses, vision sensors, LiDAR window and radar cover clean',
        'Battery: serial noted, under 200 cycles, no warnings, at least 15 °C when the air is below 10 °C, fully seated',
        'Controller at least 50%; firmware matches the maintenance log',
        'microSD card in, with space',
        'Configuration (A–D) as planned; accessories secure',
      ]),
      ...items('po', 'After power-on', [
        'Remote ID broadcasting the operator number; class shown C2 (C6 for STS-02)',
        'No compass, IMU, vision or battery warnings',
        'GNSS healthy; RTK FIX for mapping',
        'Home point recorded',
        'Maximum altitude = planned + 10 m, capped at 120 m or the zone ceiling',
        'RTH altitude from the desk plan; signal-loss action RTH; low-battery RTH on',
        'Obstacle avoidance on (brake)',
        'Low-speed mode tested',
        'Camera settings for the service (formats, gain mode, interval)',
        'Mission loaded; altitude reference and first leg checked',
      ]),
      ...items('pt', 'Pre-take-off', [
        'TOLA clear; buffer and cordon in place',
        'Crew in position; radio check done',
        'Sky scanned and clear',
        '“Taking off” called; 3 m hover check for 10 s',
      ]),
    ],
  },
  {
    id: 'svc-thermal',
    section: '5',
    title: 'Service additions · thermal (T1–T7)',
    when: 'flight',
    applies: (j) => fam(j) === 'thermal',
    items: [
      ...items('th', 'All thermal services', [
        'Conditions inside the service limits (Part B section 7)',
        'Camera checked against the contact thermometer (within 2 °C)',
        'Reflected temperature measured (foil method)',
        'Emissivity chosen; R-JPEG on; gain mode set',
        'Conditions log started (every 30 min)',
      ]),
    ],
  },
  {
    id: 'svc-t1',
    section: '5',
    title: 'Service additions · T1/T2/T3 PV',
    when: 'flight',
    applies: (j) => ['T1', 'T2', 'T3'].includes(code(j)),
    items: items('t1', 'PV', ['T1: irradiance at least 600 W/m² and steady; plant operating normally; at most 59 m above the modules; at most 3 m/s; 80/70% overlap']),
  },
  {
    id: 'svc-t4',
    section: '5',
    title: 'Service additions · T4 building envelope',
    when: 'flight',
    applies: (j) => code(j) === 'T4',
    items: items('t4', 'T4', ['T4: inside–outside difference at least 10 °C; no sun on surveyed surfaces for 3 h; stand-off at least 10 m; visual camera off past windows']),
  },
  {
    id: 'svc-t5',
    section: '5',
    title: 'Service additions · T5 flat roofs',
    when: 'flight',
    applies: (j) => code(j) === 'T5',
    items: items('t5', 'T5', ['T5: sunny day before; no rain for 48 h; roof dry; RGB grid flown before sunset']),
  },
  {
    id: 'svc-t6',
    section: '5',
    title: 'Service additions · T6 electrical',
    when: 'flight',
    applies: (j) => code(j) === 'T6',
    items: items('t6', 'T6', ['T6: load (at least 40%) recorded; stand-offs 10 m / 20 m; no overflight of energised equipment']),
  },
  {
    id: 'svc-t7',
    section: '5',
    title: 'Service additions · T7 industrial',
    when: 'flight',
    applies: (j) => code(j) === 'T7',
    items: items('t7', 'T7', ['T7: outside ATEX zones; 50 m from flare tips; low gain for targets above 150 °C']),
  },
  {
    id: 'svc-infra',
    section: '5',
    title: 'Service additions · infrastructure (I1–I7)',
    when: 'flight',
    applies: (j) => fam(j) === 'infrastructure',
    items: [
      ...items('in', 'All infrastructure', ['Stand-off chosen from the GSD table (Part B section 8)']),
      ...(
        [
          ['I6', "I6: framing limited to the claimant's property; neighbours treated as uninvolved"],
          ['I4', 'I4: pavement cordon or private ground only; in Spain, art. 40 consent on file'],
          ['I1', 'I1: nobody on the structure; 10 m from antenna faces'],
          ['I2', 'I2: written lock-out confirmed; wind at most 8 m/s at hub height; no icing'],
          ['I3', "I3: line owner's permission; power-line mode; 10 m stand-off; leap-frog positions planned"],
        ] as const
      ).map(([c, text], i) => ({ id: `ix${i + 1}`, text, group: c })),
    ],
  },
  {
    id: 'svc-mapping',
    section: '5',
    title: 'Service additions · mapping and 3D (M1–M5)',
    when: 'flight',
    applies: (j) => fam(j) === 'mapping',
    items: [
      ...items('mp', 'All mapping', [
        'RTK FIX; coordinate system set; checkpoints placed or provided',
        'Terrain follow on slopes; GSD and overlap set',
        'Rolling-shutter correction planned; light window respected',
      ]),
      { id: 'mx1', text: 'M2: same saved mission and time window as the last visit', group: 'M2' },
      { id: 'mx2', text: 'M3: machinery status and base-surface method recorded', group: 'M3' },
    ],
  },
  {
    id: 'svc-safety',
    section: '5',
    title: 'Service additions · safety and security (S1, S2, S4)',
    when: 'flight',
    applies: (j) => ['S1', 'S2', 'S4'].includes(code(j)),
    items: [
      { id: 'sx1', text: 'S1: security control-room contact; AS2 scripts approved; DPIA on file; patrol routes within 200 m line of sight', group: 'S1' },
      { id: 'sx2', text: "S2: organiser's plan; at least 50 m and 1:1 from the crowd edge; fenced TOLA; observer in place; AS2 sound check", group: 'S2' },
      { id: 'sx3', text: "S4: incident commander's clearance and airspace block; command-post contact; NOTAMs; smoke columns located", group: 'S4' },
    ],
  },
  {
    id: 'night',
    section: '6',
    title: 'Night additions',
    when: 'flight',
    applies: (j) => j.night || ['T4', 'T5', 'S1', 'S6'].includes(code(j)),
    items: items('nt', 'Night', [
      'Night currency valid',
      'Daylight recce within the last 7 days, or today before dark',
      'Green flashing light on; beacon on',
      'TOLA lit; head torches with red mode; hi-vis with reflective strips',
      'Dew-point spread at least 3 °C; no frost on the aircraft',
      'Line of sight planned within 200 m',
    ]),
  },
  {
    id: 'sts02',
    section: '6',
    title: 'STS-02 additions',
    when: 'flight',
    applies: (j) => j.sts02,
    items: items('st', 'STS-02', [
      'ANAC confirmation (and AESA receipt in Spain) on the controller',
      'STS-02 currency valid',
      'C6 configuration; geo-cage loaded; FTS armed and self-test passed',
      'Controlled ground area secured; signs and marshals at every access point',
      'Observers in position, each within 1 km of the flight path; radio check done',
      'Visibility above 5 km confirmed against a landmark at a known distance',
      "Daylight; uncontrolled airspace outside aerodrome zones (or ENAIRE's yes in Spain)",
      'Ground risk buffer calculated and on the corridor map',
    ]),
  },
  {
    id: 'boat',
    section: '6',
    title: 'Boat Launch additions (S5)',
    when: 'flight',
    applies: (j) => code(j) === 'S5',
    items: items('bl', 'Boat Launch', [
      'Written confirmation from ANAC and AESA on file',
      'Vessel below 10 kn; wind below 5 m/s; stern take-off',
      '3 × 3 m deck marker clear; no underslung payloads',
      'Skipper briefed; crew wearing lifejackets',
      'Landing threshold set at 35% battery',
    ]),
  },
  {
    id: 'postflight',
    section: '7',
    title: 'After each flight',
    when: 'flight',
    applies: () => true,
    items: items('pa', 'After each flight', [
      'Motors stopped; propellers still before approaching',
      'Aircraft off; battery out; battery temperature and lowest cell voltage logged',
      'Airframe, propellers and motors inspected',
      'Flight logged: times, battery, purpose, anomalies, checklist deviations',
      'Card space and data checked',
    ]),
  },
  {
    id: 'endofday',
    section: '7',
    title: 'End of day',
    when: 'end',
    applies: () => true,
    items: items('ed', 'End of day', [
      'Data copied to laptop and SSD, and verified',
      'Flight records exported to the job folder',
      'Aircraft cleaned and dried; sensors and lenses cleaned',
      'Batteries on the charging plan or at storage charge; any suspect battery quarantined',
      'Defects recorded; red tags fitted where needed',
      'Site left clean; cones and signs removed; client told the work is complete',
      'Any occurrence reported (OM-OR)',
      'Duty and flight time recorded against the fatigue limits',
    ]),
  },
];

/** Templates that apply to a job, in manual order. Service items that name another code are filtered out. */
export function checklistsFor(job: Job): ChecklistDef[] {
  const c = code(job);
  return CHECKLISTS.filter((d) => d.applies(job)).map((d) => ({
    ...d,
    items: d.items.filter((it) => !it.group || !/^[TIMS]\d$/.test(it.group) || it.group === c),
  }));
}

export function checklist(id: string): ChecklistDef | undefined {
  return CHECKLISTS.find((d) => d.id === id);
}
