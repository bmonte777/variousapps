# Part B: Procedures

The RPIC may delay or cancel any flight. The RPIC is responsible for safe conduct from pre-flight to post-flight.

## 2.1 Multi-crew coordination

Before each flight the RPIC briefs the crew on roles, standard words, the abort call, and ERP actions. Standard phrases: "HOLD" (stop and hover), "ABORT" (leave the surface and land at the planned zone), "PUMP OFF" (stop pressure), "CLEAR" (site is clear). The radio channel is checked before take-off.

## 2.2 Flight planning

### 2.2.1 Up-to-date material

Maps, weather and aeronautical information are checked on the day of flight. Geofence data is updated before each deployment.

### 2.2.2 Geographical zones

The RPIC checks UAS geographical zones and NOTAMs for each flight using ANAC's published zones. Where a zone or controlled airspace applies, the required permission is obtained first and kept in the job pack. Coordination with the air navigation service provider, NAV Portugal, is arranged where the flight is in controlled airspace.

### 2.2.3 Site assessment

Every job has a Site Assessment Form (Annex C) completed before the day of flight. It defines take-off and landing zones, FG, CV, GRB and CGA, and records obstacles and population.

## 2.3 External services and systems

| Service | Purpose | Check |
|---|---|---|
| Network RTK | Positioning | Connection and fix status before flight; if lost, follow contingency |
| GNSS | Navigation | Disturbance check before flight |
| Cellular | RTK and data | Not safety critical; flight continues without it |
| Weather service | Planning | Sources in 2.4 |

## 2.4 Weather

Sources: IPMA forecasts, METAR/TAF for the nearest aerodrome, an anemometer on site. Readings are recorded before flight.

| Limit | ABZ C10, washing | DJI Matrice 5T and Matrice 400 |
|---|---|---|
| Mean wind at working height | 8 m/s | 10 m/s |
| Gust | 10 m/s | 12 m/s |
| Precipitation | No flight in rain with chemicals. Light drizzle allowed for pure-water rinse only | No flight in rain above light drizzle |
| Visibility | At least 2,000 m and full VLOS of the aircraft | At least 2,000 m and full VLOS |
| Temperature | Per manufacturer manual, surface limits for chemistry apply | −10 to 45 °C planning limit |
| Lightning | None within 15 km | None within 15 km |
| Night | Not authorised unless the authorisation states otherwise | Thermal work at twilight only where authorised |

## 2.5 Unexpected adverse weather

If limits are reached, stop the task, climb away from the structure if safe, and land. Flights not yet started do not begin.

## 2.6 TMPR: avoiding other aircraft

All flights are VLOS. The RPIC and VO scan continuously. M5T ADS-B data supports but does not replace looking out. On sighting or hearing manned aircraft: descend, move close to the structure and hold, or land. The RPIC gives way in all cases. No flights above 120 m above the surface, except where a building's top plus 15 m is authorised.

## 2.7 Occurrence reporting

### 2.7.1 What must be reported

Any accident, serious incident, and any occurrence listed in Regulation (EU) 2015/1018, including: injury, damage to third-party property, loss of control or flyaway, airspace infringement, near miss with manned aircraft, hose or chemical release outside the CGA.

### 2.7.2 Who reports

The RPIC, or the most senior surviving crew member if the RPIC cannot. The SM verifies.

### 2.7.3 How and when

| Occurrence | To | Deadline | Channel |
|---|---|---|---|
| Accident or serious incident | GPIAAF and ANAC | Immediately, within 6 hours | GPIAAF +351 212 739 230, gpiaaf.gov.pt; ANAC +351 212 842 226 |
| Other occurrences | ANAC | Within 72 hours | ECCAIRS: e2.aviationreporting.eu/reporting |
| Follow-up analysis | ANAC | Within 30 days preliminary, 3 months final, under Regulation (EU) 376/2014 | ECCAIRS |

Emergency services are always called first via 112.

### 2.7.4 After reporting

Keep all logs and aircraft unchanged until released. The SM investigates, records findings and shares lessons.

## 2.8 Procedures for DJI Matrice 5T

### 2.8.1 Pre-flight and post-flight

Use the checklists in Annex C. Check batteries, propellers, arms, gimbal, lens, RTK status, FTS settings and return-to-home height.

### 2.8.2 Normal procedures

1. Set out the CGA and brief the Site Marshal.
2. Power on; confirm RTK fix, satellites, compass and link.
3. Confirm return-to-home height is above the highest obstacle on the return path.
4. Take off vertically to 5 m, hover-check for 30 seconds.
5. Fly the planned route. Keep standoff of at least 5 m from structures unless the task requires less and obstacle sensing is enabled.
6. Land at the planned zone with the area clear.

### 2.8.3 Contingency

| Event | Action |
|---|---|
| Unexpected aircraft behaviour | HOLD; switch to manual; return and land |
| Loss of RTK | Continue only in manual with visual references; land if accuracy is needed |
| GNSS degradation near a structure | Move away from the structure, confirm position, land if not restored |
| Link degradation | Reduce range, climb if clear; aircraft follows failsafe at loss |
| Approach to CV boundary | Stop, return inside FG |
| Person enters CGA | HOLD away from person; Site Marshal intervenes |
| Manned aircraft sighted | Descend or land; give way |

### 2.8.4 Emergency

| Event | Action |
|---|---|
| Loss of control | Warn crew, activate FTS if the aircraft approaches the GRB boundary |
| Flyaway | Warn, record last position and heading, inform ATC/ANAC, activate ERP |
| Fire on the ground or battery fire | Keep clear; use the correct extinguisher; call 112; ERP |
| Crash | ERP |

## 2.9 Procedures for DJI Matrice 400 with Zenmuse L3

As in section 2.8, with these additions: IMU warm-up and LiDAR calibration flight pattern per manufacturer; AP100 parachute, where fitted, armed; payload firmly locked.

## 2.10 Procedures for ABZ C10 hose-fed washing

### 2.10.1 Set-up

1. Establish the CGA covering the whole OV, GRB and hose route.
2. Position the pump and water supply. The Ground and Hose Operator is at the pump stop.
3. Lay the hose in a clear line, no kinks, away from traffic and sharp edges. Hose supported at any edge.
4. Hose-pressure test at low pressure on the ground.
5. Confirm RTK fix and radar distance control.
6. Confirm the planned wall distance and pump pressure against the job's method statement.

### 2.10.2 Normal flight

1. Take off with the hose unpressurised; RPIC confirms hover.
2. Climb and approach the wall to the planned standoff.
3. RPIC orders "PUMP ON". Spray from the top down.
4. Ground operator keeps the hose free and prevents snagging.
5. RPIC orders "PUMP OFF" before moving to a new position or returning.
6. Land, with the hose controlled, in the planned zone.

### 2.10.3 Hose-fed limits

- Maximum hose length 60 m, height limit set by hose reach and pump performance, and never above the limit stated by the aircraft manufacturer.
- Hose must not cross a public road or path unless that area is inside the CGA.
- Nothing is sprayed while the aircraft is moving between positions.

### 2.10.4 Contingency

| Event | Action |
|---|---|
| Hose snag | PUMP OFF, HOLD. Ground operator frees it. If not free, descend along the safest line |
| Hose burst or leak | PUMP OFF. Land if thrust is affected |
| Pressure loss | PUMP OFF. Investigate on the ground |
| Sudden thrust demand from gust | Move away from the wall and HOLD; resume only if within limits |
| Chemical spray drift towards the public | PUMP OFF. Move crew; apply spill response |
| Battery warning | PUMP OFF; descend and land immediately at the planned zone |

### 2.10.5 Emergency

| Event | Action |
|---|---|
| Hose entanglement causing loss of control | PUMP OFF; RPIC decides on controlled descent or FTS |
| Crash | Pump stop; ERP; spill response if chemicals were in the line |
| FTS | [FILL: confirm ABZ C10 flight termination method from the manufacturer] |

## 2.11 Liquid spraying, dispensing and chemical handling

- Only chemicals in the approved list held by the Operations Manager are used. Each has an SDS in the field kit.
- Mixing takes place at a bunded mixing point with PPE, per the SDS.
- Hypochlorite and acids are never carried in the same tank or mixed. A full water flush takes place between products.
- Chemicals never pass through the high-pressure pump unless the manufacturer confirms compatibility in writing.
- Spray drift control: no chemical application in wind above 6 m/s at the surface, or when wind blows toward people, open windows or sensitive plants.
- Drains are blocked with mats; run-off captured where needed. Waste goes to a licensed contractor.
- Spill response follows the card in the field kit: stop source, warn, PPE, contain, absorb, bag, label, report.
- Dropping or dispensing materials is limited to the spraying described in this manual. Nothing else is released from the aircraft.

## 2.12 Urban operations and flight near buildings, people and roads

- The whole OV, GRB and hose route are inside a CGA, physically marked and staffed by Site Marshals.
- Building occupants are told in advance. Windows and vents in the spray area are closed.
- Pavements and roads in the CGA are closed with the required municipal permission.
- Standoff from the wall follows the job's method statement, normally 2 to 4 m for washing and at least 5 m for inspection.
- Flights over a person who is not an involved person are prohibited.
- Vertical work is done in sections, so a hover-loss descent stays inside the CGA.

## 2.13 Thermal and LiDAR payloads, data handling and client data security

- Thermal flights follow the method statement, including irradiance limits for solar and time-of-day limits for buildings. Emissivity and reflected temperature are recorded.
- LiDAR flights include calibration patterns. The eye-safety class of the sensor is confirmed in the manufacturer's manual.
- **GDPR procedures.** Faces and private windows are not imaged where avoidable. Cameras face the task. Images showing identifiable persons are masked before delivery. A legitimate interest assessment is kept for each recurring service. People may request information via [FILL: data protection contact email].
- **Client data.** Data is stored on encrypted drives and in access-controlled cloud storage. Access is limited to named staff. Data is deleted per contract, by default 12 months after delivery. DJI cloud sync is switched off unless the client agrees.
- **Security of equipment.** UAS and data cards are locked away when not in use.
