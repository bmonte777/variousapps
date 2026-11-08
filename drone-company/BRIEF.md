MODEL AND EFFORT: Use Claude Opus 5.5 at High effort. If this chat is running on a different model or effort, tell me in one line, then continue.

ROLE
Act as a drone-services business founder, EASA Specific-category operations specialist, commercial cleaning chemist, brand designer and WordPress developer. Build the complete company package below, from research to finished files. I want final, publication-quality work, not drafts or outlines.

ABOUT ME
- I am Bruno, based in Lisbon, Portugal. The launch market is Portugal, with pricing for all of Europe.
- I use a Windows 11 PC with QGIS.
- If I attach "The Aerial Cleaning Playbook — EU Edition", use it as source material, but re-verify anything that may have changed.

WORKING RULES
- Act first and keep clarification to the single decision round in Step 2.
- Give me point-and-click steps only. Never give me terminal commands.
- Every HTML page and the WordPress site must include a Day/Night display-mode toggle.
- Provide every HTML or Markdown output as a downloadable file too.
- Outside the Operations Manual, leave out laws, licences, permits, registrations and compliance caveats. The Operations Manual is the one exception because I am explicitly asking for it. Practical safety stays in everywhere: PPE, chemical incompatibilities, site control and emergency procedures.
- Research current facts on the web: products, availability in Europe, prices and software. Do not rely on memory. Cite sources, and label any estimate as an estimate.
- Use [FILL: ...] only for facts only I can supply.

STEP 1: SET UP THE AUTOMATIC CONTINUATION BEFORE ANY OTHER WORK
Files in this chat's workspace do not carry over to a new session, so progress must live in GitHub.
1. Attach the GitHub repo bmonte777/variousapps with push access. Work in a new folder named drone-company.
2. Save my full request, word for word, as BRIEF.md. Create STATE.md containing: status (IN_PROGRESS or COMPLETE), last-updated time, decisions made, finished items, the exact next step, and open [FILL] items.
3. Create a scheduled task now, using the scheduling tool that starts fresh sessions and does not need my computer. Do not use an in-session or local-computer schedule.
   - Name: Drone company - continue build
   - Recurring: every 5 hours
   - Does not require my computer
   - Each run is standalone, with this prompt:
     "Attach the GitHub repo bmonte777/variousapps with push access. Open the drone-company folder and read BRIEF.md and STATE.md. If the status is COMPLETE, delete or disable this scheduled task if a tool allows it, then stop. If STATE.md was updated less than 30 minutes ago, another session is working, so stop without changes. Otherwise continue from the exact next step, follow every rule in BRIEF.md, and do not redo finished work. Do not wait for me: for any unanswered decision, use the recommended option and record it in STATE.md. Commit after every finished section and update STATE.md each time. When everything has passed the final checks, set the status to COMPLETE, commit, and delete or disable this scheduled task."
4. Tell me in one sentence whether its runs are automatically approved. If they will stop to ask for approval, tell me to turn on "Automatically approve" in the task's settings.
5. During all work, commit after every finished section and update STATE.md, so a cut-off loses one section at most.

STEP 2: ONE DECISION ROUND
Do the research needed, then ask me once, in a single set of multiple-choice questions, covering:
- Company name: 5 options, each checked for a free .com and .pt domain and no existing similar drone company. Names must work in English and Portuguese.
- Logo direction: 3 options
- Website visual style: 3 options
- Website languages, with English and European Portuguese recommended
Mark your recommendation on each. Keep working on everything that does not depend on the answers. If I have not answered by the next scheduled run, use the recommended options. Keep the name, colours and fonts in one central place so I can change them later.

DELIVERABLE 1: COMPLETE COMPANY GUIDE
- Company overview, positioning, target customers and Portuguese and European market analysis, with competitors
- Service catalogue:
  - Washing: facades, glass, roofs, solar panels, industrial buildings, greenhouses, tanks and other viable surfaces
  - Inspection: roofs, facades, solar thermography, telecom, wind, bridges, industrial assets and insurance claims
  - Survey: orthomosaics, 3D models, point clouds, LiDAR, DSM/DTM, contours, volumes and progress monitoring
  - For each: scope, method, limits, deliverables, ideal customer and upsells
- Skills and training plan: flying, RTK and mapping, thermography, LiDAR processing, soft-washing and chemical handling, hose-fed and tethered operations, working at height, sales and quoting. Include recommended courses in Portugal or Europe, with cost and duration, in the order to take them.
- Software: compare and recommend options with current EUR prices for flight planning, fleet management, photogrammetry, LiDAR, GIS, thermal reporting, inspection reports, CRM, quoting, invoicing, flight logs and job scheduling. Everything desktop must run on Windows 11.
- Gear:
  - Survey and inspection drones must be DJI only.
  - Make the DJI Matrice 5T, launched 5 November 2026, the core inspection and survey aircraft. Confirm its European dealer price, shipping date and full specification. Cover all available accessories, including the RC Plus 3 Enterprise, AS2 Speaker and AL2 Spotlight, plus batteries, charging, RTK equipment, cases, spares and DJI Care Enterprise. Say which accessories are worth buying for this business and which are not.
  - Show exactly which survey deliverables the Matrice 5T can and cannot produce with DJI Terra, including accuracy without ground control points. Its built-in LiDAR is for obstacle sensing, so if mapping-grade LiDAR needs a second DJI aircraft and payload, such as a Matrice 400 with a Zenmuse L-series sensor, specify and price it as an add-on.
  - Washing drones may be any brand. Evaluate this shortlist, add any newer suitable systems, and recommend a first system and an upgrade path:
    - European-built or European-based: ABZ Innovation C10 and C30 with ABZ Clean Station; KTV Working Drone systems; CopterClean systems on DJI Matrice 400; Drone Volt Hercules 20 Spray; Objectif Drone Chronos
    - DJI-based kits: Foxtech AeroClean T50 for Matrice 300/350/400; Foxtech AeroClean A30 and T120 Duo for FlyCart 30; Foxtech AeroClean S2/S4 and EAUAV kits for DJI agricultural drones; EAUAV Matrice 400 kit
    - Complete imported systems: EAUAV Vertex C80/C80P and C60V; Lucid Bots Sherpa, including whether it can be bought and supported in Europe; JIUSI D15R; Jinghong CL65
  - Compare washing systems on purchase cost in EUR, what is included and excluded (some kits exclude the aircraft), hose-fed or tethered-power design, real working height, pressure, flow, soft-wash and pure-water capability, flight time, wind limit, chemical compatibility, European dealer, training, warranty, spare parts and repair time. Treat manufacturer claims as claims and look for independent evidence. Assess whether a Matrice 400 washing kit could also serve mapping-grade LiDAR work, and whether sharing one aircraft is sensible given contamination and scheduling.
  - Include ground support: tanks, pumps, hoses, deionised water system, generator, batteries and charging, van or trailer, site barriers, PPE, ground control points, spares and cases.
  - Give three build levels (starter, professional, full fleet), with item-by-item EUR prices, European suppliers and a total.
- Washing chemicals: by surface and soil type, including facades, render, ETICS, limestone, azulejo tiles, glass, metal cladding, roof tiles, solar panels, algae, lichen, black staining, rust and grease. For each, give the product type, European-available example products, dilution, dwell time, rinse method, coverage, cost per m², compatibility and risks to the surface. Include plants, runoff capture, a never-mix table (for example hypochlorite with acids or ammonia), PPE, storage, spill response and a test-patch procedure. Check chemical compatibility with the chosen drone's pump, hoses and nozzles.
- Pricing for Europe: EUR excluding VAT, by region (Portugal and Iberia, Western Europe, DACH and Nordics, Central and Eastern Europe). Use per m², per panel or kWp, per hectare, per asset and day rates, with minimum call-out, mobilisation, volume discounts and retainers. Show comparison against scaffolding, lifts and rope access, the cost build-up and margins, and at least 3 worked sample quotes per service line.
- Financials: startup budget, monthly fixed costs, break-even and 3-year scenarios (conservative, expected, ambitious)
- Sales and marketing: lead sources, outreach sequences, partner channels, proposal template and 12-month content plan
- Operations: job workflow from enquiry to invoice, site survey checklist, staffing, weather rules, maintenance and quality control
- A 90-day and 12-month launch plan

DELIVERABLE 2: SPECIFIC-CATEGORY OPERATIONS MANUAL
Write a complete Operations Manual for an EASA Specific-category operator based in Portugal, following the current EASA structure and SORA version and whatever ANAC currently expects. Verify these first. Cover:
- Organisation, roles, responsibilities and safety management
- Concept of operations for each service line
- SORA risk assessment for each: GRC, ARC, SAIL, OSOs and mitigations
- Normal, contingency and emergency procedures, and the emergency response plan
- Fleet, payload configurations, maintenance and technical logs, using the selected Matrice 5T and washing systems
- Crew competence, training and recurrency
- Hose-fed and tethered flight, liquid spraying and dispensing, chemical handling, urban operations and flight near buildings, people and roads
- Thermal and LiDAR payload procedures, data handling and client data security
- Occurrence reporting, record keeping and document control
- Appendices: pre-flight, in-flight and post-flight checklists, site assessment form, risk assessment form, logbook templates, maintenance forms and incident forms
It must be ready to adapt and submit, with only [FILL] items left for me to complete.

DELIVERABLE 3: BRAND AND LOGO
Create an original logo, using no DJI or third-party marks: primary, icon-only, light and dark background, single-colour, SVG and transparent PNG files, and favicon. Add a short brand guide covering colours, fonts, usage, tone of voice, and matching business card, invoice and vehicle-graphics designs.

DELIVERABLE 4: WORDPRESS SITE
Build a custom WordPress theme that installs as a zip through the normal WordPress admin screen, with a demo-content import file and no paid plugins required.
- Pages: Home, Services overview, Drone Washing, Inspection, Survey, a page for each main sub-service, Industries, Pricing or Get a Quote, Fleet and Technology, Safety, Portfolio or Case Studies, About, FAQ, Blog with 6 complete starter posts, Contact, and 404
- Include all finished marketing text, written for customers and search engines, in the chosen languages, plus quote and contact forms, testimonial slots, calls to action, page titles, meta descriptions and structured data
- Every photo and video slot must be a clearly labelled placeholder saying exactly what to shoot, the recommended dimensions, and where to replace it
- Responsive, fast and accessible, with Day/Night toggle on every page, remembered between visits
- Include step-by-step point-and-click installation instructions, from installing the theme to replacing placeholders

DELIVERABLE 5: TOOLS
An Excel quote calculator with live formulas for all three service lines, and an Excel startup-cost and financial model.

FORMATS
- Company Guide: designed PDF and editable Word file
- Operations Manual: editable Word file and PDF
- Logo pack, WordPress theme and demo content: zip files
- Commit everything to the repo folder. Also send each finished file to me in this chat when a session is running here.

FINAL CHECKS BEFORE MARKING COMPLETE
- Check facts, prices and product availability against their sources, and recalculate all figures
- Open and visually inspect every document page by page
- Install the theme in a test WordPress, import the demo content, and inspect every page at desktop and phone width in both Day and Night modes
- Test the Excel formulas and all forms and links
- Confirm that no section is unfinished and that only genuine [FILL] items remain

FINISH
Set STATE.md to COMPLETE, disable the scheduled task, and give me a short list of the delivered files, every [FILL] item I need to complete, and the single best next step.

GO