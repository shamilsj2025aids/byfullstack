PlanQuant BOQ Estimator

Full-stack Bill of Quantities estimator with deterministic room-level quantity formulas, rate-table pricing in INR, Google Sheets export, CSV download, vision room detection, and chat-based constraint updates.

Structure

Backend: Express 5 API, Mongoose models, deterministic quantity engine, Gemini REST client, Google Sheets sync, node:test and Jest/Supertest test suites.
Frontend: React 19 and Vite application with React Router and plain CSS.

Local Setup

1. Copy Backend/.env.example to Backend/.env and fill in the required keys.
2. Install and test Backend:
   cd Backend
   npm install
   npm run seed
   npm test
   npm run dev
3. Install and run Frontend:
   cd Frontend
   npm install
   npm run dev
