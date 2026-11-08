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
