import { pool } from "./db.js";

function isWeekday(date) {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
}

function weekdaysBetween(start, end) {
  const days = [];
  const current = new Date(`${start}T00:00:00.000Z`);
  const last = new Date(`${end}T00:00:00.000Z`);
  while (current <= last) {
    if (isWeekday(current)) days.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return days;
}

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function calculateNetPay({
  basicSalary,
  allowances,
  deductions,
  absentDays,
  workingDays,
}) {
  const unpaidLeaveDeduction =
    workingDays === 0
      ? 0
      : roundMoney((basicSalary / workingDays) * absentDays);
  return {
    unpaidLeaveDeduction,
    netSalary: roundMoney(
      Math.max(0, basicSalary + allowances - deductions - unpaidLeaveDeduction),
    ),
  };
}

export async function generatePayroll(payPeriod) {
  const [employees] = await pool.execute(
    "SELECT * FROM employees WHERE status = 'Active' ORDER BY last_name, first_name",
  );
  const [attendance] = await pool.execute(
    `SELECT employee_id, DATE_FORMAT(attendance_date, '%Y-%m-%d') AS day
     FROM attendance
     WHERE status = 'Absent' AND DATE_FORMAT(attendance_date, '%Y-%m') = ?`,
    [payPeriod],
  );
  const [unpaidLeaves] = await pool.execute(
    `SELECT employee_id,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date
     FROM leave_requests
     WHERE leave_type = 'Unpaid' AND status = 'Approved'
       AND start_date <= LAST_DAY(CONCAT(?, '-01'))
       AND end_date >= CONCAT(?, '-01')`,
    [payPeriod, payPeriod],
  );

  const [year, month] = payPeriod.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const periodStart = `${payPeriod}-01`;
  const periodEnd = `${payPeriod}-${String(daysInMonth).padStart(2, "0")}`;
  const workingDays = weekdaysBetween(periodStart, periodEnd).length;
  const absenceByEmployee = new Map();

  for (const record of attendance) {
    const day = new Date(`${record.day}T00:00:00.000Z`);
    if (isWeekday(day)) {
      const days = absenceByEmployee.get(record.employee_id) || new Set();
      days.add(record.day);
      absenceByEmployee.set(record.employee_id, days);
    }
  }
  for (const leave of unpaidLeaves) {
    const start = leave.start_date < periodStart ? periodStart : leave.start_date;
    const end = leave.end_date > periodEnd ? periodEnd : leave.end_date;
    const days = absenceByEmployee.get(leave.employee_id) || new Set();
    weekdaysBetween(start, end).forEach((day) => days.add(day));
    absenceByEmployee.set(leave.employee_id, days);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    for (const employee of employees) {
      const absentDays = Math.min(
        workingDays,
        absenceByEmployee.get(employee.id)?.size || 0,
      );
      const basicSalary = Number(employee.basic_salary);
      const allowances = Number(employee.allowances);
      const deductions = Number(employee.deductions);
      const { unpaidLeaveDeduction, netSalary } = calculateNetPay({
        basicSalary,
        allowances,
        deductions,
        absentDays,
        workingDays,
      });

      await connection.execute(
        `INSERT INTO payrolls
          (employee_id, pay_period, basic_salary, allowances, deductions,
           unpaid_leave_deduction, net_salary, working_days, unpaid_days)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          basic_salary = VALUES(basic_salary),
          allowances = VALUES(allowances),
          deductions = VALUES(deductions),
          unpaid_leave_deduction = VALUES(unpaid_leave_deduction),
          net_salary = VALUES(net_salary),
          working_days = VALUES(working_days),
          unpaid_days = VALUES(unpaid_days),
          generated_at = CURRENT_TIMESTAMP`,
        [
          employee.id,
          payPeriod,
          basicSalary,
          allowances,
          deductions,
          unpaidLeaveDeduction,
          netSalary,
          workingDays,
          absentDays,
        ],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const [payrolls] = await pool.execute(
    `SELECT p.*, e.employee_code, e.first_name, e.last_name, e.department,
            e.position, e.email
     FROM payrolls p JOIN employees e ON e.id = p.employee_id
     WHERE p.pay_period = ? ORDER BY e.last_name, e.first_name`,
    [payPeriod],
  );
  return payrolls;
}
