# StockSmart Frontend

React + Vite frontend for the StockSmart inventory assessment.

## Run
1. Open a terminal in this `client` folder.
2. Run `npm install`
3. Run `npm run dev`
4. Open the local URL printed by Vite.

The frontend expects the backend at `http://localhost:5000/api`.
To change it, copy `.env.example` to `.env` and set `VITE_API_URL`.

## Expected API routes
- POST `/auth/login`, POST `/auth/register`, GET `/auth/me`
- GET/POST `/products`, PUT/DELETE `/products/:id`
- POST `/products/:id/movements`
- GET `/dashboard/stats`
- GET `/movements`
- GET `/reports/sales`

If your backend uses different route names or response fields, the UI may need small API mapping changes in `src/App.jsx` and `src/api.js`.
