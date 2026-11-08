# Read this first (remove before submitting)

This page is for you, not for ANAC. Delete it from the Word file before you submit.

**What this manual is.** A complete Operations Manual following the structure ANAC currently recommends for SORA 2.5 applications (Part A to Part M, with annexes), written for Vectrotor's three service lines and selected aircraft.

**Five things to resolve before you submit:**

1. **Air risk is the deciding point.** Every SAIL II result in Annex A depends on ANAC accepting that flights hugging a structure carry a residual ARC-b rather than ARC-c. If ANAC keeps ARC-c, urban operations become SAIL IV, which needs design verification that these aircraft do not have. Ask ANAC about this at the start, before spending on anything else.
2. **Controlled ground area is what makes urban work possible.** Without closing the whole operational volume and buffer to the public, Lisbon-density urban flights are far outside this assessment. Check that you can actually close streets and pavements for each job.
3. **The OSO robustness table** in Annex B was checked against the UK CAA's reproduction of JARUS SORA 2.5 (CAP 3017). The official EASA text (Annex to ED Decision 2025/018/R) could not be opened from where this was prepared. Compare the two before you sign the compliance matrix.
4. **ABZ C10 documentation.** ABZ's published datasheet does not mention a flight termination system, an IP rating, or chemical compatibility. Get those in writing, because Part T relies on them.
5. **Hose-fed flight and dispensing are unusual for most authorities.** Expect questions on hose failure, chemical release, and the tether's effect on containment. Part B and Annex A address these, but ANAC may ask for more evidence, such as test-flight records.

Every remaining [FILL: item] is highlighted yellow. Search the document for "[FILL" to find them all.

# Document control

| | |
| | |
| | |
| | |
| | |
| | |
| | |
| | |
|---|---|
| **Document** | Operations Manual, Specific Category |
| **Operator** | Vectrotor, [FILL: full registered company name and form] |
| **UAS operator registration number** | [FILL: ANAC operator registration number] |
| **Tax number (NIF)** | [FILL: NIF] |
| **Registered address** | [FILL: registered address] |
| **Phone and email** | [FILL: phone] / [FILL: operations email] |
| **Accountable Manager** | [FILL: full name] |
| **Version and date** | 1.0, [FILL: date of issue] |
| **Applicable regulation** | Commission Implementing Regulation (EU) 2019/947, AMC and GM as amended by ED Decision 2025/018/R (SORA 2.5) |

## Revision record

| Version | Date | Pages or parts changed | Reason | Approved by |
|---|---|---|---|---|
| 1.0 | [FILL: date of issue] | All | First issue | [FILL: Accountable Manager name] |

Changes to this manual are marked in red in the copy sent to ANAC, as ANAC requires for change requests.

## Distribution

| Copy | Holder | Format |
|---|---|---|
| Master | Accountable Manager | Controlled PDF and source Word file |
| 1 | Each remote pilot | Controlled PDF on tablet |
| 2 | Field kit | Printed checklists and emergency response plan |
| 3 | ANAC | PDF with application |

## Other applicable documents

| Document | Reference |
|---|---|
| SORA 2.5 assessment | Annex A of this manual |
| OSO compliance matrix | Annex B of this manual |
| GDPR procedures | Part B, section 2.13 |
| Insurance certificate, Portaria n.º 2/2021 | [FILL: insurer, policy number, expiry] |
| UAS manufacturer manuals | DJI Matrice 5T, DJI Matrice 400, ABZ C10 |
| Safety data sheets for all chemicals | Held in the field kit |

## Purpose and scope

This manual sets out how Vectrotor plans, conducts and controls UAS operations in the Specific category in Portugal. All personnel must follow it. If this manual and a site procedure conflict, the stricter one applies.

## Definitions and abbreviations

| Term | Meaning |
|---|---|
| AM | Accountable Manager |
| ARC | Air Risk Class |
| CGA | Controlled Ground Area: an area where only involved persons can be present |
| CV | Contingency Volume |
| ERP | Emergency Response Plan |
| FG | Flight Geography |
| FTS | Flight Termination System |
| GRB | Ground Risk Buffer |
| GRC | Ground Risk Class |
| HMI | Human-Machine Interface |
| MCD | Maximum Characteristic Dimension |
| OM | Operations Manual |
| OSO | Operational Safety Objective |
| OV | Operational Volume: FG plus CV |
| RP | Remote Pilot |
| RPIC | Remote Pilot in Command |
| SAIL | Specific Assurance and Integrity Level |
| SDS | Safety Data Sheet |
| SM | Safety Manager |
| TMPR | Tactical Mitigation Performance Requirement |
| VO | Visual Observer |

# Part A: General

## 1.1 Opening statement

Vectrotor conducts UAS operations safely, lawfully and with respect for people, property and the environment. Safety comes before commercial pressure. Any crew member may stop an operation for safety reasons without penalty. Vectrotor operates a Just Culture: honest reports of errors are not punished, while deliberate or reckless violations are.

Signed: [FILL: Accountable Manager name and signature]

## 1.2 Security and privacy statement

Vectrotor processes personal data only where needed for the service and according to the General Data Protection Regulation. Details are in section 2.13. Contact for data matters: [FILL: data protection contact email].

## 1.3 Environmental statement

Vectrotor minimises noise, disturbance to wildlife, and chemical release. Washing chemicals are selected, dosed and captured according to section 2.11. Sites are left as they were found.

## 1.4 The UAS operator organisation

Vectrotor provides aerial washing, inspection and survey services for buildings and assets in Portugal, from its base at [FILL: operating base address]. Operations take place in visual line of sight, in the Specific category, under the operational authorisation issued by ANAC.

### 1.4.1 Organisation chart

| Post | Holder | Deputy |
|---|---|---|
| Accountable Manager | [FILL: name] | [FILL: name or none] |
| Safety Manager | [FILL: name] | [FILL: name or none] |
| Operations Manager | [FILL: name] | [FILL: name or none] |
| Maintenance Lead | [FILL: name] | [FILL: name or none] |
| Training Lead | [FILL: name] | [FILL: name or none] |

In a small organisation one person may hold several posts, except that the Safety Manager must not be the only person checking their own flights. An independent reviewer, [FILL: name of independent reviewer], audits operations twice a year.

### 1.4.2 Roles and responsibilities

| Role | Responsibilities |
|---|---|
| Accountable Manager | Holds final responsibility and funds safe operation. Approves the OM, the Safety Policy and any change. Represents Vectrotor to ANAC |
| Safety Manager | Runs safety management: occurrence reporting, risk register, audits, safety meetings. Reports directly to the AM |
| Operations Manager | Plans and assigns operations. Holds the document set. Confirms that crew, UAS and site assessments are valid before each job |
| Maintenance Lead | Maintains UAS and ground equipment, holds technical logs, authorises return to service |
| Training Lead | Delivers and records training and recurrency |
| RPIC | Has final authority over the flight. Conducts site assessment, briefing and flight according to this manual. Can refuse or terminate any flight |
| VO | Maintains visual watch on the aircraft and airspace; warns the RPIC |
| Ground and Hose Operator | Manages hose, pump and chemical systems, and the ground site. Holds the pump stop control |
| Site Marshal | Controls the CGA boundary; stops the public from entering |

## 1.5 Safety management

**Safety Policy.** The AM signs and publishes the Safety Policy. Objectives are reviewed yearly.

**Hazard identification.** Hazards are recorded in the Risk Register by anyone at any time, reviewed monthly by the SM.

**Risk assessment.** Each hazard is rated by likelihood and severity using the Risk Assessment Form (Annex C). Mitigations are assigned an owner and a date.

**Safety assurance.** Twice-yearly audits, monthly flight-log review, and tracking of occurrences and near misses. Safety meeting every quarter with minutes.

**Safety promotion.** Lessons learned are shared in briefings and in the safety bulletin.

## 1.6 Change management

Changes to organisation, UAS, payload, procedure or operating area are assessed for safety impact by the SM before they take effect. Changes that affect the operational authorisation are submitted to ANAC for approval first. The SORA document is kept under version control.

## 1.7 Retention periods

| Record | Retention |
|---|---|
| Flight logs, technical logs, maintenance records | At least 3 years after last entry |
| Training and qualification records | At least 3 years after the person leaves |
| Occurrence reports | At least 5 years |
| Site assessments and job packs | At least 3 years |
| Client data | As in the contract, by default 12 months after delivery |

Records are stored securely, backed up, and available to ANAC on request.

## 1.8 Document control

The Operations Manager keeps a master list of controlled documents, issues new versions, and withdraws old ones. Each crew member confirms receipt of a new version before the next flight.

## 1.9 Personnel requirements

### 1.9.1 Remote pilots

- Certificate of remote pilot competency appropriate to the authorisation, [FILL: confirm level ANAC requires, for example A2 plus STS theory and practice]
- Type training on each UAS flown, and hose-fed flight training for the ABZ C10
- ERP training within the last 12 months
- Recency: at least 2 hours and 5 flights on type in the last 90 days

### 1.9.2 Maintenance personnel

Trained by the manufacturer or its dealer on the relevant UAS, authorised by name on the list in Annex C.

### 1.9.3 Ground staff

Trained in site control, ERP, and, where handling chemicals, chemical safety and spill response.

### 1.9.4 Training and supervision personnel

At least one year of relevant experience and competence on the operation they supervise.

## 1.10 Fit for operation

Each crew member confirms fitness before each operation using the pre-flight checklist.

### 1.10.1 Preventive health

No alcohol within 8 hours, and a limit of 0.2 g/L or lower where a stricter national rule applies. No drugs or medication affecting alertness. No flying within 24 hours after blood donation or general anaesthesia. Fatigue, illness or stress must be declared.

### 1.10.2 Duty hours and rest

| Limit | Value |
|---|---|
| Maximum duty period | 10 hours |
| Maximum flight time per duty, close-proximity work | 5 hours |
| Minimum rest between duties | 11 hours |
| Days off | At least 1 in 7 |
| After night work (employment rotation) | Crew declares any night shift in the previous 24 hours; no flying within 11 hours of its end |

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

# Part C: Flight areas and concept of operations

The Operational Volume is the Flight Geography plus the Contingency Volume. The Ground Risk Buffer surrounds it. Whole-OV-plus-GRB is the CGA for operations that claim a CGA.

## 3.1 General operational limits

| Limit | Value |
|---|---|
| Visual line of sight | All flights. Maximum distance as limited by unaided visual contact, and normally 500 m |
| Maximum height | 120 m above the closest point of the surface, or per authorisation |
| Time of day | Daylight, or night only if authorised |
| Weather | Part B, section 2.4 |
| Maximum take-off mass | M5T 2.64 kg; M400 15.8 kg; ABZ C10 24.9 kg |

## 3.2 Calculating CV and GRB

Contingency Volume lateral margin is the distance the aircraft covers in the reaction time plus manoeuvre distance: **CV = V × t_reaction + V²/(2 × a) + GNSS error**, using t_reaction 2 s and a at 3 m/s².

Ground Risk Buffer follows the 1:1 principle. **GRB = height above ground of the highest flight point, plus CV.**

Adjacent area, per ANAC: **distance flown in 3 minutes at maximum speed**, between 5 km and 35 km.

| UAS | V used | CV lateral | GRB at 30 m | GRB at 60 m | GRB at 120 m | Adjacent area |
|---|---|---|---|---|---|---|
| ABZ C10 (3 m/s max level speed) | 3 m/s | 9.5 m | 39.5 m | 69.5 m | Not flown | 5 km minimum (540 m calculated) |
| DJI Matrice 5T at planned 8 m/s | 8 m/s | 28.7 m | 58.7 m | 88.7 m | 148.7 m | 5 km minimum (4.1 km at full 23 m/s) |
| DJI Matrice 400 at planned 10 m/s | 10 m/s | 38.7 m | 68.7 m | 98.7 m | 158.7 m | 5 km minimum (4.5 km at full 25 m/s) |

GNSS error allowance used: 2 m with RTK fix. The values are checked per job, as speed and height vary.

**Containment.** The containment robustness needed depends on population in the adjacent area and on the UAS. It is established for each flight area using Step 8 of the SORA 2.5 AMC. Vectrotor's urban scenarios are planned on the assumption that Medium containment is required, using the UAS's own flight termination function and geofence.

## 3.3 Concept of operations per service line

### 3.3.1 Washing, urban (scenario W1)

**Purpose.** Clean facades and glass of buildings up to 60 m. **UAS.** ABZ C10, hose-fed from a ground pump. **Crew.** RPIC, VO, Ground and Hose Operator, and one Site Marshal per public access point. **Area.** Urban, with whole OV, GRB and hose route inside a staffed CGA.

**Flow.** Prepare CGA, set up pump, test patch, take off with hose unpressurised, position at planned standoff, spray top down, pump off, descend, reposition, finish, flush system, reopen CGA.

### 3.3.2 Washing, industrial and rural (scenario W2)

**Purpose.** Warehouses, roofs, solar plants, greenhouses and external tank surfaces. **UAS and crew.** As W1. **Area.** Private fenced sites treated as a CGA by access control. **Specific points.** Solar panels: pure water, per panel maker's limits; electrical isolation agreed with the plant operator.

### 3.3.3 Inspection, urban (scenario I1)

**Purpose.** Roof and facade inspection, insurance surveys. **UAS.** DJI Matrice 5T. **Crew.** RPIC and VO, Site Marshal if needed. **Area.** Urban, CGA covering OV and GRB.

### 3.3.4 Inspection, rural and assets (scenario I2)

**Purpose.** Solar thermography, wind turbines, telecom, industrial assets. **UAS.** DJI Matrice 5T. **Crew.** RPIC and VO. **Area.** Fenced sites as CGA, or sparsely populated areas without CGA at population below 50/km². **Specific points.** Turbines stopped and locked by the operator; RF exposure limits set by tower owner.

### 3.3.5 Inspection of bridges (scenario I3)

**Purpose.** Pier, deck-edge and bearing inspection. **UAS.** DJI Matrice 5T, AL2 SpotLight. **Area.** The road or path below is closed for the duration and held as CGA. Vectrotor does not overfly open traffic. **Specific points.** GNSS shadow beneath decks; pilot works in manual with VO at the side.

### 3.3.6 Survey, rural (scenario S1)

**Purpose.** Orthomosaic, 3D models, volumes and progress monitoring. **UAS.** DJI Matrice 5T. **Crew.** RPIC and VO. **Area.** Sparsely populated land or fenced construction sites.

### 3.3.7 LiDAR survey (scenario S2)

**Purpose.** Mapping-grade LiDAR for terrain and corridors. **UAS.** DJI Matrice 400 with Zenmuse L3, AP100 parachute when flying under the M2 claim. **Crew.** RPIC and VO. **Area.** As S1.

## 3.4 Flight area template

Copy this section for each location or area type agreed with ANAC.

### Flight area: [FILL: name of flight area]

| | |
| | |
| | |
| | |
| | |
| | |
| | |
| | |
|---|---|
| **Description and KML file** | [FILL: location, boundaries, KML filename] |
| **Airspace class and zones** | [FILL: class, CTR or UAS zone details] |
| **Population density** | [FILL: density and source, for example ANAC or census data] |
| **Scenario applied** | [FILL: W1, W2, I1, I2, I3, S1 or S2] |
| **CV and GRB** | [FILL: calculated values] |
| **CGA arrangements** | [FILL: barriers, marshals, municipal permission reference] |
| **ANSP coordination** | [FILL: NAV Portugal arrangement if in controlled airspace] |
| **Local ERP information** | [FILL: nearest hospital, fire station, police, ATC contact] |

# Part D: Training

All staff are trained under this part. The Training Lead keeps records (Annex C).

## 4.1 Initial training

| Module | RP | VO | Ground and Hose | Marshal | Maintenance |
|---|---|---|---|---|---|
| Regulation and this OM | Yes | Yes | Yes | Summary | Yes |
| Airspace and airmanship | Yes | Yes | – | – | – |
| Human performance, CRM and multi-crew | Yes | Yes | Yes | – | – |
| Meteorology | Yes | Yes | – | – | – |
| Navigation and flight planning | Yes | – | – | – | – |
| UAS type, normal and abnormal | Yes | Summary | Summary | – | Yes |
| ERP and first aid | Yes | Yes | Yes | Yes | Yes |
| Site control | Yes | Yes | Yes | Yes | – |
| Hose-fed flight (ABZ C10) | Yes | Summary | Yes | – | Yes |
| Chemical handling, spill response | Awareness | Awareness | Yes | Awareness | Awareness |
| Thermography method | Thermal RPs | – | – | – | – |
| LiDAR operation | LiDAR RPs | – | – | – | – |
| Data protection | Yes | Yes | Yes | Yes | Yes |

## 4.2 Practical competence before line operations

| UAS | Minimum |
|---|---|
| DJI Matrice 5T | 25 hours total, 10 hours close to structures with a spotter |
| DJI Matrice 400 with L3 | 15 hours; LiDAR calibration patterns |
| ABZ C10 | 15 hours hose-fed in open area; 5 supervised job simulations; abnormal scenarios incl. snag, pressure loss, battery warning |

## 4.3 Recurrency

| Item | Interval |
|---|---|
| Proficiency flight check on each type | Every 6 months |
| ERP drill | Every 3 months per crew |
| Chemical safety refresher | Every 12 months |
| OM changes | Before next flight |
| Recent experience | 2 hours and 5 flights on type in 90 days, else supervised flight |

Examination: written test on this OM (80% pass) and a practical check by the Training Lead.

# Part E: Emergency Response Plan

## 5.1 Principles

People come first, then property, then the aircraft. Call 112 for injury, fire or danger to the public. The ERP is suited to the operation, is limited to measures that reduce escalation, and has been checked by table-top exercise.

## 5.2 Creation and validation

This ERP was created from the SORA ground and air scenarios and is checked by a table-top exercise when first issued and at each yearly review. Local information is added per job on the Site Assessment Form.

## 5.3 Immediate actions

| Scenario | Actions |
|---|---|
| Aircraft strikes a person | Stop operations. First aid. Call 112. Protect the scene. Tell AM. Report GPIAAF and ANAC within 6 hours |
| Aircraft falls on property or road | Stop. Secure area. Check for people. Call 112 if needed. Notify owner. Report |
| Flyaway leaving the CGA | Warn persons; try to recover; activate FTS if safe; call NAV Portugal and ANAC immediately. Record last known position |
| Airspace conflict | Land at once; call ATC if in controlled airspace; report within 72 hours |
| Battery fire | Keep away, leave ventilated, use water or Class D as manual states; call 112; do not move until cold |
| Hose failure at height | PUMP OFF. Land. Clear area |
| Chemical exposure, skin or eyes | Flush with water at least 15 minutes. SDS to medics. Call 112 |
| Chemical spill, runoff to drain or watercourse | Stop source. Block drains. Contain, absorb. Call 112 / SEPNA if a watercourse is affected. Report |
| Toxic gas (mixed chemicals) | Move upwind. Warn others. 112 |

## 5.4 Preparation and briefing

Before each operation the RPIC completes the ERP checklist (Annex C), including nearest hospital and contacts, and briefs the crew.

## 5.5 Key contacts

| Contact | Number |
|---|---|
| Emergency services | 112 |
| GPIAAF (accidents, serious incidents) | +351 212 739 230 |
| ANAC | +351 212 842 226 |
| NAV Portugal, local ATC | [FILL: ATC unit number for the flight area] |
| Accountable Manager | [FILL: mobile] |
| Safety Manager | [FILL: mobile] |
| Insurer incident line | [FILL: insurer phone] |

## 5.6 After an emergency

Preserve data, write down statements before leaving the site, notify authorities within the time limits in Part B, and hold a safety review. Operations do not resume until the AM agrees.

# Part T: Technical

## 6.1 DJI Matrice 5T

| Item | Data |
|---|---|
| Type | Quadcopter, foldable. Serial: [FILL: serial number] |
| Dimensions unfolded | 408 × 507 × 191 mm. MCD under 1 m |
| Mass | 2,239 g take-off, MTOM 2,639 g |
| Maximum speed | 23 m/s; operations planned at 8 m/s or below |
| Endurance | Manufacturer 59 min; planning 35 to 40 min |
| Wind limit | 12 m/s manufacturer; 10 m/s company |
| Class marking | C2 and C6 as supplied |
| Environmental | IP55, −20 to 50 °C |
| C3 link | O4 Enterprise; 20 km CE limit, flown well within VLOS. Dual cellular backup |
| Positioning | RTK; network or D-RTK 3 base |
| Sensing | Six-direction vision, rotating LiDAR, mmWave radar, ToF |
| Aircraft awareness | Built-in ADS-B and Remote ID receivers |
| FTS | Flight termination function per manufacturer |
| M2 parachute | DJI AP1 where fitted; [FILL: confirm whether AP1 is fitted and declared] |
| HMI | DJI RC Plus 3 Enterprise with DJI Pilot 2 |
| Payload | Integrated wide, medium, tele, thermal cameras; laser rangefinder. Optional AL2 SpotLight (175 g) |

## 6.2 DJI Matrice 400 with Zenmuse L3

| Item | Data |
|---|---|
| Serial | [FILL: serial number] |
| Mass | 9.74 kg with batteries, MTOM 15.8 kg, payload up to 6 kg |
| Dimensions unfolded | 980 × 760 × 480 mm |
| Maximum speed | 25 m/s; operations at 10 m/s or below |
| Wind limit | 12 m/s manufacturer; 10 m/s company |
| Class marking | C3 as supplied; C6 with AP100 upgrade per dealer listing |
| Environmental | IP55, −20 to 50 °C |
| Battery | TB100, 977 Wh |
| Payload | Zenmuse L3 1.6 kg, 1535 nm laser, IP54 |
| M2 parachute | AP100 where fitted |

## 6.3 ABZ C10 washing system

| Item | Data |
|---|---|
| Serial | [FILL: serial number] |
| Type | Multirotor, foldable, hose-fed spray payload |
| MCD | 2.29 m between opposite propeller tips |
| Mass | 17.3 kg with battery; MTOW 24.9 kg |
| Unfolded size | 2,060 × 1,600 × 600 mm with spray lance |
| Maximum level speed | 3 m/s |
| Maximum flight time | 18 min published; about 12.5 min loaded |
| Wind | 10 m/s manufacturer; 8 m/s company |
| Environmental | Limited water and dust resistance, no IP rating published |
| Battery | ABZ Li-Po Smart 16,000 mAh, 44.4 V, 4.2 kg |
| Positioning | Network RTK, optional Emlid RS base; dual-RTK heading; hover ±10 cm with RTK |
| Distance control | Radar-based distance control and obstacle avoidance per manufacturer |
| Payload | Spray lance with hose fed from ground pump, 30 or 60 m hose; nozzles per method statement |
| Ground pump | [FILL: installed pump model, working pressure, flow] |
| FTS | [FILL: FTS function confirmed by ABZ] |
| Declarations | The maker's class marking applies only to the complete system with the listed lance and hoses. [FILL: confirm class marking and DoC held] |

## 6.4 Configurations controlled

| Configuration | UAS | Payload | Use |
|---|---|---|---|
| C1 | M5T | Standard, no accessory | Inspection and survey |
| C2 | M5T | AL2 SpotLight | Bridge undersides |
| C3 | M400 | Zenmuse L3 | LiDAR survey |
| C4 | C10 | Water, soft-wash nozzles | Washing |
| C5 | C10 | Pure water | Glass and solar |

Changing a configuration is a change under section 1.6.

## 6.5 HMI and C3

The RPIC and VO share the controller display where needed. C3 link performance is checked at each set-up. Flights stay within a range the link supports; flying near reinforced structures needs extra attention to signal.

## 6.6 Adverse environmental conditions

Environmental limits are in Part B section 2.4. The ABZ C10's limited water resistance means rain and dust limits are stricter than for the DJI aircraft.

# Part M: Maintenance

## 7.1 General

Maintenance follows manufacturer intervals and instructions. The Maintenance Lead plans it. Only authorised people carry out work, and each entry goes in the technical log. Parts come from the manufacturer or approved suppliers.

## 7.2 Software updates

Updates are installed only after the Maintenance Lead has read the release notes. A test flight follows each update and is logged.

## 7.3 Schedules

| Interval | DJI Matrice 5T and M400 | ABZ C10 and wet system |
|---|---|---|
| Every flight | Pre and post-flight checks | Pre and post-flight, plus fresh-water flush, and airframe rinse after any chemical job |
| Every 25 h | Props, motors, arms, gimbal, sensors clean | Props, motors, hose couplings, lance, nozzles, seals |
| Every 50 h | Battery report, firmware check | Pump oil and seals, hose inspection, pressure test |
| Every 100 h or yearly | Manufacturer service | Manufacturer service |
| Battery | Retire per DJI cycle limit or health warning | Retire at manufacturer limit; keep logged charge cycles |
| Generator | As maker's schedule | As maker's schedule |

Technical logbooks and work orders use the forms in Annex C.

# Annex A: SORA 2.5 assessment per service line

This assessment follows the ten-step SORA 2.5 process adopted through ED Decision 2025/018/R. Keep it under version control and sign it as a separate controlled document when submitting.

## A.1 Method

| Step | Content |
|---|---|
| 1 | ConOps description: Part C |
| 2 | Intrinsic GRC from maximum characteristic dimension, speed, population density |
| 3 | Final GRC after M1(A), M1(B), M1(C), M2 |
| 4 and 5 | Initial and residual ARC |
| 6 | TMPR |
| 7 | SAIL |
| 8 | Containment |
| 9 | OSOs: Annex B |
| 10 | Comprehensive safety portfolio: this manual and evidence |

**SORA 2.5 intrinsic GRC table used**

| Population density (people/km²) | 1 m, 25 m/s | 3 m, 35 m/s | 8 m, 75 m/s |
|---|---|---|---|
| Controlled ground area | 1 | 1 | 2 |
| Below 5 | 2 | 3 | 4 |
| Below 50 | 3 | 4 | 5 |
| Below 500 | 4 | 5 | 6 |
| Below 5,000 | 5 | 6 | 7 |
| Below 50,000 | 6 | 7 | 8 |
| Above 50,000 | 7 | 8 | Out of scope |

**SAIL table**

| Final GRC | ARC-a | ARC-b | ARC-c | ARC-d |
|---|---|---|---|---|
| 2 or lower | I | II | IV | VI |
| 3 | II | II | IV | VI |
| 4 | III | III | IV | VI |
| 5 | IV | IV | IV | VI |
| 6 | V | V | V | VI |
| 7 | VI | VI | VI | VI |

## A.2 Results

| Scenario | UAS | Population and ground | iGRC | Mitigations | Final GRC | Initial ARC | Residual ARC | TMPR | SAIL |
|---|---|---|---|---|---|---|---|---|---|
| W1 Washing, urban | ABZ C10 (MCD 2.29 m, 3 m/s) | CGA covering OV, GRB, hose | 1 | CGA | 1 | ARC-c (urban, below 150 m) | ARC-b (close to structure, see A.3) | VLOS, Low | II |
| W2 Washing, industrial and rural | ABZ C10 | Fenced site as CGA | 1 | CGA | 1 | ARC-b (rural) | ARC-b | VLOS, Low | II |
| I1 Inspection, urban | DJI M5T (under 1 m, 23 m/s) | CGA | 1 | CGA | 1 | ARC-c | ARC-b (as A.3) | VLOS, Low | II |
| I2 Inspection, rural and assets, fenced | DJI M5T | Fenced site as CGA | 1 | CGA | 1 | ARC-b | ARC-b | VLOS, Low | II |
| I2a Inspection, open rural, no CGA | DJI M5T | Below 50/km² | 3 | None | 3 | ARC-b | ARC-b | VLOS, Low | II |
| I3 Bridges, road closed | DJI M5T | CGA by road closure | 1 | CGA | 1 | ARC-b or c by location | ARC-b | VLOS, Low | II |
| S1 Survey | DJI M5T | Below 50/km² or fenced | 3 or 1 | None or CGA | 3 or 1 | ARC-b | ARC-b | VLOS, Low | II |
| S2 LiDAR survey | DJI M400 (under 3 m, 25 m/s) | Below 50/km² | 4 | M2 Medium with AP100 (−1) | 3 | ARC-b | ARC-b | VLOS, Low | II. Without M2: GRC 4, SAIL III |

Flights near Lisbon and other aerodromes lie in controlled airspace or geographical zones. Those flight areas take the airspace's ARC, require coordination with the air navigation service provider and need separate approval in the flight area record.

## A.3 Air risk argument for residual ARC-b close to structures

Urban airspace below 150 m in uncontrolled airspace starts as ARC-c. Vectrotor claims a reduction to ARC-b for scenarios W1 and I1 on these grounds, which the operator will set out for ANAC's acceptance:

- Aircraft stay within 15 m of a structure, below the local roofline wherever the task allows, where crewed aircraft do not operate except for rescue helicopters.
- Flight times are short, and location-specific.
- Helicopter emergency services and police contacts are identified per flight area. RPIC and VO scan and hold a procedure to descend immediately.
- M5T's ADS-B receiver gives additional awareness.

If ANAC does not accept this, W1 and I1 stay at ARC-c and SAIL IV and cannot be performed under this manual.

## A.4 Ground risk mitigation details

**Controlled ground area.** The operator physically closes the area with barriers and marshals, informs residents, and, where public space is involved, obtains municipal permission. The CGA covers OV plus GRB for the flight height in Part C, section 3.2.

**M2 parachute.** Claimed only for scenario S2 with the DJI AP100, and only with the evidence required by the applicable means of compliance.

## A.5 Containment

Adjacent area size is taken from Part C. Containment robustness is set per flight area using SORA 2.5 Step 8 tables. Urban scenarios assume Medium containment. Hose-fed flight is itself a physical constraint for scenarios W1 and W2: the aircraft cannot travel further than the hose allows, but hose failure is treated as a contingency and not as a containment measure.

## A.6 Specific hazards added to the assessment

| Hazard | Mitigation |
|---|---|
| Hose catches on structure, aircraft pulled off line | Hose handling procedure, spotter, PUMP OFF, section 2.10.4 |
| Water jet recoil destabilises aircraft | Manufacturer limits, set pressure per job, check at low pressure first |
| Chemical drift onto public | CGA, wind limit 6 m/s, closed windows, section 2.11 |
| Chemical release on crash | Low on-board volume, ground supply stopped with PUMP OFF, spill kit |
| GNSS multipath at facade | RTK with radar distance control; manual fallback |
| Wind accelerated between buildings | Anemometer at height; company limits below manufacturer limits |
| Glare or low-contrast obstacle | VO position at side, spotter on far side |

# Annex B: OSO compliance matrix

Prepared for SAIL II, which is the result in Annex A. Scenario S2 without the M2 claim would be SAIL III, requiring the stricter robustness in the third column. Sign this matrix when submitting. Compare it against the current EASA text first.

| OSO | Objective | SAIL II | SAIL III | How Vectrotor meets it | Evidence |
|---|---|---|---|---|---|
| 01 | Operator competent or proven | L | M | Organisation, SM system, procedures | Part A, this OM |
| 02 | UAS manufactured by competent entity | NR | L | DJI and ABZ manufacturer data | Part T, DoCs |
| 03 | UAS maintained by competent entity | L | M | Maintenance programme, trained staff | Part M, logs |
| 04 | Essential components to design standard | NR | NR | Not required at this SAIL | – |
| 05 | Designed for system safety and reliability | NR | L | Not required at SAIL II | Manufacturer data if needed |
| 06 | C3 link appropriate | L | L | Link performance per manufacturer; VLOS | Part T, flight tests |
| 07 | Conformity check of UAS configuration | L | M | Pre-flight checks, configuration list | Annex C, section 6.4 |
| 08 | Procedures defined, validated, adhered to | M | H | Part B procedures, table-top and flight tested | OM, test-flight log |
| 09 | Crew trained and current | L | M | Part D | Training records |
| 13 | External services adequate | L | M | RTK, GNSS, weather checks | Section 2.3 |
| 16 | Multi-crew coordination | L | M | Briefing, standard phrases | Section 2.1 |
| 17 | Crew fit to operate | L | M | Fitness declaration, duty limits | Section 1.10 |
| 18 | Automatic envelope protection | NR | L | Available on the UAS but not claimed | – |
| 19 | Safe recovery from human error | NR | L | Not claimed at SAIL II | – |
| 20 | HF evaluation and HMI | L | L | HMI evaluated in training | Part D records |
| 23 | Environmental conditions defined and adhered to | L | M | Section 2.4 | Weather records |
| 24 | UAS designed for adverse conditions | NR | M | Not claimed at SAIL II | Part T |

NR = not required, L = low, M = medium, H = high. Source for robustness per SAIL: JARUS SORA 2.5, as reproduced in UK CAA CAP 3017.

**Signed:** [FILL: Accountable Manager name, signature, date]

# Annex C: Forms and checklists

Print or use as tablet forms. Tick each item.

## C.1 Pre-flight checklist

| ☐ | Item |
|---|---|
| ☐ | Crew fit, no night shift ended within 11 hours, roles assigned |
| ☐ | Authorisation, insurance, site assessment in job pack |
| ☐ | Geographical zones and NOTAMs checked today |
| ☐ | Weather within limits; anemometer reading logged |
| ☐ | CGA in place, marshals briefed, residents informed |
| ☐ | ERP checklist complete, nearest hospital known |
| ☐ | UAS configuration matches job; firmware state OK |
| ☐ | Airframe, arms, props, gimbal inspected |
| ☐ | Batteries charged; temperatures OK |
| ☐ | RTK fix, GNSS count, link good |
| ☐ | Return-to-home height set above obstacles; failsafe set |
| ☐ | Geofence loaded |
| ☐ | Radio check complete |
| ☐ | **Washing only:** hose laid, no kinks; low-pressure test done; pump stop manned |
| ☐ | **Washing only:** chemistry mixed per method statement; SDS present; PPE on; drains blocked |
| ☐ | **Thermal only:** emissivity, reflected temperature and conditions recorded |
| ☐ | **LiDAR only:** IMU warm-up and calibration pattern planned |

## C.2 In-flight checklist

| ☐ | Item |
|---|---|
| ☐ | 5 m hover check 30 seconds, stable |
| ☐ | Airspace scan continuous; VO in position |
| ☐ | Telemetry: battery, link, RTK status monitored |
| ☐ | Standoff per method statement |
| ☐ | Washing: pump on only at planned position, off before moving |
| ☐ | Wind recheck at height |
| ☐ | Land with battery reserve per manual, and at planned zone |

## C.3 Post-flight checklist

| ☐ | Item |
|---|---|
| ☐ | Motors stopped, aircraft safed |
| ☐ | Flight log entered; battery cycle logged |
| ☐ | Airframe inspected for damage |
| ☐ | Washing: fresh-water flush of pump, hose and lance; rinse airframe |
| ☐ | Chemical waste stored for licensed disposal |
| ☐ | Data backed up to two locations |
| ☐ | Site restored; CGA removed; client informed |
| ☐ | Defects recorded in technical log |

## C.4 Site assessment form

| | |
| | |
| | |
| | |
| | |
| | |
| | |
| | |
|---|---|
| Job and client | |
| Address, GPS | |
| Airspace class, zones, permissions | |
| Scenario (W1, W2, I1, I2, I3, S1, S2) | |
| Population density; source | |
| Take-off and landing zones, alternates | |
| Height, FG, CV, GRB calculated | |
| CGA boundaries; marshal posts; municipal permission reference | |
| Obstacles: lines, antennas, cranes, trees | |
| Surface type and condition | |
| Water supply, drains, plants | |
| Public access points, schools, entrances | |
| GNSS or RF concerns | |
| Nearest hospital, fire station, police | |
| Assessed by, date | |

## C.5 Risk assessment form

| Hazard | Likelihood 1 to 5 | Severity 1 to 5 | Score | Mitigation | Residual score | Owner | Date |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |

Scores of 15 or above stop the operation until reduced. Scores of 8 to 14 need SM acceptance.

## C.6 ERP checklist

| ☐ | Item |
|---|---|
| ☐ | Emergency numbers verified |
| ☐ | Hospital and route known |
| ☐ | First aid kit, extinguisher, spill kit, eyewash on site |
| ☐ | Battery fire container on site |
| ☐ | Crew briefed on ERP scenarios |

## C.7 Flight logbook

| Date | Pilot | UAS serial | Location | Scenario | Take-off | Landing | Duration | Battery ID | Remarks |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |

## C.8 Pilot logbook

| Date | Type | Hours | Function (RPIC, VO, etc) | Task | Night | Hose-fed | Signature |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |

## C.9 Technical logbook

| Date | UAS serial | Hours total | Defect or work | Action | Parts | Authorised by | Return to service |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |

## C.10 Maintenance work order

| | |
| | |
| | |
| | |
| | |
| | |
| | |
| | |
|---|---|
| Work order number, date | |
| UAS type, serial | |
| Hours or cycles | |
| Task (from schedule or defect) | |
| Parts used, batch | |
| Test flight required, result | |
| Performed by | |
| Authorised for return to service by | |

## C.11 Occurrence report form

| | |
| | |
| | |
| | |
| | |
| | |
| | |
| | |
|---|---|
| Date, time, location | |
| UAS, serial, configuration | |
| Crew | |
| Weather | |
| Description | |
| Injury or damage | |
| Immediate actions | |
| Reported to GPIAAF, ANAC, time, reference | |
| Investigation findings, root cause | |
| Corrective action, owner, date | |
| Closed by SM, date | |

## C.12 Training record

| Name | Course or module | Date | Trainer | Result | Expiry |
|---|---|---|---|---|---|
| | | | | | |
| | | | | | |
| | | | | | |
| | | | | | |
| | | | | | |
| | | | | | |
| | | | | | |
| | | | | | |

## C.13 Authorised personnel list

| Name | Authorised as | UAS types | Valid until | Approved by |
|---|---|---|---|---|
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |
| | | | | |

## C.14 Chemical register

| Product | Supplier | Hazards (from SDS) | Max stored | Location | SDS reviewed by | Date |
|---|---|---|---|---|---|---|
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |

