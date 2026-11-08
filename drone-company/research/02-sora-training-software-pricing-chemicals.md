# Research notes 2 (checked 2026-11-08)

## SORA 2.5 tables
iGRC, from the Norwegian CAA SORA 2.5 calculator https://training.caa.no/SORA-2.5-calculator/
Max characteristic dimension / max speed columns: 1 m 25 m/s | 3 m 35 m/s | 8 m 75 m/s | 20 m 120 m/s | 40 m 200 m/s
Controlled ground area: 1 1 2 3 3
<5 /km2: 2 3 4 5 6
<50: 3 4 5 6 7
<500: 4 5 6 7 8
<5,000: 5 6 7 8 9
<50,000: 6 7 8 9 10
>50,000: 7 8 out of scope
<=250 g and <=25 m/s: iGRC 1 unless over assemblies.
Mitigations: M1(A) sheltering Low -1, Medium -2; M1(B) operational restrictions Medium -1, High -2; M1(C) ground observation Low -1; M2 impact dynamics Medium -1, High -2.
SAIL: Final GRC <=2: I II IV VI | 3: II II IV VI | 4: III III IV VI | 5: IV IV IV VI | 6: V V V VI | 7: VI VI VI VI | >7 certified. Columns ARC-a b c d.
Changes 2.0 to 2.5 (Unifly): ERP no longer a ground-risk mitigation, it is an OSO/procedural requirement; containment before OSOs; 10 steps. https://www.unifly.aero/wp-content/uploads/2025/09/Main-Changes-Between-SORA-2.0-and-SORA-2.5-1.pdf

## ANAC (page updated 25 Feb 2026)
MO structure: front matter; Part A General; Part B Procedures; Part C Flight areas (CV/GRB per area, local ERP); Part D Training; Part E ERP; Part T Technical (description, C3, parachute M2, TMPR, containment, HMI, payload, envelope protection); Part M Maintenance; Annex (evidence, printed forms, checklists, manuals).
Adjacent area: max distance in 3 min at Vmax. Horizontal m = Vmax h x 180; vertical m = Vmax v x 180. Range 5 to 35 km.
Light-UAS.2511 improved containment/FTS; Light-UAS.2512 M2 parachute medium (urban or dynamic crowds; declare conformity).
SAIL I-II: class-marked drone or declaration of MoC with test report. SAIL III: declarations for technical OSOs plus controllability tests. SAIL IV: EASA DVR recommended. SAIL V-VI type certificate.
Changes to SORA: version-controlled, changed manuals marked in red.
Forms: https://www.anac.pt/vPT/Generico/drones/formularios/formularioscategoriaespecifica/Paginas/FormulariosCategoriaEspecifica.aspx
Page: https://www.anac.pt/vPT/Generico/drones/categoria_especifica/autorizacao_operaciona-_sora_pdra/Paginas/AutorizacaoOperacionalSORA.aspx

## Training
- iRed Infrared Thermal Imaging for Drone Operators, 5 days, Emsworth UK, GBP 1,995 (iRed cert) or GBP 2,295 (BINDT/PCN) inc VAT, ISO 18436 content; dates 7-11 Dec 2026. https://store.ired.co.uk/products/infrared-thermal-imaging-for-drone-operators
- MFE sUAS Thermography Level 1, USD 2,500, 4 days, Texas (reference only). https://mfe-is.com/en/training/suas-thermography-certification
- IPVC Fotogrametria com drone, 25 h, 3 ECTS, EUR 400, EUR 200 grant on completion, with HP-Drones Academy. https://www.ipvc.pt/esa/en/courses/fotogrametria-levantamentos-fotogrametricos-com-recurso-a-drone
- IP Coimbra ESAC Microcredencial Piloto de Drone, 24 h, 3 ECTS, EUR 300 (A1/A3 prep). https://www.esac.pt/wp-content/uploads/2026/05/Edital_Microcredenciacao_PilotoDrone_1.pdf
- BWCA SW5 Soft Washing, e-learning + 2.5 h practical, GBP 195 ex VAT, Swindon/Falkirk. https://bwca.co.uk/?p=27818
- Airclip A2/STS full course EUR 980 ex VAT; online A2 EUR 167.23. ProFlyCenter STS package valued EUR 999. CopterClean includes A1/A3, A2, STS for two pilots.
- Dealer-tied washing training: Drone Volt 5 days in bundle; CopterClean 4 h flight + 4 h cleaning; KTV mandatory 5 days.

## Software
- DJI Terra (thefuture3d, indicative USD): Agriculture 999/yr, Pro 1,299/yr, Electricity 2,599/yr; Windows 10/11 only; 32 GB RAM, NVIDIA GPU. c-drone.fr EUR 1,400-3,000 permanent depending on edition. https://www.thefuture3d.com/software/dji-terra/ https://c-drone.fr/en/guides/drone-photogrammetry-software/
- Metashape Standard about EUR 170, Professional about EUR 3,300 perpetual; Pix4D about EUR 200-350/month; DroneDeploy from about EUR 300/month; WebODM free / installer about EUR 60 (c-drone.fr, indicative early 2026).
- InvoiceXpress plans ex VAT annual billing per month: X3 3, X10 7, X20 12, X30 15, X100 20, X500 24, X750 28, X1K 36. https://invoicexpress.com/planos-precos/
- Pipedrive EUR/user/month annual billing: Lite 14, Growth 39, Premium 59, Ultimate 79 (21 Apr 2026). https://pricingdna.pages.dev/products/pipedrive-crm/pricing/

## Price benchmarks
- Portugal facade cleaning (Habitissimo, updated 10 Jun 2026, estimates): simple EUR 3-8/m2, deep EUR 10-20/m2; scaffolding assembly/disassembly EUR 800-1,500; municipal fees about EUR 80; labour EUR 27.5/h. https://www.habitissimo.pt/orcamentos/limpeza-de-fachadas
- Germany (Hausjournal, Mar 2023): high-pressure EUR 5-15/m2; moss/algae EUR 20-30/m2; impregnation EUR 5-10/m2; scaffolding about EUR 7/m2 example. https://www.hausjournal.net/fassadenreinigung-kosten
- US drone framework USD 0.25-0.45/sq ft = about USD 2.7-4.8/m2 (Lucid, vendor). https://lucidbots.com/blog/drone-cleaning-pricing-per-square-foot
- UK thermal (Drone Assisted, Jul 2026): residential roof GBP 350-700; commercial flat roof GBP 600-1,500; industrial envelope GBP 800-2,200; solar <5 MW GBP 800-2,500; 10 MW+ GBP 2,500-6,000+; ortho thermal maps add GBP 300-1,500. https://droneassisted.co.uk/blog/thermal-drone-survey-cost
- Romania solar 800 RON/MW (about EUR 160, calculated at approx 5 RON/EUR, estimate). https://proxydrone.eu/en/services/solar-panel-inspection
- Lisbon solar clean/inspect median EUR 400 job, EUR 35/h (Fixando). https://www.fixando.pt/en/limpeza-ou-inspecao-de-painel-solar/preco/Lisboa

## Chemistry
- Sodium hypochlorite dilution (J Racenstein, US supplier): (SH% / target%) - 1 = parts water; roofs 3-4%, EIFS 0.5-1.5%, masonry 2-3%; dwell 5-10 min; never let dry; pre-wet plants, re-rinse; Viton or Santoprene diaphragms, EPDM seals fail; stainless, PVC, poly fittings, brass corrodes; flush daily. https://jracenstein.com/expert-advice-learning/how-to-dilute-sodium-hypochlorite-for-soft-washing
- Lithofin ALGEX: cationic surfactants 5-15%, chlorine and acid free; 1:10 cleaning, 1:20 preventive; 20-50 m2 watering can, up to 150 m2 sprayer; keep dry 4 h; apply 10-25 C; causes burns; rinse plants. https://www.londonstone.co.uk/media/catalog/product/file/l/i/lithofin_algex_technical_information.pdf
- Roxil 100: ADBAC 0.98%, ready-to-use, about 5 m2/L, 1-24 h dwell. https://static.safeguardeurope.com/downloads/datasheets/roxil/roxil100-algae-and-mould-remover-datasheet.pdf
- Weber CL150: biocidal masonry wash undiluted, 48 h dwell, low pressure rinse. https://www.uk.weber/discover-how-remove-algae-growth-buildings
- SCALP drone-applied range sold in Portugal: AQUA 04 degreaser, ANTI-M anti-moss, SCALPFUGE 35 water repellent, MINERALISANT 95, PIERRE AQUA 89 stone cleaner. https://scalpsas.pt/limpeza-fachadas-drone-portugal/
- Rust on limestone (US GSA procedure): oxalic acid 1:10 by weight for light stains, or poultice; sodium citrate/glycerine poultice for normal; prevent run-off; oxalic is toxic and corrosive. https://gsa.gov/real-estate/historic-preservation/historic-preservation-policy-tools/preservation-tools-resources/technical-procedures/poulticing-rust-stains-from-limestone-and-marble
- PV (First Solar): max 35 bar at nozzle; do not spray junction box or edge seal; water within 20 C of module; pH 6.5-8.5; no HCl, ammonia, NaOH, D-limonene, abrasives; check each maker's manual. https://firstsolar.com/-/media/First-Solar/Technical-Documents/Series-4-Application-Note/Module-Cleaning-Guidelines.ashx
- hyCLEANER (vendor): spray alone does not remove adhered dirt; drones up to 600 m2/h claimed; competitive only on small roofs. https://hycleaner.de/en/expert-knowledge/drone-cleaning-vs-robot-cleaning/

## More washing gear
- ABZ C30: 500 bar, 15 or 30 L/min, 120 m, 43 kg with battery, 4-10 m2/min, hot water 70-80 C; ground unit separate; US page metadata USD 32,199. https://www.dronenerds.com/products/abz-c30-cleaning-drone
- Foxtech store USD: P3 (T50) 3,399-13,200; T-M400C 299-15,000; P1 (A2) for M300/M350 11,330; P2 (A30) for FlyCart 30 13,200; P4 FC30 19,200; T120 Duo 1,599-31,299; F30 18,800; S2/S4 for DJI T-series 2,500-3,500; N100 1,049-15,999. https://store.foxtech.com/uav-equipment/task-load/drone-cleaning-system/
- T120 Duo: 16 kW tethered power, 120 m hose, FC30 only. https://www.foxtechuav.com/high-altitude-drone-cleaning-system-for-dji-flycart-30-aeroclean-t120-duo.html
- EAUAV: C80/C80P facade drone, Solaris C60V solar drone, DJI M400 facade kit (PSDK), T100 solar kit; no public price or spec on the page; compliance documents vary. https://eauav.com/drone-cleaning-import-document-checklist-before-buying/
- JIUSI D15R and Jinghong: sold through Alibaba and few EU dealers. Jinghong CL65 spec NOT found publicly. Objectif Drone Chronos spec NOT found publicly (EASA lists a "PR-94 Chronos" design page with no readable detail).

## SORA 2.5 OSO table (17 OSOs). Source: UK CAA CAP 3017, based on JARUS SORA 2.5. https://www.caa.co.uk/publication/download/22549
Confirm against the EASA AMC text (ED Decision 2025/018/R annex) before submission: the EASA annex could not be opened from this environment.
OSO: I II III IV V VI
01 operator competent: NR L M H H H
02 manufacturer: NR NR L M H H
03 maintainer: L L M M H H
04 essential components design standard: NR NR NR L M H
05 system safety and reliability: NR NR L M H H
06 C3 link: NR L L M H H
07 conformity check: L L M M H H
08 procedures: L M H H H H
09 crew trained and current: L L M M H H
13 external services: L L M H H H
16 multi-crew coordination: L L M M H H
17 crew fit to operate: L L M M H H
18 envelope protection: NR NR L M H H
19 recovery from human error: NR NR L M M H
20 HF evaluation: NR L L M M H
23 environmental conditions: L L M M H H
24 designed for adverse conditions: NR NR M H H H
Buffer: 1-to-1 principle normally. Adjacent area: 3 min at Vmax, 5-35 km.
Atypical air: within about 30 m of structures treated as improbable encounter (UK CAP; verify EU position).
ARC below 500 ft (JARUS AEC, from memory, verify): controlled ARC-c; uncontrolled urban ARC-c; uncontrolled rural ARC-b; atypical/segregated ARC-a. TMPR: ARC-a none, b Low, c Medium, d High; VLOS acceptable.

## Extra gear prices
- D-RTK 3: EUR 1,608.67 ex VAT, EUR 1,946.49 inc 21% (aio.lv; page says prices valid until 22 Jul 2026, so treat as estimate). https://aio.lv/en/product--dji-cpen0000055101--11387773.md
- BS100 battery station: EUR 1,095.36 net, listed sold out at megadron (PL). https://megadron.pl/en/products/charging-station-dji-bs100-tb100-for-matrice-400-32092.html
- Karcher HD 7/20 G Classic: 200 bar, 700 L/h, petrol, MUST be fed by mains pressure, not tank. EUR 1,263.14 inc VAT at AgriEuro. https://www.karcher.com/ie/en/professional/products/hd-7-20-g-classic-p11870110 https://www.agrieuro.co.uk/karcher-pro-hd-720-classic-petrol-pressure-washer-loncin-g210fa-engine-petrol-p-33429.html
- No current EUR price found for: RO/DI unit, generator, IBC, hypochlorite, van, insurance. These must be labelled ESTIMATE.
