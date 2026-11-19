# thechristoma.com

Personal website of Cristian Toma, including the Romanian hourly rate calculator. Static HTML, CSS and JavaScript on Firebase Hosting (project `thechristoma`).

## Structure

```
public/                  # Everything deployed
├── index.html           # Homepage
├── 404.html
├── assets/              # Shared styles (site.css), theme and nav scripts
└── calculator/          # Hourly rate calculator (/calculator/)
    ├── app.js           # UI and calculations
    ├── pfa.js, srl.js   # PFA and SRL micro tax rules
    ├── holidays.js      # Romanian public holidays (Nager.Date, local fallback)
    └── rates.json       # BNR exchange rates — generated, not committed
scripts/
├── rates.js             # Fetches BNR exchange rates
└── update-rates.js      # Writes public/calculator/rates.json
```

## Development

Requires Node 20+ and the Firebase CLI (`npm install -g firebase-tools`).

```bash
npm run dev      # refresh exchange rates and serve on http://localhost:5000
```

## Deploy

```bash
npm run deploy   # firebase deploy --only hosting
```

The BNR feed can't be read from the browser (no CORS), so exchange rates are saved to `rates.json` by a predeploy hook. They are as fresh as the last deploy; the calculator falls back to built-in rates if the file is missing, and users can edit them.
