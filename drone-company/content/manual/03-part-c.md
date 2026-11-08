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
|---|---|
| **Description and KML file** | [FILL: location, boundaries, KML filename] |
| **Airspace class and zones** | [FILL: class, CTR or UAS zone details] |
| **Population density** | [FILL: density and source, for example ANAC or census data] |
| **Scenario applied** | [FILL: W1, W2, I1, I2, I3, S1 or S2] |
| **CV and GRB** | [FILL: calculated values] |
| **CGA arrangements** | [FILL: barriers, marshals, municipal permission reference] |
| **ANSP coordination** | [FILL: NAV Portugal arrangement if in controlled airspace] |
| **Local ERP information** | [FILL: nearest hospital, fire station, police, ATC contact] |
