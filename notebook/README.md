# Notebook (with Navios para Fotografar inside)

Standalone Android + Windows 11 app made from two tools of Field Tools
(`bmonte777/field-suite-android`, which is untouched):

- **Notebook** (`www/apps/notebook.html`)
- **Navios para Fotografar** (`www/apps/navios.html`), shown as a tab inside the app
- **Sync** tab (`www/sync.html`)

Tabs, a Day/Night toggle and the page loading live in `www/index.html`.

## Sync is unchanged
`www/shared/sync.js` is a byte-for-byte copy of Field Tools' file: same private Gist
("LucidField sync"), same file, same keys (`bruno-notebook-v2`, `navios-para-fotografar:data`).
Open **Sync** in this app, paste the same GitHub token and press Connect: the app finds the
existing Gist and merges in. Notebook and Navios then stay equal between Field Tools and this app.

## Builds
`.github/workflows/notebook.yml` publishes `Notebook.apk`, `Notebook-Setup.exe` and `Notebook.msi`
to the `notebook-latest` release. The Android APK is signed with the fixed key
`android/app/notebook-debug.keystore`, so every build installs over the previous one.
