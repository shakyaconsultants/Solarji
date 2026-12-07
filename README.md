# SolarJi

**Solar business management platform — CRM, Inventory & Stock Vouchers, Team Attendance, and Quotation Generator.**

SolarJi unifies lead management, inventory control, team operations, and customer quotations into a single web and Progressive Web App (PWA) application.

---

## Application Modules

- **Public Website (`/`, `/quotation`, `/complaint`, `/shop`)** — Company landing page, interactive solar quotation generator, customer complaint registration, and product showcase.
- **CRM (`/crm/*`)** — Solar project pipeline tracking, customer payment receipts & statements, pending balance & first-paid tracking, notes/documents, and attendance.
- **Inventory & Stock (`/stock/*`)** — Master stock catalog, load item groups (BOM), and purchase/sales/expense vouchers with automatic stock updates.
- **Administration (`/admin/*`)** — Team management, quotation builder & saved history, and cross-module overview.

---

## Technology Stack

- **Frontend:** React, Vite, Tailwind CSS, React Router, Axios (PWA enabled)
- **Backend:** Node.js, Express, MongoDB (Mongoose)

---

## Local Development Setup

### Prerequisites
- Node.js 18+
- MongoDB connection string

### 1. Configure Environment Variables
Copy the example env files and fill in your local values:
- `backend/.env.example` → `backend/.env`
- `frontend/.env.example` → `frontend/.env`

### 2. Install Dependencies & Run

```bash
# Backend
cd backend
npm install
npm run dev

# Frontend (in a separate terminal)
cd frontend
npm install
npm run dev
```

### 3. Production Build (Frontend)

```bash
cd frontend
npm run build
```
