import { Router } from "express";
import { pool } from "./db.js";
import { generatePayroll } from "./payroll.js";

export const router = Router();

const employeeFields = [
  "employee_code",
  "first_name",
  "last_name",
  "email",
  "phone",
  "department",
  "position",
  "join_date",
  "status",
  "basic_salary",
  "allowances",
  "deductions",
];

function validateEmployee(body) {
  const required = [
    "employee_code",
    "first_name",
    "last_name",
    "email",
    "department",
    "position",
    "join_date",
    "basic_salary",
  ];
  const missing = required.filter(
    (field) => body[field] === undefined || String(body[field]).trim() === "",
  );
  if (missing.length) {
    const error = new Error(`Required fields: ${missing.join(", ")}`);
    error.status = 400;
    throw error;
  }
  for (const field of ["basic_salary", "allowances", "deductions"]) {
    if (
      body[field] !== undefined &&
      (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0)
    ) {
      const error = new Error(`${field} must be a non-negative number`);
      error.status = 400;
      throw error;
    }
  }
  if (!isValidDate(body.join_date)) {
    const error = new Error("join_date must be a valid date in YYYY-MM-DD format");
    error.status = 400;
    throw error;
  }
  if (body.status && !["Active", "Inactive"].includes(body.status)) {
    const error = new Error("status must be Active or Inactive");
    error.status = 400;
    throw error;
  }
}

function validatePayPeriod(period) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period || "");
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

router.get("/health", async (_request, response) => {
  await pool.query("SELECT 1");
  response.json({ status: "ok" });
});

router.get("/employees", async (_request, response) => {
  const [rows] = await pool.query(
    "SELECT * FROM employees ORDER BY created_at DESC, id DESC",
  );
  response.json(rows);
});

router.post("/employees", async (request, response) => {
  validateEmployee(request.body);
  const data = Object.fromEntries(
    employeeFields.map((field) => [field, request.body[field]]),
  );
  data.phone = data.phone || "";
  data.status = data.status || "Active";
  data.allowances = Number(data.allowances || 0);
  data.deductions = Number(data.deductions || 0);
  data.basic_salary = Number(data.basic_salary);
  const [result] = await pool.execute(
    `INSERT INTO employees (${employeeFields.join(", ")})
     VALUES (${employeeFields.map(() => "?").join(", ")})`,
    employeeFields.map((field) => data[field]),
  );
  const [rows] = await pool.execute("SELECT * FROM employees WHERE id = ?", [
    result.insertId,
  ]);
  response.status(201).json(rows[0]);
});

router.put("/employees/:id", async (request, response) => {
  validateEmployee(request.body);
  const data = Object.fromEntries(
    employeeFields.map((field) => [field, request.body[field]]),
  );
  data.phone = data.phone || "";
  data.status = data.status || "Active";
  data.allowances = Number(data.allowances || 0);
  data.deductions = Number(data.deductions || 0);
  data.basic_salary = Number(data.basic_salary);
  const [result] = await pool.execute(
    `UPDATE employees SET ${employeeFields.map((field) => `${field} = ?`).join(", ")}
     WHERE id = ?`,
    [...employeeFields.map((field) => data[field]), request.params.id],
  );
  if (!result.affectedRows) {
    return response.status(404).json({ error: "Employee not found" });
  }
  const [rows] = await pool.execute("SELECT * FROM employees WHERE id = ?", [
    request.params.id,
  ]);
  response.json(rows[0]);
});

router.delete("/employees/:id", async (request, response) => {
  const [result] = await pool.execute("DELETE FROM employees WHERE id = ?", [
    request.params.id,
  ]);
  if (!result.affectedRows) {
    return response.status(404).json({ error: "Employee not found" });
  }
  response.status(204).end();
});

router.get("/attendance", async (request, response) => {
  const date = request.query.date;
  if (date && !isValidDate(date)) {
    return response.status(400).json({ error: "date must be valid and use YYYY-MM-DD format" });
  }
  const [rows] = await pool.execute(
    `SELECT a.*, e.employee_code, e.first_name, e.last_name, e.department
     FROM attendance a JOIN employees e ON e.id = a.employee_id
     ${date ? "WHERE a.attendance_date = ?" : ""}
     ORDER BY a.attendance_date DESC, e.last_name, e.first_name
     LIMIT 500`,
    date ? [date] : [],
  );
  response.json(rows);
});

router.post("/attendance", async (request, response) => {
  const { employee_id, attendance_date, status, clock_in, clock_out } = request.body;
  if (
    !Number.isInteger(Number(employee_id)) ||
    !isValidDate(attendance_date) ||
    !["Present", "Absent", "Leave"].includes(status)
  ) {
    return response.status(400).json({
      error: "Provide a valid employee, attendance date, and status",
    });
  }
  await pool.execute(
    `INSERT INTO attendance (employee_id, attendance_date, status, clock_in, clock_out)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE status = VALUES(status),
       clock_in = VALUES(clock_in), clock_out = VALUES(clock_out)`,
    [Number(employee_id), attendance_date, status, clock_in || null, clock_out || null],
  );
  response.status(201).json({ message: "Attendance saved" });
});

router.get("/leaves", async (_request, response) => {
  const [rows] = await pool.query(
    `SELECT l.*, e.employee_code, e.first_name, e.last_name, e.department
     FROM leave_requests l JOIN employees e ON e.id = l.employee_id
     ORDER BY l.created_at DESC`,
  );
  response.json(rows);
});

router.post("/leaves", async (request, response) => {
  const { employee_id, leave_type, start_date, end_date, reason } = request.body;
  if (
    !Number.isInteger(Number(employee_id)) ||
    !["Annual", "Sick", "Unpaid"].includes(leave_type) ||
    !isValidDate(start_date) ||
    !isValidDate(end_date) ||
    end_date < start_date ||
    !String(reason || "").trim()
  ) {
    return response.status(400).json({
      error: "Provide a valid employee, leave type, date range, and reason",
    });
  }
  const [result] = await pool.execute(
    `INSERT INTO leave_requests (employee_id, leave_type, start_date, end_date, reason)
     VALUES (?, ?, ?, ?, ?)`,
    [Number(employee_id), leave_type, start_date, end_date, reason.trim()],
  );
  response.status(201).json({ id: result.insertId, status: "Pending" });
});

router.patch("/leaves/:id/status", async (request, response) => {
  const { status } = request.body;
  if (!["Approved", "Rejected"].includes(status)) {
    return response.status(400).json({ error: "status must be Approved or Rejected" });
  }
  const [result] = await pool.execute(
    `UPDATE leave_requests SET status = ?, reviewed_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status = 'Pending'`,
    [status, request.params.id],
  );
  if (!result.affectedRows) {
    return response.status(404).json({ error: "Pending leave request not found" });
  }
  response.json({ id: Number(request.params.id), status });
});

router.get("/payroll", async (request, response) => {
  const period = request.query.period;
  if (!validatePayPeriod(period)) {
    return response.status(400).json({ error: "period must use YYYY-MM format" });
  }
  const [rows] = await pool.execute(
    `SELECT p.*, e.employee_code, e.first_name, e.last_name, e.department,
            e.position, e.email
     FROM payrolls p JOIN employees e ON e.id = p.employee_id
     WHERE p.pay_period = ? ORDER BY e.last_name, e.first_name`,
    [period],
  );
  response.json(rows);
});

router.post("/payroll/generate", async (request, response) => {
  const { period } = request.body;
  if (!validatePayPeriod(period)) {
    return response.status(400).json({ error: "period must use YYYY-MM format" });
  }
  response.json(await generatePayroll(period));
});

router.get("/payslips/:id", async (request, response) => {
  const [rows] = await pool.execute(
    `SELECT p.*, e.employee_code, e.first_name, e.last_name, e.email, e.phone,
            e.department, e.position, e.join_date
     FROM payrolls p JOIN employees e ON e.id = p.employee_id
     WHERE p.id = ?`,
    [request.params.id],
  );
  if (!rows.length) {
    return response.status(404).json({ error: "Payslip not found" });
  }
  response.json(rows[0]);
});
