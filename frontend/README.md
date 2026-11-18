# J. Casama Tracking Services frontend

This is a Next.js static dashboard for Firebase Hosting. It reads live GPS,
modem, SIM, SMS, and cellular status from Firebase Realtime Database in the
Singapore region. The production frontend does not require the legacy PHP or
MySQL services.

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The requested default portal credentials are:

- Username: `admin`
- Password: `1234`

The login is a browser-side gate because Firebase Spark static hosting has no
server runtime. It preserves the requested password but is not strong
production authentication.

## Production build and deploy

From this directory:

```bash
npm run build
```

Then deploy from the repository root:

```bash
npx firebase-tools@latest deploy --only database,hosting --project trucking-system--jcasama-ts
```

Live site: `https://trucking-system--jcasama-ts.web.app`
