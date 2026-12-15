# StockSmart – Inventory and Sales Tracker (MERN)

Status: **Phase 1 complete** (foundation, models, authentication).
Not yet built: product CRUD (Phase 2), stock movements (Phase 3), frontend (Phases 4–6).

## Money rule
All money is stored as **integer paise** (Rs 1,356.00 = 135600). Rupees are only for display.

## Setup

### 1. MongoDB Atlas
1. Create a free cluster and a database user.
2. Network Access: allow your current IP.
3. Copy the connection string and add the database name before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster-host/stocksmart?retryWrites=true&w=majority`
   (URL-encode special characters in the password.)

### 2. Server
```bash
cd server
npm install
cp .env.example .env      # then edit .env with your real values
npm run dev               # auto-restarts on changes; use "npm start" for plain run
```
Expected console output:
```
MongoDB connected: <your-cluster-host>
StockSmart API running on http://localhost:5000
```

### 3. Client (later phase)
```bash
npm create vite@latest client -- --template react
cd client && npm install && npm install react-router-dom axios
cp .env.example .env      # keep the provided VITE_API_URL
```
(`client/.env.example` already exists. If Vite asks about the non-empty folder, choose to keep the existing files.)

## Environment variables (`server/.env`, never committed)
| Name | Meaning |
|---|---|
| PORT | API port (default 5000) |
| MONGODB_URI | Atlas connection string |
| JWT_SECRET | Long random string used to sign tokens |
| JWT_EXPIRES_IN | Token lifetime, e.g. `1d` |
| CLIENT_URL | Allowed browser origin for CORS (default `http://localhost:5173`) |

## API available in Phase 1
| Method | Endpoint | Auth | Success | Errors |
|---|---|---|---|---|
| GET | /api/health | no | 200 | |
| POST | /api/auth/register | no | 201 `{token, user}` | 400 invalid/duplicate |
| POST | /api/auth/login | no | 200 `{token, user}` | 400 missing fields, 401 wrong credentials |
| GET | /api/auth/me | Bearer token | 200 `{user}` | 401 |

Error shape: `{ "success": false, "message": "...", "errors": { "field": "..." } }`

### Sample requests
Register:
```bash
curl -X POST http://localhost:5000/api/auth/register -H "Content-Type: application/json" \
  -d '{"name":"Rahul Das","shopName":"Das Electronics","email":"rahul@example.com","password":"Secret123"}'
```
Login:
```bash
curl -X POST http://localhost:5000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"rahul@example.com","password":"Secret123"}'
```
Current user (paste the token from login):
```bash
curl http://localhost:5000/api/auth/me -H "Authorization: Bearer <token>"
```

## Phase 1 test checklist
- [ ] Register succeeds (201); response has a token and NO password field
- [ ] In Atlas, the user document shows a `$2a$...` hash, not the plaintext password
- [ ] Registering the same email again (also with different upper/lower case) returns 400
- [ ] Login with correct credentials returns 200 and a token
- [ ] Login with wrong password and with unknown email both return 401 "Invalid email or password"
- [ ] `/api/auth/me` with the token returns the profile; without a token or with a bad token returns 401
- [ ] Register with `"role":"admin"` in the body still creates a user with role `owner`
- [ ] In Atlas, collections `users`, `products`, `movements` exist and the Indexes tab shows the unique `email` index (users) and unique `owner_1_sku_1` index (products)

## Design decisions and assumptions (so far)
- Mongoose 8 and Express 4 are pinned on purpose (SRS requires Mongoose 8-compatible code).
- `unitCostPaise` is the single name for per-unit cost everywhere.
- Cross-owner product/movement access returns **404** (Phase 2+).
- Dashboard profit = sum of `profit` on sale movements only.
- JWT is kept in `localStorage` on the frontend (assessment simplification; httpOnly cookies are safer in production).
- Password rules: minimum 8 characters, maximum 72 bytes (bcrypt limit).
- Registration returns a token so the user is logged in straight away.
- `bcryptjs` (pure JavaScript bcrypt) is used instead of native `bcrypt` to avoid install problems; the algorithm and hashes are the same.
