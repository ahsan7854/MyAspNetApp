# Payday payroll management

A React and Vite interface with an Express API and MySQL database. The app
includes employee records, daily attendance, leave requests and approvals,
monthly payroll calculations, and printable payslips.

## Requirements

- Node.js 20 LTS or newer and npm
- MySQL 8.0 or newer, running locally or on a reachable server

## Set up MySQL

Install and configure MySQL Server (the MySQL Configurator can create a local
Windows service and set its administrator password), then make sure the service
is running. Create a database and a dedicated MySQL account for the application.
For a local development database, connect as your MySQL administrator and run:

```sql
CREATE DATABASE payroll_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'payroll_app'@'localhost' IDENTIFIED BY 'choose_a_local_password';
GRANT ALL PRIVILEGES ON payroll_management.* TO 'payroll_app'@'localhost';
```

The API creates its tables the first time it connects. Keep database
credentials private; do not commit your `.env` file.

## Run locally on Windows

From the `payroll-system` folder:

1. Copy the example environment file and enter your local MySQL settings:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

2. Install dependencies:

   ```powershell
   npm install
   ```

3. Start the API and React development server:

   ```powershell
   npm run dev
   ```

4. Open **http://localhost:5173**. The API runs at **http://localhost:4000**.

For a production frontend build, run `npm run build`. To start the API without
the Vite development server, run `npm start`.

## Features

- Create, edit, search, and remove employees; compensation includes monthly
  basic salary, allowances, and fixed deductions.
- Record or update daily attendance for an employee, including clock-in/out.
- Submit leave requests and approve or reject them. Annual, sick, and unpaid
  leave types are supported.
- Run or recalculate payroll for a selected month. The weekday per-day basic
  salary rate is used to deduct weekdays marked absent and approved unpaid
  leave. Overlapping absence and unpaid-leave days are only counted once.
  Weekends are excluded. Net salary is floored at zero.
- View a payslip and use **Print / save as PDF** in the browser.

This is a starter payroll application, not a tax or statutory payroll engine.
It does not calculate income tax, benefits, overtime, or jurisdiction-specific
withholding. Add authentication, access controls, backups, and local payroll
compliance before using real employee data in production.
