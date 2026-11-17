# SextantTours Desk

Reservations app for SextantTours, for **Android** (phone and Xiaomi Pad 7) and **Windows 11**.

- **Website bookings arrive automatically.** The app checks the website every minute while it is open and notifies you of new paid bookings and requests.
- **Take bookings in person.** Pick a tour (or a custom journey), a date, guests and extras. The price fills in by itself and you can change it. Record a card payment on the POS terminal, cash or a transfer. The days close on the website straight away.
- **Block days** for shifts, holidays or the car at the garage. Blocked days close for every tour on the website.
- **Receipts.** Every payment gets a receipt number (R2026-0001…) from the website. Make a branded PDF to share or print, or have the website email the receipt in the guest's language.
- **Works offline.** Changes wait on the device and go to the website at the next connection.
- Instrument-panel design in Glacier Silver, with a Day/Night toggle.

## Connect

On the computer, open WordPress → **SextantTours → App connection**.
- **Android:** tap **Scan** and point the camera at the square.
- **Windows:** click **Copy pairing code** in WordPress and paste it into the app.

## Downloads

Every push to `sextant-desk/` builds both apps. They are on the **sextant-desk-latest** release: `SextantTours-Desk.apk` and `SextantTours-Desk-Setup.exe` (or `.msi`).

## Built with

Svelte 5 + Vite + TypeScript, Capacitor 8 (Android), Tauri 2 (Windows), jsPDF + html2canvas (receipts), jsQR (pairing). It talks to the **SextantTours Bookings** WordPress plugin at `/wp-json/sextant/v1/app/*` using the key from the App connection page.
