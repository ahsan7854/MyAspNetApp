import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  BadgeDollarSign,
  Banknote,
  Bell,
  BriefcaseBusiness,
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  FileClock,
  FileText,
  LayoutDashboard,
  Menu,
  MoreHorizontal,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { api, currentDate, currentPeriod, dateLabel, money } from "./api.js";

const navigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, group: "WORKSPACE" },
  { id: "employees", label: "Employees", icon: Users, group: "WORKSPACE" },
  { id: "attendance", label: "Attendance", icon: CalendarCheck2, group: "WORKSPACE" },
  { id: "leaves", label: "Leave management", icon: FileClock, group: "WORKSPACE" },
  { id: "payroll", label: "Payroll", icon: Wallet, group: "PAY & BENEFITS" },
];

const emptyEmployee = {
  employee_code: "",
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  department: "",
  position: "",
  join_date: currentDate(),
  status: "Active",
  basic_salary: "",
  allowances: "0",
  deductions: "0",
};

function initials(employee) {
  return `${employee.first_name?.[0] || ""}${employee.last_name?.[0] || ""}`.toUpperCase();
}

function Avatar({ employee, small = false }) {
  const colors = ["lavender", "mint", "peach", "sky", "rose", "lemon"];
  const color = colors[(Number(employee.id) || 0) % colors.length];
  return <span className={`avatar ${color}${small ? " avatar-small" : ""}`}>{initials(employee)}</span>;
}

function Status({ children }) {
  const tone = String(children).toLowerCase();
  return <span className={`status status-${tone}`}>{children}</span>;
}

function PanelHeader({ eyebrow, title, subtitle, action }) {
  return (
    <div className="panel-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function App() {
  const [page, setPage] = useState("overview");
  const [employees, setEmployees] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [payrolls, setPayrolls] = useState([]);
  const [period, setPeriod] = useState(currentPeriod());
  const [attendanceDate, setAttendanceDate] = useState(currentDate());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [employeeModal, setEmployeeModal] = useState(null);
  const [leaveModal, setLeaveModal] = useState(false);
  const [payslip, setPayslip] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const [employeeRows, leaveRows] = await Promise.all([
        api("/employees"),
        api("/leaves"),
      ]);
      const [attendanceRows, payrollRows] = await Promise.all([
        api(`/attendance?date=${attendanceDate}`),
        api(`/payroll?period=${period}`),
      ]);
      setEmployees(employeeRows);
      setLeaves(leaveRows);
      setAttendance(attendanceRows);
      setPayrolls(payrollRows);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [attendanceDate, period]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const activeEmployees = employees.filter((employee) => employee.status === "Active");
  const pendingLeaves = leaves.filter((leave) => leave.status === "Pending");
  const presentToday = attendance.filter((row) => row.status === "Present").length;
  const monthlyPayroll = payrolls.reduce((sum, row) => sum + Number(row.net_salary), 0);
  const filteredEmployees = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return employees;
    return employees.filter((employee) =>
      [
        employee.first_name,
        employee.last_name,
        employee.employee_code,
        employee.department,
        employee.position,
      ].some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [employees, query]);

  async function runAction(action, successMessage) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      await refresh();
      setNotice(successMessage);
      return true;
    } catch (actionError) {
      setError(actionError.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function navigate(nextPage) {
    setPage(nextPage);
    setMobileNavOpen(false);
    setQuery("");
  }

  async function saveEmployee(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form.entries());
    const editing = employeeModal?.id;
    const succeeded = await runAction(
      () => api(editing ? `/employees/${editing}` : "/employees", {
        method: editing ? "PUT" : "POST",
        body: data,
      }),
      editing ? "Employee details updated." : "Employee added successfully.",
    );
    if (succeeded) setEmployeeModal(null);
  }

  async function deleteEmployee(employee) {
    if (!window.confirm(`Delete ${employee.first_name} ${employee.last_name}? Related attendance, leave, and payroll records will also be removed.`)) return;
    await runAction(
      () => api(`/employees/${employee.id}`, { method: "DELETE" }),
      "Employee deleted.",
    );
  }

  async function saveAttendance(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const data = Object.fromEntries(form.entries());
    data.employee_id = Number(data.employee_id);
    const succeeded = await runAction(
      () => api("/attendance", { method: "POST", body: data }),
      "Attendance record saved.",
    );
    if (succeeded) formElement.reset();
  }

  async function saveLeave(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form.entries());
    data.employee_id = Number(data.employee_id);
    const succeeded = await runAction(
      () => api("/leaves", { method: "POST", body: data }),
      "Leave request submitted.",
    );
    if (succeeded) setLeaveModal(false);
  }

  async function reviewLeave(id, status) {
    await runAction(
      () => api(`/leaves/${id}/status`, { method: "PATCH", body: { status } }),
      `Leave request ${status.toLowerCase()}.`,
    );
  }

  async function generatePayrollForPeriod() {
    await runAction(
      () => api("/payroll/generate", { method: "POST", body: { period } }),
      `Payroll for ${period} calculated.`,
    );
  }

  async function showPayslip(id) {
    setError("");
    try {
      setPayslip(await api(`/payslips/${id}`));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const activeLink = navigation.find((item) => item.id === page);
  const pageTitle = activeLink?.label || "Overview";
  const pageSubtitle = {
    overview: "Here’s what’s happening with your team today.",
    employees: "Manage your people and their compensation.",
    attendance: "Keep track of your team's time and attendance.",
    leaves: "Review, approve, and manage time-off requests.",
    payroll: "Calculate monthly pay and generate employee payslips.",
  }[page];

  return (
    <div className="app-shell">
      <aside className={`sidebar${mobileNavOpen ? " sidebar-open" : ""}`}>
        <div className="brand">
          <span className="brand-mark"><Sparkles size={19} strokeWidth={2.5} /></span>
          <span>payday<span className="brand-period">.</span></span>
          <button className="icon-button sidebar-close" aria-label="Close menu" onClick={() => setMobileNavOpen(false)}><X size={18} /></button>
        </div>
        <div className="company-switcher">
          <div className="company-logo">N</div>
          <div className="company-copy"><strong>Northstar Studio</strong><span>Business workspace</span></div>
          <ChevronDown size={15} className="muted-icon" />
        </div>
        <nav className="side-nav" aria-label="Main navigation">
          {["WORKSPACE", "PAY & BENEFITS"].map((group) => (
            <div className="nav-group" key={group}>
              <div className="nav-label">{group}</div>
              {navigation.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.id} className={`nav-item${page === item.id ? " nav-active" : ""}`} onClick={() => navigate(item.id)}>
                    <Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>
                    {item.id === "leaves" && pendingLeaves.length > 0 && <span className="nav-count">{pendingLeaves.length}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><CircleHelp size={17} /></div>
            <div><strong>Need a hand?</strong><span>Visit our help center</span></div>
            <ChevronRight size={15} />
          </div>
          <div className="profile">
            <div className="profile-avatar">AM</div>
            <div className="profile-copy"><strong>Alex Morgan</strong><span>Administrator</span></div>
            <MoreHorizontal size={18} className="muted-icon" />
          </div>
        </div>
      </aside>

      {mobileNavOpen && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMobileNavOpen(true)}><Menu size={19} /></button>
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <div className="today-label"><CalendarDays size={15} />{dateLabel(currentDate())}</div>
            <button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} />{pendingLeaves.length > 0 && <i />}</button>
            <div className="topbar-divider" />
            <button className="top-profile" aria-label="User profile"><span>AM</span><ChevronDown size={14} /></button>
          </div>
        </header>

        <div className="content">
          <div className="page-heading">
            <div><h1>{pageTitle}</h1><p>{pageSubtitle}</p></div>
            {page === "employees" && <button className="button button-primary" onClick={() => setEmployeeModal({ ...emptyEmployee })}><Plus size={17} /> Add employee</button>}
            {page === "leaves" && <button className="button button-primary" onClick={() => setLeaveModal(true)}><Plus size={17} /> New request</button>}
            {page === "payroll" && <button className="button button-primary" disabled={busy || activeEmployees.length === 0} onClick={generatePayrollForPeriod}><Sparkles size={16} /> Run payroll</button>}
          </div>

          {error && <div className="alert alert-error" role="alert"><XCircle size={18} />{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
          {notice && <div className="alert alert-success" role="status"><Check size={18} />{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message"><X size={16} /></button></div>}
          {loading ? <div className="loading-state"><span className="spinner" /> Loading your workspace…</div> : (
            <>
              {page === "overview" && <Overview
                employees={activeEmployees}
                presentToday={presentToday}
                payrolls={payrolls}
                monthlyPayroll={monthlyPayroll}
                pendingLeaves={pendingLeaves}
                setPage={navigate}
                onReview={reviewLeave}
                busy={busy}
              />}
              {page === "employees" && <EmployeesPage
                employees={filteredEmployees}
                query={query}
                setQuery={setQuery}
                onAdd={() => setEmployeeModal({ ...emptyEmployee })}
                onEdit={(employee) => setEmployeeModal({ ...employee })}
                onDelete={deleteEmployee}
              />}
              {page === "attendance" && <AttendancePage
                employees={activeEmployees}
                rows={attendance}
                selectedDate={attendanceDate}
                setSelectedDate={setAttendanceDate}
                onSubmit={saveAttendance}
                busy={busy}
              />}
              {page === "leaves" && <LeavesPage
                leaves={leaves}
                onNew={() => setLeaveModal(true)}
                onReview={reviewLeave}
                busy={busy}
              />}
              {page === "payroll" && <PayrollPage
                period={period}
                setPeriod={setPeriod}
                rows={payrolls}
                onPayslip={showPayslip}
                busy={busy}
                hasEmployees={activeEmployees.length > 0}
                onGenerate={generatePayrollForPeriod}
              />}
            </>
          )}
        </div>
        <footer className="footer"><span>© {new Date().getFullYear()} Payday. Made for people, not paperwork.</span><span><ShieldCheck size={14} /> Your data stays secure</span></footer>
      </main>

      {employeeModal && <EmployeeModal
        employee={employeeModal}
        onClose={() => setEmployeeModal(null)}
        onSubmit={saveEmployee}
        busy={busy}
      />}
      {leaveModal && <LeaveModal
        employees={activeEmployees}
        onClose={() => setLeaveModal(false)}
        onSubmit={saveLeave}
        busy={busy}
      />}
      {payslip && <PayslipModal payslip={payslip} onClose={() => setPayslip(null)} />}
    </div>
  );
}

function Overview({ employees, presentToday, payrolls, monthlyPayroll, pendingLeaves, setPage, onReview, busy }) {
  const attendanceRate = employees.length ? Math.round((presentToday / employees.length) * 100) : 0;
  const latestEmployees = [...employees].sort((a, b) => b.id - a.id).slice(0, 5);
  return (
    <>
      <section className="welcome-banner">
        <div className="welcome-copy"><span className="welcome-chip"><Sparkles size={13} /> YOUR PEOPLE, IN SYNC</span><h2>Good morning, Alex <span>✳</span></h2><p>A little overview of your people and payroll, all in one place.</p><button className="welcome-link" onClick={() => setPage("employees")}>Explore your team <ArrowUpRight size={15} /></button></div>
        <div className="welcome-art" aria-hidden="true"><div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" /><div className="art-orbit orbit-three" /><div className="art-sun" /><div className="art-star star-one">✳</div><div className="art-star star-two">✦</div><div className="art-star star-three">✧</div><div className="art-dot dot-one" /><div className="art-dot dot-two" /></div>
      </section>

      <div className="section-row"><div><h2 className="section-title">Your workspace at a glance</h2><p className="section-subtitle">A snapshot of the things that matter.</p></div><span className="updated-label"><span className="live-dot" /> Updated just now</span></div>
      <section className="stats-grid">
        <StatCard label="Active employees" value={employees.length} icon={Users} tint="purple" meta={<><ArrowUpRight size={14} /> Your team</>} onClick={() => setPage("employees")} />
        <StatCard label="Present today" value={`${presentToday} / ${employees.length}`} icon={CalendarCheck2} tint="green" meta={<><span className="stat-dot green-dot" /> {attendanceRate}% attendance</>} onClick={() => setPage("attendance")} />
        <StatCard label="Payroll this month" value={money(monthlyPayroll)} icon={Banknote} tint="orange" meta={<><span className="stat-dot orange-dot" /> {payrolls.length ? `${payrolls.length} payslips ready` : "Not run yet"}</>} onClick={() => setPage("payroll")} />
        <StatCard label="Leave requests" value={pendingLeaves.length} icon={Clock3} tint="blue" meta={<><span className="stat-dot blue-dot" /> Waiting for review</>} onClick={() => setPage("leaves")} />
      </section>

      <section className="overview-grid">
        <div className="panel team-panel">
          <PanelHeader eyebrow="THE PEOPLE BEHIND THE WORK" title="Your team" subtitle="A quick look at your active employees." action={<button className="text-button" onClick={() => setPage("employees")}>View all <ArrowUpRight size={14} /></button>} />
          {latestEmployees.length ? <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>DEPARTMENT</th><th>STATUS</th><th>MONTHLY SALARY</th></tr></thead><tbody>{latestEmployees.map((employee) => <tr key={employee.id}><td><div className="employee-cell"><Avatar employee={employee} small /><div><strong>{employee.first_name} {employee.last_name}</strong><span>{employee.employee_code}</span></div></div></td><td>{employee.department}</td><td><Status>{employee.status}</Status></td><td className="amount-cell">{money(employee.basic_salary)}</td></tr>)}</tbody></table></div> : <EmptyState title="Your team starts here" description="Add your first employee to bring your workspace to life." action={<button className="button button-primary button-small" onClick={() => setPage("employees")}><Plus size={15} /> Add an employee</button>} />}
          <div className="table-footer"><span>Showing {latestEmployees.length} of {employees.length} team members</span><button className="pagination-button" onClick={() => setPage("employees")}><ChevronRight size={15} /></button></div>
        </div>
        <div className="panel requests-panel">
          <PanelHeader eyebrow="TIME AWAY" title="Leave requests" subtitle="A little time off goes a long way." action={<button className="text-button" onClick={() => setPage("leaves")}>See all <ArrowUpRight size={14} /></button>} />
          {pendingLeaves.length ? <div className="request-list">{pendingLeaves.slice(0, 4).map((leave) => <div className="request-item" key={leave.id}><div className="request-avatar">{leave.first_name?.[0]}{leave.last_name?.[0]}</div><div className="request-info"><strong>{leave.first_name} {leave.last_name}</strong><span>{leave.leave_type} · {dateLabel(leave.start_date)} – {dateLabel(leave.end_date)}</span></div><div className="request-actions"><button disabled={busy} aria-label="Approve leave" title="Approve" className="round-action action-approve" onClick={() => onReview(leave.id, "Approved")}><Check size={15} /></button><button disabled={busy} aria-label="Reject leave" title="Reject" className="round-action action-reject" onClick={() => onReview(leave.id, "Rejected")}><X size={15} /></button></div></div>)}</div> : <EmptyState title="All caught up" description="No leave requests are waiting for your review." icon={CalendarCheck2} />}
          <button className="request-footer" onClick={() => setPage("leaves")}>Manage leave requests <ArrowUpRight size={14} /></button>
        </div>
      </section>
      <section className="tip-banner"><div className="tip-icon"><BadgeDollarSign size={20} /></div><div><strong>Payroll, without the busywork.</strong><span>Run payroll to calculate monthly salaries, account for unpaid absences, and create payslips.</span></div><button className="button button-dark" onClick={() => setPage("payroll")}>Go to payroll <ChevronRight size={15} /></button></section>
    </>
  );
}

function StatCard({ label, value, icon: Icon, tint, meta, onClick }) {
  return <button className="stat-card" onClick={onClick}><div className="stat-top"><span>{label}</span><span className={`stat-icon ${tint}`}><Icon size={18} strokeWidth={1.9} /></span></div><div className="stat-value">{value}</div><div className="stat-meta">{meta}</div></button>;
}

function EmployeesPage({ employees, query, setQuery, onAdd, onEdit, onDelete }) {
  return <section className="panel list-panel">
    <PanelHeader eyebrow="PEOPLE DIRECTORY" title="All employees" subtitle={`${employees.length} employee${employees.length === 1 ? "" : "s"} in your directory.`} action={<button className="button button-primary" onClick={onAdd}><Plus size={16} /> Add employee</button>} />
    <div className="toolbar"><label className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employees..." /></label><span className="toolbar-hint"><Users size={15} /> Employee directory</span></div>
    {employees.length ? <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>ROLE</th><th>DEPARTMENT</th><th>JOINED</th><th>STATUS</th><th>MONTHLY SALARY</th><th></th></tr></thead><tbody>{employees.map((employee) => <tr key={employee.id}><td><div className="employee-cell"><Avatar employee={employee} small /><div><strong>{employee.first_name} {employee.last_name}</strong><span>{employee.email}</span></div></div></td><td>{employee.position}</td><td>{employee.department}</td><td>{dateLabel(employee.join_date)}</td><td><Status>{employee.status}</Status></td><td className="amount-cell">{money(employee.basic_salary)}</td><td><div className="row-actions"><button aria-label={`Edit ${employee.first_name}`} onClick={() => onEdit(employee)}><Settings2 size={15} /></button><button aria-label={`Delete ${employee.first_name}`} onClick={() => onDelete(employee)}><X size={15} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState title={query ? "No matching employees" : "No employees yet"} description={query ? "Try another name, role, or department." : "Add your first employee to start managing your team."} action={!query && <button className="button button-primary button-small" onClick={onAdd}><Plus size={15} /> Add employee</button>} />}
    <div className="table-footer"><span>{employees.length} employee{employees.length === 1 ? "" : "s"}</span></div>
  </section>;
}

function AttendancePage({ employees, rows, selectedDate, setSelectedDate, onSubmit, busy }) {
  return <div className="stacked-panels">
    <section className="panel">
      <PanelHeader eyebrow="DAILY TIMEKEEPING" title="Record attendance" subtitle="Add or update an employee's status for a specific day." action={<label className="date-picker"><CalendarDays size={16} /><input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} /></label>} />
      {employees.length ? <form className="inline-form attendance-form" onSubmit={onSubmit}>
        <label>Employee<select name="employee_id" required defaultValue=""><option value="" disabled>Select employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name} · {employee.employee_code}</option>)}</select></label>
        <label>Status<select name="status" defaultValue="Present"><option>Present</option><option>Absent</option><option>Leave</option></select></label>
        <input type="hidden" name="attendance_date" value={selectedDate} />
        <label>Clock in<input type="time" name="clock_in" /></label>
        <label>Clock out<input type="time" name="clock_out" /></label>
        <button className="button button-primary" disabled={busy} type="submit"><Check size={16} /> Save record</button>
      </form> : <EmptyState title="Add your team first" description="Employee records are needed before you can record attendance." />}
    </section>
    <section className="panel list-panel"><PanelHeader eyebrow="DAILY LOG" title={`Attendance · ${dateLabel(selectedDate)}`} subtitle={`${rows.length} record${rows.length === 1 ? "" : "s"} recorded for this day.`} />
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>DEPARTMENT</th><th>DATE</th><th>CLOCK IN</th><th>CLOCK OUT</th><th>STATUS</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><div className="employee-cell"><Avatar employee={row} small /><div><strong>{row.first_name} {row.last_name}</strong><span>{row.employee_code}</span></div></div></td><td>{row.department}</td><td>{dateLabel(row.attendance_date)}</td><td>{row.clock_in?.slice(0, 5) || "—"}</td><td>{row.clock_out?.slice(0, 5) || "—"}</td><td><Status>{row.status}</Status></td></tr>)}</tbody></table></div> : <EmptyState title="No attendance yet" description="Use the form above to record a team member's attendance." />}
    </section>
  </div>;
}

function LeavesPage({ leaves, onNew, onReview, busy }) {
  return <section className="panel list-panel">
    <PanelHeader eyebrow="TIME AWAY" title="Leave requests" subtitle="Requests are reviewed here. Approved unpaid leave is deducted from monthly pay." action={<button className="button button-primary" onClick={onNew}><Plus size={16} /> New request</button>} />
    <div className="toolbar"><div className="toolbar-hint"><Clock3 size={15} /> {leaves.filter((leave) => leave.status === "Pending").length} pending review</div><div className="leave-legend"><span><i className="legend-dot annual" /> Annual</span><span><i className="legend-dot sick" /> Sick</span><span><i className="legend-dot unpaid" /> Unpaid</span></div></div>
    {leaves.length ? <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>TYPE</th><th>DATES</th><th>REASON</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{leaves.map((leave) => <tr key={leave.id}><td><div className="employee-cell"><Avatar employee={leave} small /><div><strong>{leave.first_name} {leave.last_name}</strong><span>{leave.employee_code} · {leave.department}</span></div></div></td><td><span className={`leave-type type-${leave.leave_type.toLowerCase()}`}>{leave.leave_type}</span></td><td>{dateLabel(leave.start_date)}<span className="date-to"> to </span>{dateLabel(leave.end_date)}</td><td className="reason-cell" title={leave.reason}>{leave.reason}</td><td><Status>{leave.status}</Status></td><td>{leave.status === "Pending" ? <div className="decision-actions"><button disabled={busy} className="text-approve" onClick={() => onReview(leave.id, "Approved")}><Check size={14} /> Approve</button><button disabled={busy} className="text-reject" onClick={() => onReview(leave.id, "Rejected")}><X size={14} /> Reject</button></div> : <span className="muted-text">{leave.reviewed_at ? "Reviewed" : "—"}</span>}</td></tr>)}</tbody></table></div> : <EmptyState title="No leave requests" description="New employee leave requests will appear here." action={<button className="button button-primary button-small" onClick={onNew}><Plus size={15} /> Create request</button>} />}
    <div className="table-footer"><span>{leaves.length} request{leaves.length === 1 ? "" : "s"}</span></div>
  </section>;
}

function PayrollPage({ period, setPeriod, rows, onPayslip, busy, hasEmployees, onGenerate }) {
  const total = rows.reduce((sum, row) => sum + Number(row.net_salary), 0);
  return <div className="stacked-panels">
    <section className="payroll-banner"><div className="payroll-banner-icon"><Wallet size={22} /></div><div className="payroll-banner-copy"><span className="eyebrow">MONTHLY PAY RUN</span><h2>Take care of payday.</h2><p>Calculate salaries, account for unpaid days, and prepare payslips in a few clicks.</p></div><div className="payroll-controls"><label className="period-control"><CalendarDays size={16} /><input aria-label="Pay period" type="month" value={period} onChange={(event) => setPeriod(event.target.value)} /></label><button className="button button-dark" disabled={busy || !hasEmployees} onClick={onGenerate}><Sparkles size={16} /> {busy ? "Calculating…" : rows.length ? "Recalculate payroll" : "Run payroll"}</button></div></section>
    <section className="pay-summary"><div><span>PAY PERIOD</span><strong>{new Date(`${period}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</strong></div><div><span>EMPLOYEES PAID</span><strong>{rows.length}</strong></div><div><span>TOTAL TAKE-HOME</span><strong>{money(total)}</strong></div><div><span>STATUS</span><strong className={rows.length ? "summary-ready" : "summary-draft"}><i /> {rows.length ? "Calculated" : "Not run"}</strong></div></section>
    <section className="panel list-panel"><PanelHeader eyebrow="SALARY BREAKDOWN" title="Payroll register" subtitle={rows.length ? `${rows.length} payslip${rows.length === 1 ? "" : "s"} prepared for ${period}.` : "Run payroll to calculate salaries for active employees."} />
      {rows.length ? <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>BASIC</th><th>ALLOWANCES</th><th>DEDUCTIONS</th><th>UNPAID LEAVE</th><th>NET PAY</th><th>PAYSLIP</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><div className="employee-cell"><Avatar employee={row} small /><div><strong>{row.first_name} {row.last_name}</strong><span>{row.employee_code} · {row.department}</span></div></div></td><td>{money(row.basic_salary)}</td><td className="positive-money">{money(row.allowances)}</td><td className="negative-money">{money(row.deductions)}</td><td className="negative-money">{money(row.unpaid_leave_deduction)}</td><td className="amount-cell net-amount">{money(row.net_salary)}</td><td><button className="payslip-button" onClick={() => onPayslip(row.id)}><FileText size={15} /> View</button></td></tr>)}</tbody></table></div> : <EmptyState title={hasEmployees ? "Payroll hasn't been run yet" : "No active employees"} description={hasEmployees ? "Choose a month and run payroll to generate a salary breakdown and payslips." : "Add an active employee before running payroll."} action={hasEmployees && <button className="button button-primary button-small" disabled={busy} onClick={onGenerate}><Sparkles size={15} /> Run payroll</button>} />}
      <div className="table-footer"><span>{rows.length} payslip{rows.length === 1 ? "" : "s"}</span><span>USD · {period}</span></div>
    </section>
    <div className="calculation-note"><div className="note-icon"><CircleHelp size={17} /></div><p><strong>How payroll is calculated</strong><br />Net pay = basic salary + allowances − fixed deductions − unpaid leave deduction. Unpaid days include weekday absences and approved unpaid leave, counted once per day. The per-day rate uses the month's weekdays.</p></div>
  </div>;
}

function EmptyState({ title, description, action, icon: Icon = BriefcaseBusiness }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={22} /></div><strong>{title}</strong><p>{description}</p>{action}</div>;
}

function Modal({ title, subtitle, onClose, children, wide = false }) {
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><section className={`modal${wide ? " modal-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><h2 id="modal-title">{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>{children}</section></div>;
}

function EmployeeModal({ employee, onClose, onSubmit, busy }) {
  const editing = Boolean(employee.id);
  return <Modal title={editing ? "Edit employee" : "Add an employee"} subtitle="A few details to get your people set up." onClose={onClose} wide>
    <form className="modal-form" onSubmit={onSubmit}>
      <div className="form-section-label">PERSONAL DETAILS</div>
      <div className="form-grid">
        <label>First name<input required name="first_name" defaultValue={employee.first_name} placeholder="e.g. Jamie" /></label>
        <label>Last name<input required name="last_name" defaultValue={employee.last_name} placeholder="e.g. Chen" /></label>
        <label>Email address<input required type="email" name="email" defaultValue={employee.email} placeholder="jamie@company.com" /></label>
        <label>Phone number<input name="phone" defaultValue={employee.phone} placeholder="+1 (555) 000-0000" /></label>
      </div>
      <div className="form-section-label">WORK DETAILS</div>
      <div className="form-grid">
        <label>Employee ID<input required name="employee_code" defaultValue={employee.employee_code} placeholder="e.g. NS-104" /></label>
        <label>Department<input required name="department" defaultValue={employee.department} placeholder="e.g. Design" /></label>
        <label>Job title<input required name="position" defaultValue={employee.position} placeholder="e.g. Product designer" /></label>
        <label>Start date<input required type="date" name="join_date" defaultValue={String(employee.join_date || currentDate()).slice(0, 10)} /></label>
        {editing && <label>Status<select name="status" defaultValue={employee.status}><option>Active</option><option>Inactive</option></select></label>}
      </div>
      <div className="form-section-label">COMPENSATION <span>Monthly amounts in USD</span></div>
      <div className="form-grid form-grid-three">
        <label>Basic salary<input required min="0" step="0.01" type="number" name="basic_salary" defaultValue={employee.basic_salary} placeholder="0.00" /></label>
        <label>Allowances<input min="0" step="0.01" type="number" name="allowances" defaultValue={employee.allowances || 0} /></label>
        <label>Fixed deductions<input min="0" step="0.01" type="number" name="deductions" defaultValue={employee.deductions || 0} /></label>
      </div>
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy} type="submit">{busy ? "Saving…" : editing ? "Save changes" : "Add employee"}</button></div>
    </form>
  </Modal>;
}

function LeaveModal({ employees, onClose, onSubmit, busy }) {
  return <Modal title="New leave request" subtitle="Create a request for an employee." onClose={onClose}>
    {employees.length ? <form className="modal-form" onSubmit={onSubmit}>
      <label>Employee<select name="employee_id" required defaultValue=""><option value="" disabled>Select employee</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>)}</select></label>
      <label>Leave type<select name="leave_type" defaultValue="Annual"><option>Annual</option><option>Sick</option><option>Unpaid</option></select></label>
      <div className="form-grid"><label>Start date<input required type="date" name="start_date" defaultValue={currentDate()} /></label><label>End date<input required type="date" name="end_date" defaultValue={currentDate()} /></label></div>
      <label>Reason<textarea required name="reason" rows="3" maxLength="500" placeholder="Add a short reason..." /></label>
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy} type="submit">{busy ? "Submitting…" : "Submit request"}</button></div>
    </form> : <><EmptyState title="No active employees" description="Add an active employee before creating a leave request." /><div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Close</button></div></>}
  </Modal>;
}

function PayslipModal({ payslip, onClose }) {
  return <Modal title="Payslip" subtitle={`${payslip.first_name} ${payslip.last_name} · ${payslip.pay_period}`} onClose={onClose} wide>
    <div className="payslip-print-area">
      <div className="payslip-brand"><span className="brand-mark"><Sparkles size={16} /></span><strong>payday<span className="brand-period">.</span></strong><span>PAYSLIP</span></div>
      <div className="payslip-employee"><div><span>EMPLOYEE</span><strong>{payslip.first_name} {payslip.last_name}</strong><small>{payslip.employee_code} · {payslip.position}</small></div><div><span>PAY PERIOD</span><strong>{new Date(`${payslip.pay_period}-01T00:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}</strong><small>{payslip.department}</small></div></div>
      <div className="payslip-lines"><div><span>Basic salary</span><strong>{money(payslip.basic_salary)}</strong></div><div><span>Allowances</span><strong className="positive-money">+ {money(payslip.allowances)}</strong></div><div><span>Fixed deductions</span><strong className="negative-money">− {money(payslip.deductions)}</strong></div><div><span>Unpaid leave <small>({payslip.unpaid_days} of {payslip.working_days} working days)</small></span><strong className="negative-money">− {money(payslip.unpaid_leave_deduction)}</strong></div></div>
      <div className="payslip-total"><span>NET PAY</span><strong>{money(payslip.net_salary)}</strong></div>
      <div className="payslip-footnote">Generated on {dateLabel(payslip.generated_at)} · Northstar Studio</div>
    </div>
    <div className="modal-actions payslip-actions"><button className="button button-secondary" onClick={onClose}>Close</button><button className="button button-primary" onClick={() => window.print()}><Download size={16} /> Print / save as PDF</button></div>
  </Modal>;
}

export default App;
