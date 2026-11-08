# 5. Gear

## 5.1 Core aircraft: DJI Matrice 5T

DJI launched the Matrice 5T on 5 November 2026. It sells only through DJI Enterprise dealers and DJI publishes no European list price.

| European dealer | Price | Includes | Availability |
|---|---|---|---|
| Airclip (DE) | €7,232.77 ex VAT | Aircraft, RC Plus 3 Enterprise, hub, case, 12 months Care Plus. **No battery** | Listed from 15 Nov 2026, 8 to 10 working days |
| studioSPORT (FR) | €7,229.17 ex VAT | With Care 1 year and AP1 parachute | On order |
| CopterPro (DE) service-provider set | €10,699 inc 19% VAT (about €8,991 ex VAT, calculated) | Adds 4 batteries, hard case, spare props | Late November |
| Drone Safe Store (UK) | £7,568 inc VAT | Same base kit, no battery | Expected 23 Nov 2026 |

**Buy:** Airclip or CopterPro. The studioSPORT pack is worth pricing because it adds the parachute at the same figure.

**Full specification (manufacturer figures)**

| Item | Value |
|---|---|
| Wide camera | 50 MP, 1/0.98-inch, 23.5 mm equivalent, f/1.8, electronic shutter |
| Medium telephoto | 50 MP, 70 mm equivalent, f/2.88 |
| Telephoto | 50 MP RYYB, 252 mm equivalent, f/2.8; 176× hybrid zoom |
| Thermal | 1280 × 1024 native, 8 µm, f/0.85, 53 mm equivalent; UHR output 2560 × 2048 |
| Laser rangefinder | 3,000 m |
| LiDAR and radar | Rotating LiDAR (110 m, 460,000 points/s), for obstacle sensing; forward, up and down mmWave radar |
| Mass | 2,239 g, maximum take-off 2,639 g, 400 g payload |
| Endurance | Up to 59 min flight, 54 min hover (no payload, ideal conditions) |
| Wind limit | 12 m/s |
| Protection | IP55, −20 to 50 °C |
| Positioning | RTK 1 cm + 1 ppm horizontal, 1.5 cm + 1 ppm vertical; network RTK or D-RTK 3 base |
| Link | O4 Enterprise, 20 km in Europe; dual cellular |
| Controller | RC Plus 3 Enterprise, 7.44-inch, 2,000 nit, about 6 h |

Flight time is a laboratory figure at about 9 m/s without payload. Plan on 35 to 40 minutes of useful work per battery (estimate).

## 5.2 Accessories: buy, wait, or skip

| Accessory | Price | Verdict | Why |
|---|---|---|---|
| Matrice 5 battery, 215 Wh | €426.05 ex VAT | **Buy 3 to start** | Not included. Three rotate continuously on the supplied hub |
| RC Plus 3 Enterprise | Included | **Included** | Do not buy a second until two pilots fly at once |
| 515 W charging hub | Included | **Included** | Charges three batteries in sequence, about 31 min 10 to 95% |
| AL2 SpotLight | £454 inc VAT UK (about €435 ex VAT, estimate) | **Buy with Professional** | Needed for under-deck bridge work. Worthless for facades in daylight |
| AS2 Speaker | £312 inc VAT UK | **Skip** | Built for public safety. On a controlled site, a person with a radio does this better |
| Anti-ice propellers | £36 inc VAT UK | **Skip** | Portuguese winters do not need them |
| Spare propellers | £25 inc VAT UK per set | **Buy 2 sets** | Cheap insurance against a lost day |
| D-RTK 3 station | About €1,609 ex VAT (estimate, listing has expired) | **Buy with Professional** | Network RTK is enough for most starter work. Needed where cellular coverage is weak and for PPK workflows |
| AP1 parachute | Bundled at studioSPORT; price alone not published | **Price it** | Valuable over people. Reduces flight time |
| DJI Care Enterprise Plus | First year included; renewal €658.33 ex VAT | **Renew** | Covers water damage and one flyaway a year. Cheap relative to a €7,233 aircraft |
| Hard case and spares | Case included | **Included** | Add foam inserts for accessories |

## 5.3 What the Matrice 5T can and cannot survey

| Deliverable | Possible on M5T + DJI Terra? | How |
|---|---|---|
| Orthomosaic | **Yes** | Wide camera; Terra corrects electronic-shutter distortion |
| 3D mesh model | **Yes** | Oblique capture |
| Photogrammetric point cloud | **Yes** | From images, not LiDAR |
| DSM | **Yes** | From photogrammetry |
| Thermal orthomosaic with temperature | **Yes** | DJI's stated Terra thermal workflow |
| Contours | **Yes, via QGIS** | Generated from the DTM |
| Volumes | **Yes, via Terra or QGIS** | Repeat surface comparison on open stockpiles |
| Bare-earth DTM on open ground | **Partly** | Filter the point cloud in CloudCompare |
| DTM under trees | **No** | Needs real LiDAR penetration |
| Mapping-grade LiDAR point cloud | **No** | The built-in LiDAR is documented only for obstacle sensing and wire tracking |
| In-flight quick model | **Yes, as a preview** | About 200 images in 8 minutes on the controller; not a deliverable |

**Accuracy without ground control points.** DJI claims "centimetre-level" accuracy without GCPs. As of 8 November 2026 no independent test exists, because the aircraft had not yet shipped. Treat the claim as unproven. Calculated ground sampling distance is about 1.8 cm per pixel at 100 m (estimate from sensor geometry). Until you have your own test, plan for **3 to 5 cm horizontal and 5 to 8 cm vertical** with RTK and no GCPs (estimate), and quote tighter tolerances only with check points and GCPs. Run your own test on a surveyed field in the first month and publish the result on your website; it will be one of the first public datasets for this aircraft.

**The electronic shutter matters.** The wide camera has no mechanical shutter. Terra compensates for rolling shutter, but fly slower than you would with a mechanical-shutter camera and keep overlap high.

## 5.4 LiDAR add-on: Matrice 400 and Zenmuse L3

| Item | Price | Notes |
|---|---|---|
| Matrice 400 aircraft | €7,973.55 ex VAT (Koning Drone, in stock) | No batteries. MTOW 15.8 kg, 6 kg payload |
| Zenmuse L3 | €12,399 ex VAT (Epotronic, 9 to 12 days) | 1535 nm, vertical RMSE 3 cm at 120 m, horizontal 4 cm |
| Bundle M400 + L3 + Care + training | **€20,370.25 ex VAT (Atyges, ES)** | Best-value route |
| Full survey kit with 3 TB100, BS100 | €30,445.28 (Drone Parts Center, BE; VAT status unstated) | Convenient, dearer |

Add this at month 13 in the Expected scenario, once surveying demand justifies it. Before that, subcontract LiDAR jobs and keep the margin on processing.

## 5.5 Washing systems

Almost every figure in this field is a manufacturer claim. The August 2026 "head-to-head" on Dronelife is sponsored content by Apellix, and the search found no independent test. Resellers even disagree on the ABZ C10's own figures (pressure listed as 50 to 180, 200, and 225 bar; flow as 11.6, 12 and 15 L/min).

| System | Price (source) | Includes | Design | Height | Pressure and flow | Flight | Wind | Chemistry | EU supply |
|---|---|---|---|---|---|---|---|---|---|
| **ABZ C10** | €16,900 Full Set; €11,400 Set; €9,900 custom (abzdrone.com, VAT unstated) | Full: C10, 3 batteries, charger, RS3 base. Set: C10, Kärcher pump, head, 30 m hose | Hose-fed, 17.3 kg, MTOW 24.9 kg, 2.29 m across | 60 m (30 m standard on one listing) | Datasheet with Kärcher HD 7/17 M Plus: 170 bar working, 255 bar max, 11.6 L/min | 18 min max; 12.5 min loaded | 10 m/s | Foam injector; compatibility unpublished | Hungarian maker, EU dealers |
| **ABZ C30** | About €27,700 + ground unit (US metadata, estimate) | Drone, lance, nozzle; ground unit extra | Hose-fed, 43 kg, hot water | 120 m | 500 bar, 15 or 30 L/min | Not published | Not published | Unpublished | Maker in Hungary |
| CopterClean M400R | €18,890 ex VAT | M400, 2 TB100, 50 m hose, low and high-pressure nozzles, training | Hose-fed on Matrice 400 | Not stated | 1 to 20 bar low, 60 to 200 bar high | Not stated with load | 12 m/s | Foam set €614 | German seller |
| DroneBase M400 system | From €30,866 inc VAT | M400 and cleaning kit | Hose-fed | 80 m | 220 bar, 660 L/h | Not stated | Not stated | Not stated | Italian DJI dealer |
| Drone Volt Hercules 20 Spray | From €26,850 ex VAT | Drone, 81 L pump, 60 m hose, boom, 5 days training | Low-pressure spray | Not stated | 10 bar at nozzle, 18 L/min | Not stated | Not stated | Designed for liquid products | French maker |
| KTV Working Drone | Franchise, price by territory, 10% turnover share for sub-franchisees | Method, training, CRM | DJI-based | Similar to base | Up to 300 bar | Not stated | Not stated | SelfCleaner method | Portugal partner exists |
| Foxtech AeroClean P3 (T50) | US$3,399 to $13,200 by version | Kit only; **no aircraft** | Tethered option for M400 | Up to 120 m | 20 MPa | Tethered power option | Not stated | Not stated | China direct; distributor pricing on request |
| Foxtech P2 (A30) and T120 Duo | US$13,200; up to US$31,299 | Kit only; FlyCart 30 needed | Tethered 16 kW power and 120 m hose (T120) | 120 m | Not published | Tethered | Not stated | Not stated | China direct |
| Foxtech S2/S4 solar kits | US$2,500 to $3,500 | Kit only; DJI T-series needed | Solar | Low | Not published | Agri aircraft | Not stated | Not stated | China direct |
| EAUAV C80, C80P, C60V, M400 kit | Not published | C80 described as complete system with pump and hose | Hose-fed | Not published | Not published | Not published | Not published | Not published | Import; ask for documents |
| Lucid Sherpa 1.5 | US$45,750 | Complete system | Hose-fed, optional power tether | 54 m | 4,500 psi; 12 GPM soft wash | 19 min | Not stated | Soft-wash ground rig | Sold in 23 countries; Europe not confirmed, ask sales |
| JIUSI D15R | No public price; French dealer Toussaint Industry | Drone | Hose-fed, 24.9 kg | 100 m hose | 10 MPa nominal, 15 L/min | 45 min claimed | 12 m/s | Not stated | French dealer |
| Jinghong CL65 | No public data found | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Not verifiable |
| Objectif Drone Chronos | No public data found | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | Unknown | French firm; ask directly |

### Recommendation

**First system: ABZ C10 Full Set, with the matching pump and wash head.** It is the only complete, purpose-built system with a European maker, European dealers, and a light airframe (17.3 kg) that suits a three-person crew. Its weakness is flight time: 12.5 minutes loaded means battery rotation governs output, which is why the Starter budget includes six batteries. ABZ's datasheet also pairs it with an electric Kärcher HD 7/17 M Plus, which needs 400 V three-phase power: on most sites the petrol pump is the practical choice.

**Upgrade path:** second C10 for capacity (Year 2, Expected), then C30 for buildings above 60 m and for hot-water industrial work (Year 3, Ambitious).

**Before you pay**

- Get ABZ's written confirmation of what each package contains. The Full Set listing does not mention a pump and the Set listing does not mention batteries.
- Get written chemical compatibility for the pump, hose and nozzles. Neither ABZ nor any other maker publishes this.
- Ask for repair turnaround in writing and whether a loan aircraft is available.

### Why not share one Matrice 400 for washing and LiDAR?

It can be done mechanically: the M400 carries 6 kg, and CopterClean and DroneBase both sell M400 washing kits. **It is a poor idea for this business.**

- Hypochlorite mist and biocide residue on a €12,399 LiDAR's optics and gimbal connector is an expensive way to save €7,974.
- Both services peak together in spring and summer. One aircraft cannot be on a facade and in a field.
- Each changeover means cleaning, payload swap, re-checks and a test flight.

Sharing makes sense in only one case: pure-water-only washing, in low season. Budget two aircraft.

## 5.6 Ground support

| Item | Specification | Note |
|---|---|---|
| Pump | Kärcher HD 7/20 G Classic, 200 bar, 700 L/h, petrol | **It must be fed at mains pressure and cannot draw from a tank.** On tank-fed sites you need a feed pump and break tank |
| Soft-wash line | Separate low-pressure pump with Viton or Santoprene wetted parts | Never run hypochlorite through the high-pressure pump |
| Water | 2 × 1,000 L IBC, bunded, or mains | The C10 uses about 700 L per flow hour |
| Pure water | RO and DI unit, TDS meter | Target under 10 ppm at the nozzle for glass (estimate) |
| Power | About 7 kW inverter generator | Size to charger draw; confirm with ABZ |
| Vehicle | Used 3-tonne van, racking, water tie-downs | A full 1,000 L IBC needs a trailer or a heavier chassis |
| Site control | Barriers, cones, signs, radios | Enough to close the full fall zone |
| PPE | Chemical gloves, goggles, face shield, apron, helmets, hi-vis | Chapter 6 |
| Survey | 8 to 12 ground control targets, RTK rover | Check points on every accuracy-critical job |
| Spares | Props, hose, nozzles, seals, spare controller battery | Keep seals for every wet component |

## 5.7 Three build levels

Every line below comes from the startup model. Items marked ESTIMATE had no current European listing.

{{table:build_levels}}
