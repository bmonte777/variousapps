# 2. Service catalogue

Every service below states scope, method, limits, deliverables, ideal customer and upsells. Output figures are planning estimates, deliberately below manufacturer claims.

## 2.1 Washing

Washing uses a hose-fed drone with a ground pump. Default chemistry is applied at low pressure, left to work, then rinsed. High pressure is the exception.

### Facades (render, paint, stone)

| | |
|---|---|
| **Scope** | Exterior walls up to 60 m with the first system, including soffits within spray reach |
| **Method** | Survey, test patch, low-pressure chemistry from the top down, dwell, low-pressure rinse. See Chapter 6 for chemistry by surface |
| **Limits** | Wind above 8 m/s at height ends the task. Not for loose render, failed joints, or open windows. Not for historic stone without a conservator's sign-off |
| **Deliverables** | Before-and-after images from fixed points, method statement, dated treatment record |
| **Ideal customer** | Condominiums, hotels, offices |
| **Upsells** | Facade inspection before the wash, biocide protective treatment, yearly plan |

### Glass

| | |
|---|---|
| **Scope** | Curtain walling and windows on mid and high-rise buildings |
| **Method** | Cleaning solution where needed, then pure-water rinse. The target is a spot-free drip dry |
| **Limits** | Spot-free results depend on a sealed, good-condition frame. Old silicone and failed seals leak. The result is less perfect than a traditional squeegee finish; say so before the job |
| **Deliverables** | Before-and-after images, water-quality reading (TDS) at the nozzle |
| **Ideal customer** | Office towers, hotels, shopping centres |
| **Upsells** | Facade condition report, quarterly contract |

### Roofs

| | |
|---|---|
| **Scope** | Tile, fibre-cement, and metal roofs |
| **Method** | Biocide application at low pressure, left to work over weeks, with optional rinse. Pressure on old tile is avoided |
| **Limits** | Fragile tiles, poor fixings, solar arrays or skylights in the spray area need masking or exclusion |
| **Deliverables** | Before images, roof condition notes, treatment record |
| **Ideal customer** | Homeowners in groups, condominiums, warehouses |
| **Upsells** | Thermal moisture survey, gutter clearing referral, water-repellent treatment |

### Solar panels

| | |
|---|---|
| **Scope** | Rooftop commercial and small ground-mounted plants |
| **Method** | Pure water at low pressure, no chemistry by default, early morning or late day with modules cool |
| **Limits** | Water spray alone does not remove baked-on soiling. Above about 500 kWp, robots and tractors usually win on cost. Follow the panel maker's cleaning manual: First Solar, for example, caps pressure at 35 bar at the nozzle and forbids ammonia, hydrochloric acid and sodium hydroxide |
| **Deliverables** | Before-and-after thermal or visual sample, water-quality reading, optional yield comparison |
| **Ideal customer** | Commercial roofs, agri-PV, carports |
| **Upsells** | Thermography, retainer twice a year |

### Industrial buildings, greenhouses, tanks and other surfaces

| Surface | Method | Limits | Deliverables | Upsells |
|---|---|---|---|---|
| Metal cladding and warehouse roofs | Alkaline or neutral cleaner, low-pressure rinse | Do not use caustic on aluminium. Oxidised coatings may mark | Before and after, method statement | Annual retainer, roof inspection |
| Greenhouses | Apply or remove shading compound, or wash glass | Timing is seasonal and short. Fragile glazing | Area log, treatment record | Autumn and spring contract |
| Tanks and silos | Low-pressure cleaner and rinse on outer surface | Exterior only. Never interior or confined space | Before and after, thickness or coating notes via inspection add-on | Inspection |
| Signs, canopies, stadium roofs | Case by case after survey | Needs a site-specific plan | Method statement, images | Yearly plan |

**Surfaces we decline:** interiors, anything with live electrical exposure in the spray path, asbestos-containing materials unless encapsulated work is handled by a specialist, and listed stone without conservator approval.

## 2.2 Inspection

Primary aircraft: DJI Matrice 5T, with its 50 MP wide, 70 mm and 252 mm cameras and 1280 × 1024 thermal sensor.

| Service | Scope | Method | Limits | Deliverables | Ideal customer | Upsells |
|---|---|---|---|---|---|---|
| Roof | Full roof visual and thermal | Grid plus close-ups; thermal after sunset or early morning for moisture | Thermal moisture needs a clear night and dry surface | Annotated report, defect list by priority | Condominiums, warehouses | Wash, repair referrals, yearly repeat |
| Facade | Visual defects at crack-level detail | Vertical strips at fixed standoff; 70 mm camera | Glare, tight streets | Elevation map, defect register | Condominiums, engineers | 3D model, wash |
| Solar thermography | Module-level faults | Flown under strong, stable irradiance, 10:00 to 14:00; report to IEC 62446-3 structure | Needs high, stable irradiance. Trained thermographer must interpret | Georeferenced anomaly list, severity, thermal orthomosaic | O&M, asset owners | Clean, repeat surveys |
| Telecom | Antennas, mounts, corrosion | Orbit plus tele close-ups | Keep clear of active RF exposure zones | Asset report, images by sector | Tower companies | Annual programme |
| Wind | Blade and tower visual | Blade-by-blade with tele camera | Turbine must be stopped and locked by the operator. Wind limit applies | Blade defect report | O&M firms | Thermal, repeat |
| Bridges | Deck edges, piers, bearings | Close orbit; AL2 light under deck | Satellite shadow under decks; GNSS degraded | Defect register with locations | Municipal, engineers | 3D model |
| Industrial assets | Stacks, pipe racks, conveyors | Day-rate programme | Hot-work and plant permits set by client | Asset report | Plants, ports | Retainer |
| Insurance claims | Fast storm or fire evidence | Rapid same-day flight | Evidence only; not a loss opinion | Dated image set, measurements | Adjusters | Volume agreement |

## 2.3 Survey

Primary aircraft: Matrice 5T with DJI Terra for photogrammetry. Mapping-grade LiDAR needs the add-on Matrice 400 and Zenmuse L3. Details in Chapter 5.

| Deliverable | Scope | Method | Limits | Deliverables | Ideal customer | Upsells |
|---|---|---|---|---|---|---|
| Orthomosaic | Up to about 100 ha per day | Nadir grid, 75 to 80% overlap, RTK | No detail under canopy | GeoTIFF, PDF map | Construction, agriculture | Progress retainer |
| 3D model | Buildings, sites | Oblique capture | Glass and water reconstruct poorly | Mesh (OBJ, 3D Tiles), viewer | Architects, developers | Facade inspection |
| Point cloud | Photogrammetric or LiDAR | Grid plus oblique | Photogrammetry fails on vegetation | LAS, LAZ | Engineers | Volumes |
| LiDAR | Vegetated terrain, corridors | M400 + L3 | Needs the second aircraft | Classified LAS, DTM | Forestry, utilities | Contours |
| DSM and DTM | Surface and bare-earth models | From photogrammetry on open ground, LiDAR under trees | Photogrammetric DTM is unreliable under vegetation | GeoTIFF | Engineers | Contours |
| Contours | Any interval | Generated in QGIS from DTM | Only as good as the DTM | DXF, GeoPackage | Designers | CAD handover |
| Volumes | Stockpiles, cut and fill | Repeat flights against a base surface | Check points needed | Volume report | Quarries, ports | Monthly retainer |
| Progress monitoring | Repeat visits | Same flight plan each time | Depends on site access schedule | Dated orthos, comparison | Contractors | Portal access |
