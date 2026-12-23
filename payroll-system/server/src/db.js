import mysql from "mysql2/promise";

export const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "payroll_management",
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,
});

export async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS employees (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_code VARCHAR(30) NOT NULL UNIQUE,
      first_name VARCHAR(80) NOT NULL,
      last_name VARCHAR(80) NOT NULL,
      email VARCHAR(190) NOT NULL UNIQUE,
      phone VARCHAR(40) NOT NULL DEFAULT '',
      department VARCHAR(100) NOT NULL,
      position VARCHAR(100) NOT NULL,
      join_date DATE NOT NULL,
      status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
      basic_salary DECIMAL(12, 2) NOT NULL,
      allowances DECIMAL(12, 2) NOT NULL DEFAULT 0,
      deductions DECIMAL(12, 2) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS attendance (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT NOT NULL,
      attendance_date DATE NOT NULL,
      status ENUM('Present', 'Absent', 'Leave') NOT NULL,
      clock_in TIME NULL,
      clock_out TIME NULL,
      UNIQUE KEY employee_attendance_date (employee_id, attendance_date),
      CONSTRAINT attendance_employee_fk FOREIGN KEY (employee_id)
        REFERENCES employees(id) ON DELETE CASCADE
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS leave_requests (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT NOT NULL,
      leave_type ENUM('Annual', 'Sick', 'Unpaid') NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      reason VARCHAR(500) NOT NULL,
      status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
      reviewed_at TIMESTAMP NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT leave_employee_fk FOREIGN KEY (employee_id)
        REFERENCES employees(id) ON DELETE CASCADE
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS payrolls (
      id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
      employee_id INT NOT NULL,
      pay_period CHAR(7) NOT NULL,
      basic_salary DECIMAL(12, 2) NOT NULL,
      allowances DECIMAL(12, 2) NOT NULL,
      deductions DECIMAL(12, 2) NOT NULL,
      unpaid_leave_deduction DECIMAL(12, 2) NOT NULL,
      net_salary DECIMAL(12, 2) NOT NULL,
      working_days INT NOT NULL,
      unpaid_days INT NOT NULL,
      generated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY employee_pay_period (employee_id, pay_period),
      CONSTRAINT payroll_employee_fk FOREIGN KEY (employee_id)
        REFERENCES employees(id) ON DELETE CASCADE
    )
  `);
}
