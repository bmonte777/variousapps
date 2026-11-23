# Notebook (with Navios para Fotografar inside)

Standalone Android + Windows 11 app made from two tools of Field Tools
(`bmonte777/field-suite-android`, which is untouched):

- **Notebook** (`www/apps/notebook.html`)
- **Navios para Fotografar** (`www/apps/navios.html`), shown as a tab inside the app
- **Sync** tab (`www/sync.html`)

Tabs, a Day/Night toggle and the page loading live in `www/index.html`.

## Sync (its own Gist)
`www/shared/sync.js` is Field Tools' sync code with only the names changed: it now uses its own private Gist "Notebook sync" (file `notebook-sync.json`), separate from Field Tools' "LucidField sync". Same data keys and merge logic.
Open **Sync** in this app, create a GitHub token with only the *gist* box ticked, paste it and press Connect.
The first device creates the Gist; the others find it. Field Tools keeps its own separate sync.

## Builds
`.github/workflows/notebook.yml` publishes `Notebook.apk`, `Notebook-Setup.exe` and `Notebook.msi`
to the `notebook-latest` release. The Android APK is signed with the fixed key
`android/app/notebook-debug.keystore`, so every build installs over the previous one.
