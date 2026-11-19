=== Spanlume Ops bridge ===
Requires at least: 6.4
Requires PHP: 8.1
Stable tag: 1.0.0
License: GPL-2.0-or-later

Connects the Spanlume Ops app (Android + Windows) to the spanlume-core client portal.

== What it does ==

* Lists Client jobs and Booking requests (not yet turned into a job) for the app.
* Lets the app set a job's status (Scheduled, Captured, Processing, Delivered, Archived). The post is then saved again, so spanlume-core's own save routine still runs (dates, access expiry, client email).
* Takes the delivery package files (PDF report, CSV, KMZ, GeoPackage, GeoJSON, ZIP…) into the job's folder inside spanlume-core's private uploads folder (spanlume-private-…/job-<ID>/).
* Saves download links for big files (orthomosaics, point clouds) and the job log (checklists, flights, conditions) sent from the field.
* Adds a "Spanlume Ops (app)" box to the job edit screen listing what came from the app.

Hooks for spanlume-core: spanlume_ops_status_changed ($post_id, $status, $stored_value), spanlume_ops_file_uploaded ($post_id, $path, $name, $label), spanlume_ops_link_added ($post_id, $url, $label).

== Install ==

1. WordPress → Plugins → Add New → Upload Plugin → choose spanlume-ops-bridge.zip → Install Now → Activate.
2. WordPress → Tools → Spanlume Ops bridge. Check that "Client jobs post type" and "Booking requests post type" show spanlume-core's types (Auto picks them if it can). In Field mapping, each line shows the meta key it found; choose another key from the list if a value looks wrong in the app. Save.
3. WordPress → Users → Profile → Application Passwords → name it "Spanlume Ops" → Add New Application Password → copy the password (shown once).
4. In the app: Settings → Website (spanlume-core) → site address, WordPress user, the Application Password → Test and sync.

The user needs to be an Editor or Administrator. Application Passwords need the site on HTTPS.

== REST endpoints (namespace spanlume-ops/v1) ==

GET  /ping
GET  /jobs?modified_after=ISO-date
POST /jobs/{id}/status   {"status":"captured"}
POST /jobs/{id}/files?name=…&label=…   (raw file body)
POST /jobs/{id}/links    {"url":"…","label":"…"}
POST /jobs/{id}/log      (JSON)
