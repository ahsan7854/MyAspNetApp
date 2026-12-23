import assert from "node:assert/strict";
import test from "node:test";
import { calculateNetPay } from "./payroll.js";

test("calculates monthly take-home pay after unpaid weekdays", () => {
  assert.deepEqual(
    calculateNetPay({
      basicSalary: 3000,
      allowances: 200,
      deductions: 100,
      absentDays: 2,
      workingDays: 20,
    }),
    { unpaidLeaveDeduction: 300, netSalary: 2800 },
  );
});

test("does not deduct absences when the month has no working days", () => {
  assert.deepEqual(
    calculateNetPay({
      basicSalary: 1000,
      allowances: 0,
      deductions: 0,
      absentDays: 1,
      workingDays: 0,
    }),
    { unpaidLeaveDeduction: 0, netSalary: 1000 },
  );
});

test("floors take-home pay at zero when deductions exceed pay", () => {
  assert.deepEqual(
    calculateNetPay({
      basicSalary: 100,
      allowances: 0,
      deductions: 200,
      absentDays: 0,
      workingDays: 20,
    }),
    { unpaidLeaveDeduction: 0, netSalary: 0 },
  );
});
