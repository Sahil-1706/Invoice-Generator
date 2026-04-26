# Simple Invoice Generator

A small full-stack invoice generator built with HTML, CSS, JavaScript, Node.js, Express, and MongoDB.

## Features

- Register and login with JWT authentication.
- Build invoices with sender, client, item, tax, discount, and notes fields.
- Live invoice total preview in the browser.
- Generate PDF invoices on the backend with `pdfkit`.
- Save generated PDFs and invoice data in MongoDB.
- Download or delete saved PDFs from the app.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env` from `.env.example`:

   ```bash
   cp .env.example .env
   ```

3. Start MongoDB locally, or update `MONGODB_URI` in `.env`.

4. Run the app:

   ```bash
   npm run dev
   ```

5. Open:

   ```text
   http://localhost:3000
   ```

## API

- `POST /api/auth/register` creates a user.
- `POST /api/auth/login` returns a JWT.
- `GET /api/invoices` lists saved invoices for the logged-in user.
- `POST /api/invoices` generates and saves an invoice PDF.
- `GET /api/invoices/:id/download` downloads a saved PDF.
- `DELETE /api/invoices/:id` deletes a saved invoice.
