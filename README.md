# StockSmart – Inventory, Billing & Sales Management System

**StockSmart** is a full-stack MERN application designed to help small businesses manage their products, inventory, stock movements, GST billing, and sales from one centralized dashboard.

It provides a simple and organized way to track business operations, manage invoices, monitor stock levels, and understand sales performance.

\<p align="center">
&#x20; \<strong>Built with the MERN Stack | Deployed on Vercel & Render\</strong>
\</p>

## Live Demo

- **Frontend:** [StockSmart – Live Application](https://stock-smart-cmwasnipe-dipannita-chowdhurys-projects.vercel.app/)
- **Backend API:** [https://stocksmart-r0tu.onrender.com](https://stocksmart-r0tu.onrender.com)
- **GitHub Repository:** [lia-005/StockSmart](https://github.com/lia-005/StockSmart)

## Features

### 1. Authentication & Security

- User registration and login.
- JWT-based authentication.
- Password hashing using bcrypt.
- Protected routes and user-specific data access.
- Secure logout functionality.

### 2. Dashboard

- Overview of total products and inventory.
- Total stock value.
- Sales and profit summaries.
- Low-stock information.
- Recent inventory and sales activity.

### 3. Product Management

- Add, view, update, and delete products.
- Automatic SKU validation and category-based SKU generation.
- Product categories:
  - Electronics
  - Stationery
  - Accessories
  - Other
- Product search and category filtering.
- Low-stock filtering.

### 4. Inventory & Stock Management

- Record stock-in transactions.
- Record sales and stock-out transactions.
- Adjust stock quantities.
- Maintain stock movement history.
- Filter stock movements by product, type, and date.
- Track inventory changes.

### 5. GST Billing & Invoice Management

- Create customer invoices.
- Add multiple products to an invoice.
- Apply item-level discounts.
- Calculate GST.
- Support for intra-state CGST and SGST.
- Support for inter-state IGST.
- Automatic invoice numbering.
- View invoice history and details.
- Cancel invoices with stock restoration.
- Print invoices.

### 6. Sales & Reports

- View daily and overall sales information.
- Track revenue and profit.
- View invoice totals.
- Analyze sales performance.
- Export supported report data to CSV.

### 7. User Experience

- Responsive user interface.
- Organized dashboard and navigation.
- Loading and error states.
- Toast notifications.
- Confirmation dialogs.
- Search, filters, and empty states.

## Technology Stack

| Layer             | Technologies        |
| ----------------- | ------------------- |
| Frontend          | React.js, Vite      |
| Backend           | Node.js, Express.js |
| Database          | MongoDB Atlas       |
| ODM               | Mongoose            |
| Authentication    | JWT                 |
| Password Security | bcryptjs            |
| Icons             | Lucide React        |
| API Communication | Fetch API           |
| Frontend Hosting  | Vercel              |
| Backend Hosting   | Render              |
| Version Control   | Git & GitHub        |

## Project Architecture

```text
StockSmart/
│
├── client/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── assets/
│   │   ├── api.js
│   │   └── ...
│   ├── .env.example
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   └── server.js
│   ├── test/
│   ├── .env.example
│   └── package.json
│
├── package.json
└── README.md
```

*The architecture above represents the main application organization.*

## Installation & Setup

Follow these steps to run StockSmart locally.

### Prerequisites

Make sure you have installed:

- Node.js (version 18 or later)
- npm
- MongoDB Atlas account or a MongoDB instance
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/lia-005/StockSmart.git
```

```bash
cd StockSmart
```

### 2. Configure the Backend

Open a terminal:

```bash
cd server
npm install
```

Create a `.env` file using `.env.example`.

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure the environment variables:

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_strong_random_secret
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:5173
```

**Important:** Replace the placeholder values with your actual configuration. Never commit your real `.env` file.

### 3. Start the Backend

From the `server` directory:

```bash
npm run dev
```

The backend will run locally on:

```text
http://localhost:5000
```

### 4. Configure the Frontend

Open another terminal:

```bash
cd client
npm install
```

Create the frontend `.env` file:

```powershell
Copy-Item .env.example .env
```

Configure:

```env
VITE_API_URL=http://localhost:5000/api
```

### 5. Start the Frontend

From the `client` directory:

```bash
npm run dev
```

Open the local URL provided by Vite, usually:

```text
http://localhost:5173
```

The frontend and backend should now be running locally.

## API Endpoints

The backend exposes REST API endpoints for authentication, inventory, stock movements, dashboard statistics, reports, and invoices.

| Method             | Endpoint                             | Description              |
| ------------------ | ------------------------------------ | ------------------------ |
| GET                | `/api/health`                        | Check API health         |
| POST               | `/api/auth/register`                 | Register a user          |
| POST               | `/api/auth/login`                    | User login               |
| GET                | `/api/auth/me`                       | Get authenticated user   |
| GET / POST         | `/api/products`                      | List and create products |
| GET / PUT / DELETE | `/api/products/:id`                  | Manage a product         |
| POST               | `/api/products/:productId/movements` | Record stock movement    |
| GET                | `/api/movements`                     | View movement history    |
| GET                | `/api/dashboard/stats`               | Dashboard statistics     |
| GET                | `/api/reports/sales?date=YYYY-MM-DD` | Sales report             |
| GET / POST         | `/api/invoices`                      | List and create invoices |
| GET                | `/api/invoices/:id`                  | Get invoice details      |
| POST               | `/api/invoices/:id/cancel`           | Cancel an invoice        |

Protected endpoints require a valid JWT access token.

## Deployment

StockSmart is deployed using Vercel and Render.

### Frontend – Vercel

1. Import the GitHub repository into Vercel.
2. Set the Root Directory to `client`.
3. Select Vite as the framework.
4. Add the environment variable:

```env
VITE_API_URL=https://stocksmart-r0tu.onrender.com/api
```

5. Deploy the frontend.

### Backend – Render

1. Connect the GitHub repository to Render.
2. Set the Root Directory to `server`.
3. Configure the build command:

```bash
npm install && npm run build
```

4. Configure the start command:

```bash
npm start
```

5. Add the required environment variables:

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_strong_random_secret
JWT_EXPIRES_IN=1d
CLIENT_URL=your_vercel_frontend_origin
```

Use your actual frontend origin for `CLIENT_URL`, without a trailing slash.

**Security note:** Keep database credentials and JWT secrets on the backend. Never expose them through frontend environment variables.

## Testing

StockSmart includes backend automated tests.

Run the following command from the project root:

```bash
npm test
```

To build the frontend:

```bash
npm run build
```

## Important Business Logic

- All monetary values are stored internally as integer paise to avoid floating-point precision issues.
- Product ownership is associated with authenticated users.
- Stock movements maintain inventory transaction history.
- Invoice creation and stock updates use MongoDB transactions.
- Invoice cancellation restores the associated stock.
- GST calculations support intra-state and inter-state transactions.

**GST Disclaimer:** GST calculations are implemented as application logic. Actual tax rates, place-of-supply rules, and reporting requirements should be verified with a qualified tax professional.

## Future Improvements

- Advanced analytics and visual reporting.
- More detailed inventory insights.
- Additional business reporting capabilities.
- Enhanced user and role management.

## Author

**Dipannita Chowdhury**

- GitHub: [@lia-005](https://github.com/lia-005)
- Project: [StockSmart](https://github.com/lia-005/StockSmart)

---

\<p align="center">   \<strong>StockSmart – Manage Inventory. Track Sales. Grow Your Business.\</strong> \</p>
