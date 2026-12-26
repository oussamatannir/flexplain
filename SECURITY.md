# Security

Please report a security problem privately: open the **Security** tab of this repository and choose **Report a vulnerability**. Please do not open a public issue for it.

Flexplain has no server and no accounts. Training data stays in the visitor's browser. The parts most worth a look are:

- importing a backup file (`src/store/schema.ts`, `src/store/merge.ts`)
- the security headers (`vercel.json`)
- the offline worker (`src/offline/worker.js`)
