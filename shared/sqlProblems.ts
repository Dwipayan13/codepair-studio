export interface SqlProblem {
  id: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  prompt: string;
  schemaSummary: string;
  seedSql: string;
  starterQuery: string;
  solutionQuery: string;
  hint: string;
}

const HR_SEED = `
CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE employees (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  dept_id INTEGER,
  salary INTEGER NOT NULL,
  manager_id INTEGER
);
INSERT INTO departments VALUES (1, 'Engineering'), (2, 'Design'), (3, 'Sales');
INSERT INTO employees VALUES
  (1, 'Asha', 1, 120000, NULL),
  (2, 'Rohan', 1, 95000, 1),
  (3, 'Meera', 1, 110000, 1),
  (4, 'Vikram', 2, 85000, NULL),
  (5, 'Priya', 2, 85000, 4),
  (6, 'Kabir', 3, 72000, NULL),
  (7, 'Neha', 3, 68000, 6);
`;

const STORE_SEED = `
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL);
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, product_id INTEGER, qty INTEGER NOT NULL);
INSERT INTO customers VALUES (1, 'Ananya', 'Bengaluru'), (2, 'Dev', 'Pune'), (3, 'Tara', 'Delhi'), (4, 'Sam', 'Mumbai');
INSERT INTO products VALUES (1, 'Keyboard', 'Hardware', 3000), (2, 'Monitor', 'Hardware', 15000), (3, 'IDE Pro', 'Software', 4000);
INSERT INTO orders VALUES (1, 1, 1, 2), (2, 1, 2, 1), (3, 2, 3, 3), (4, 1, 3, 1), (5, 3, 1, 1);
`;

const COLLEGE_SEED = `
CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT NOT NULL, dept TEXT NOT NULL, year INTEGER NOT NULL);
CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT NOT NULL, credits INTEGER NOT NULL);
CREATE TABLE enrollments (student_id INTEGER, course_id INTEGER, score INTEGER NOT NULL);
INSERT INTO students VALUES (1, 'Riya', 'CSE', 3), (2, 'Arjun', 'CSE', 4), (3, 'Kiran', 'ECE', 3), (4, 'Maya', 'ECE', 2), (5, 'Ishaan', 'ME', 4);
INSERT INTO courses VALUES (101, 'Algorithms', 4), (102, 'DBMS', 4), (103, 'Networks', 3);
INSERT INTO enrollments VALUES (1, 101, 92), (1, 102, 88), (2, 101, 76), (2, 103, 84), (3, 102, 95), (4, 103, 67);
`;

const HOSPITAL_SEED = `
CREATE TABLE doctors (id INTEGER PRIMARY KEY, name TEXT NOT NULL, specialty TEXT NOT NULL);
CREATE TABLE patients (id INTEGER PRIMARY KEY, name TEXT NOT NULL, age INTEGER NOT NULL);
CREATE TABLE appointments (id INTEGER PRIMARY KEY, doctor_id INTEGER, patient_id INTEGER, fee INTEGER NOT NULL, status TEXT NOT NULL);
INSERT INTO doctors VALUES (1, 'Dr. Sen', 'Cardiology'), (2, 'Dr. Rao', 'Neurology'), (3, 'Dr. Iyer', 'Cardiology');
INSERT INTO patients VALUES (1, 'Amit', 54), (2, 'Lata', 41), (3, 'Suresh', 67), (4, 'Diya', 29);
INSERT INTO appointments VALUES (1, 1, 1, 1500, 'completed'), (2, 1, 3, 2000, 'completed'), (3, 2, 2, 1800, 'cancelled'), (4, 3, 4, 1200, 'completed'), (5, 2, 1, 1800, 'completed');
`;

const BANKING_SEED = `
CREATE TABLE accounts (id INTEGER PRIMARY KEY, holder TEXT NOT NULL, branch TEXT NOT NULL, balance INTEGER NOT NULL);
CREATE TABLE transactions (id INTEGER PRIMARY KEY, account_id INTEGER, kind TEXT NOT NULL, amount INTEGER NOT NULL);
INSERT INTO accounts VALUES (1, 'Nikhil', 'Kolkata', 52000), (2, 'Sonia', 'Mumbai', 18000), (3, 'Farhan', 'Kolkata', 94000), (4, 'Meena', 'Delhi', 12000);
INSERT INTO transactions VALUES (1, 1, 'deposit', 15000), (2, 1, 'withdraw', 3000), (3, 2, 'deposit', 8000), (4, 3, 'deposit', 25000), (5, 3, 'withdraw', 5000), (6, 4, 'withdraw', 2000);
`;

export const SQL_PROBLEMS: SqlProblem[] = [
  {
    id: 'high-earners',
    title: 'High Earners',
    difficulty: 'Easy',
    topic: 'SELECT & WHERE',
    prompt: 'Return the name and salary of all employees earning strictly more than 90000, ordered by salary descending.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT name, salary\nFROM employees\n-- Filter and sort\n;',
    solutionQuery: 'SELECT name, salary FROM employees WHERE salary > 90000 ORDER BY salary DESC;',
    hint: 'Use WHERE salary > 90000 and ORDER BY salary DESC.',
  },
  {
    id: 'dept-headcount',
    title: 'Department Headcount',
    difficulty: 'Easy',
    topic: 'JOIN & GROUP BY',
    prompt: 'List each department name and its employee count (aliased as headcount), ordered by headcount descending then name ascending.',
    schemaSummary: 'departments(id, name) | employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT d.name, COUNT(e.id) AS headcount\nFROM departments d\nLEFT JOIN employees e ON e.dept_id = d.id\nGROUP BY d.id, d.name\n;',
    solutionQuery: 'SELECT d.name, COUNT(e.id) AS headcount FROM departments d LEFT JOIN employees e ON e.dept_id = d.id GROUP BY d.id, d.name ORDER BY headcount DESC, d.name ASC;',
    hint: 'Add ORDER BY headcount DESC, d.name ASC after GROUP BY.',
  },
  {
    id: 'no-orders',
    title: 'Customers Without Orders',
    difficulty: 'Easy',
    topic: 'LEFT JOIN',
    prompt: 'Find the names of all customers who have never placed an order.',
    schemaSummary: 'customers(id, name, city) | orders(id, customer_id, product_id, qty)',
    seedSql: STORE_SEED,
    starterQuery: 'SELECT c.name\nFROM customers c\n-- Find unmatched rows\n;',
    solutionQuery: 'SELECT c.name FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL ORDER BY c.name ASC;',
    hint: 'Use LEFT JOIN orders and filter WHERE o.id IS NULL.',
  },
  {
    id: 'second-highest-salary',
    title: 'Second Highest Salary',
    difficulty: 'Medium',
    topic: 'Subquery & DISTINCT',
    prompt: 'Return a single row with the second highest distinct salary (aliased as second_salary).',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT MAX(salary) AS second_salary\nFROM employees\n-- Exclude the maximum\n;',
    solutionQuery: 'SELECT MAX(salary) AS second_salary FROM employees WHERE salary < (SELECT MAX(salary) FROM employees);',
    hint: 'Find MAX(salary) where salary < (SELECT MAX(salary) FROM employees).',
  },
  {
    id: 'above-manager',
    title: 'Employees Earning Over Dept Average',
    difficulty: 'Medium',
    topic: 'Correlated Subquery',
    prompt: 'Return name and salary of employees who earn strictly more than the average salary of their own department, ordered by salary descending.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT name, salary\nFROM employees e\nWHERE salary > (\n  SELECT AVG(salary) FROM employees WHERE dept_id = e.dept_id\n)\n;',
    solutionQuery: 'SELECT name, salary FROM employees e WHERE salary > (SELECT AVG(salary) FROM employees WHERE dept_id = e.dept_id) ORDER BY salary DESC;',
    hint: 'Sort the final result by salary DESC.',
  },
  {
    id: 'repeat-customers',
    title: 'Repeat Customers (2+ Orders)',
    difficulty: 'Medium',
    topic: 'GROUP BY & HAVING',
    prompt: 'Return customer name and order_count for every customer who placed at least 2 orders.',
    schemaSummary: 'customers(id, name, city) | orders(id, customer_id, product_id, qty)',
    seedSql: STORE_SEED,
    starterQuery: 'SELECT c.name, COUNT(o.id) AS order_count\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nGROUP BY c.id, c.name\n;',
    solutionQuery: 'SELECT c.name, COUNT(o.id) AS order_count FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id, c.name HAVING COUNT(o.id) >= 2 ORDER BY order_count DESC;',
    hint: 'HAVING filters grouped counts after GROUP BY.',
  },
  {
    id: 'revenue-by-category',
    title: 'Total Revenue by Category',
    difficulty: 'Medium',
    topic: 'Multi-Table JOIN',
    prompt: 'Calculate total revenue (price * qty, aliased as revenue) per product category, sorted by revenue descending.',
    schemaSummary: 'products(id, name, category, price) | orders(id, customer_id, product_id, qty)',
    seedSql: STORE_SEED,
    starterQuery: 'SELECT p.category, SUM(p.price * o.qty) AS revenue\nFROM orders o\nJOIN products p ON p.id = o.product_id\nGROUP BY p.category\n;',
    solutionQuery: 'SELECT p.category, SUM(p.price * o.qty) AS revenue FROM orders o JOIN products p ON p.id = o.product_id GROUP BY p.category ORDER BY revenue DESC;',
    hint: 'Add ORDER BY revenue DESC.',
  },
  {
    id: 'top-salary-per-dept',
    title: 'Top Earner in Each Department',
    difficulty: 'Hard',
    topic: 'Window Functions',
    prompt: 'Using a window function (RANK or DENSE_RANK), return department name, employee name, and salary for the highest-paid employee(s) in each department, ordered by department name (ties may appear in any order).',
    schemaSummary: 'departments(id, name) | employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'WITH ranked AS (\n  SELECT d.name AS dept, e.name AS emp, e.salary\n  -- Add DENSE_RANK() window function partitioned by dept_id\n  FROM employees e\n  JOIN departments d ON d.id = e.dept_id\n)\nSELECT dept, emp, salary FROM ranked;\n',
    solutionQuery: 'WITH ranked AS (SELECT d.name AS dept, e.name AS emp, e.salary, DENSE_RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) AS rnk FROM employees e JOIN departments d ON d.id = e.dept_id) SELECT dept, emp, salary FROM ranked WHERE rnk = 1 ORDER BY dept, emp;',
    hint: 'DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) handles ties cleanly!',
  },
  {
    id: 'avg-salary-per-dept',
    title: 'Average Salary by Department',
    difficulty: 'Easy',
    topic: 'GROUP BY & AVG',
    prompt: 'Return each department name and its rounded average employee salary (aliased as avg_salary), ordered highest to lowest.',
    schemaSummary: 'departments(id, name) | employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT d.name, ROUND(AVG(e.salary), 0) AS avg_salary\nFROM departments d\nJOIN employees e ON e.dept_id = d.id\nGROUP BY d.id, d.name\n;',
    solutionQuery: 'SELECT d.name, ROUND(AVG(e.salary), 0) AS avg_salary FROM departments d JOIN employees e ON e.dept_id = d.id GROUP BY d.id, d.name ORDER BY avg_salary DESC;',
    hint: 'Add ORDER BY avg_salary DESC.',
  },
  {
    id: 'managers-only',
    title: 'Top-Level Managers',
    difficulty: 'Easy',
    topic: 'NULL Filtering',
    prompt: 'List the name and salary of employees who have no manager (manager_id IS NULL), sorted alphabetically by name.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT name, salary FROM employees WHERE manager_id IS NULL;',
    solutionQuery: 'SELECT name, salary FROM employees WHERE manager_id IS NULL ORDER BY name ASC;',
    hint: 'Use IS NULL (never = NULL) and ORDER BY name ASC.',
  },
  {
    id: 'earn-more-than-manager',
    title: 'Employees Earning >= 90% of Manager',
    difficulty: 'Medium',
    topic: 'Self JOIN',
    prompt: 'Return employee name and manager name for every employee whose salary is at least 90% of their manager salary, sorted by employee name.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT e.name AS employee, m.name AS manager\nFROM employees e\nJOIN employees m ON e.manager_id = m.id\n-- Compare salaries\n;',
    solutionQuery: 'SELECT e.name AS employee, m.name AS manager FROM employees e JOIN employees m ON e.manager_id = m.id WHERE e.salary >= m.salary * 0.9 ORDER BY e.name ASC;',
    hint: 'Join employees to itself as e and m on e.manager_id = m.id.',
  },
  {
    id: 'salary-band-case',
    title: 'Employee Salary Bands',
    difficulty: 'Easy',
    topic: 'CASE WHEN',
    prompt: 'Classify each employee with a column band: "High" if salary >= 100000, "Mid" if salary >= 80000, otherwise "Entry". Order by salary DESC, name ASC.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT name, salary,\n  CASE WHEN salary >= 100000 THEN \'High\' ELSE \'Entry\' END AS band\nFROM employees;',
    solutionQuery: "SELECT name, salary, CASE WHEN salary >= 100000 THEN 'High' WHEN salary >= 80000 THEN 'Mid' ELSE 'Entry' END AS band FROM employees ORDER BY salary DESC, name ASC;",
    hint: 'Put the >= 100000 condition before >= 80000 inside CASE.',
  },
  {
    id: 'above-company-avg',
    title: 'Above Company Average Salary',
    difficulty: 'Medium',
    topic: 'Scalar Subquery',
    prompt: 'Return name and salary of employees earning strictly above the overall company average salary, ordered by salary DESC.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT name, salary FROM employees WHERE salary > (SELECT AVG(salary) FROM employees);',
    solutionQuery: 'SELECT name, salary FROM employees WHERE salary > (SELECT AVG(salary) FROM employees) ORDER BY salary DESC;',
    hint: 'Compare against (SELECT AVG(salary) FROM employees) and sort DESC.',
  },
  {
    id: 'above-dept-avg',
    title: 'Above Department Average Salary',
    difficulty: 'Hard',
    topic: 'Correlated Subquery',
    prompt: 'Find employees whose salary is strictly greater than the average salary of their own department. Return name and salary ordered by salary DESC.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT e.name, e.salary\nFROM employees e\nWHERE e.salary > (SELECT AVG(e2.salary) FROM employees e2 WHERE e2.dept_id = e.dept_id);',
    solutionQuery: 'SELECT e.name, e.salary FROM employees e WHERE e.salary > (SELECT AVG(e2.salary) FROM employees e2 WHERE e2.dept_id = e.dept_id) ORDER BY e.salary DESC;',
    hint: 'Correlate inner query on e2.dept_id = e.dept_id.',
  },
  {
    id: 'distinct-cities-ordered',
    title: 'Customers Sorted by City',
    difficulty: 'Easy',
    topic: 'ORDER BY & DISTINCT',
    prompt: 'Return all distinct cities from the customers table in alphabetical order.',
    schemaSummary: 'customers(id, name, city)',
    seedSql: STORE_SEED,
    starterQuery: 'SELECT DISTINCT city FROM customers;',
    solutionQuery: 'SELECT DISTINCT city FROM customers ORDER BY city ASC;',
    hint: 'Use DISTINCT city and ORDER BY city ASC.',
  },
  {
    id: 'customer-total-spend',
    title: 'Total Spend per Customer',
    difficulty: 'Medium',
    topic: 'LEFT JOIN & COALESCE',
    prompt: 'Return every customer name and their total_spend (use 0 if they never ordered), ordered by total_spend DESC, name ASC.',
    schemaSummary: 'customers | products | orders',
    seedSql: STORE_SEED,
    starterQuery: 'SELECT c.name, COALESCE(SUM(p.price * o.qty), 0) AS total_spend\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\nLEFT JOIN products p ON p.id = o.product_id\nGROUP BY c.id, c.name;',
    solutionQuery: 'SELECT c.name, COALESCE(SUM(p.price * o.qty), 0) AS total_spend FROM customers c LEFT JOIN orders o ON o.customer_id = c.id LEFT JOIN products p ON p.id = o.product_id GROUP BY c.id, c.name ORDER BY total_spend DESC, c.name ASC;',
    hint: 'COALESCE turns NULL spend into 0 for customers with no orders.',
  },
  {
    id: 'bestselling-product',
    title: 'Top Selling Product by Units',
    difficulty: 'Easy',
    topic: 'SUM & LIMIT',
    prompt: 'Return the single product name and total_units sold for the product with the highest total quantity ordered.',
    schemaSummary: 'products(id, name, category, price) | orders(id, customer_id, product_id, qty)',
    seedSql: STORE_SEED,
    starterQuery: 'SELECT p.name, SUM(o.qty) AS total_units\nFROM orders o\nJOIN products p ON p.id = o.product_id\nGROUP BY p.id, p.name;',
    solutionQuery: 'SELECT p.name, SUM(o.qty) AS total_units FROM orders o JOIN products p ON p.id = o.product_id GROUP BY p.id, p.name ORDER BY total_units DESC LIMIT 1;',
    hint: 'Sort by total_units DESC and add LIMIT 1.',
  },
  {
    id: 'salary-rank-global',
    title: 'Global Salary Ranking',
    difficulty: 'Medium',
    topic: 'Window Functions',
    prompt: 'List employee name, salary, and global dense_rank (aliased as sal_rank) ordered by salary DESC, name ASC.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT name, salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS sal_rank\nFROM employees;',
    solutionQuery: 'SELECT name, salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS sal_rank FROM employees ORDER BY salary DESC, name ASC;',
    hint: 'DENSE_RANK() assigns equal ranks on ties without skipping numbers.',
  },
  {
    id: 'dept-salary-spread',
    title: 'Department Salary Spread',
    difficulty: 'Medium',
    topic: 'Aggregates',
    prompt: 'Return each department name and the difference between its highest and lowest salary (aliased as spread), sorted by spread DESC.',
    schemaSummary: 'departments | employees',
    seedSql: HR_SEED,
    starterQuery: 'SELECT d.name, MAX(e.salary) - MIN(e.salary) AS spread\nFROM departments d\nJOIN employees e ON e.dept_id = d.id\nGROUP BY d.id, d.name;',
    solutionQuery: 'SELECT d.name, MAX(e.salary) - MIN(e.salary) AS spread FROM departments d JOIN employees e ON e.dept_id = d.id GROUP BY d.id, d.name ORDER BY spread DESC;',
    hint: 'Use MAX(salary) - MIN(salary) grouped by department.',
  },
  {
    id: 'direct-report-counts',
    title: 'Manager Direct Report Count',
    difficulty: 'Hard',
    topic: 'Self JOIN & HAVING',
    prompt: 'Return manager name and direct_reports count for managers who have at least 2 direct reports, ordered by direct_reports DESC, manager ASC.',
    schemaSummary: 'employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'SELECT m.name AS manager, COUNT(e.id) AS direct_reports\nFROM employees e\nJOIN employees m ON e.manager_id = m.id\nGROUP BY m.id, m.name;',
    solutionQuery: 'SELECT m.name AS manager, COUNT(e.id) AS direct_reports FROM employees e JOIN employees m ON e.manager_id = m.id GROUP BY m.id, m.name HAVING COUNT(e.id) >= 2 ORDER BY direct_reports DESC, manager ASC;',
    hint: 'Filter grouped counts using HAVING COUNT(e.id) >= 2.',
  },
  // College Management Dataset
  {
    id: 'college-top-students',
    title: 'Students Scoring Above 85 (College)',
    difficulty: 'Easy',
    topic: 'College Dataset',
    prompt: 'Return student name, course title, and score for all enrollments with score > 85, ordered by score DESC.',
    schemaSummary: 'students(id, name, dept, year) | courses(id, title, credits) | enrollments(student_id, course_id, score)',
    seedSql: COLLEGE_SEED,
    starterQuery: 'SELECT s.name, c.title, e.score\nFROM enrollments e\nJOIN students s ON s.id = e.student_id\nJOIN courses c ON c.id = e.course_id;\n',
    solutionQuery: 'SELECT s.name, c.title, e.score FROM enrollments e JOIN students s ON s.id = e.student_id JOIN courses c ON c.id = e.course_id WHERE e.score > 85 ORDER BY e.score DESC;',
    hint: 'Join enrollments with students and courses and filter WHERE e.score > 85.',
  },
  {
    id: 'college-unrolled-students',
    title: 'Students With Zero Enrollments (College)',
    difficulty: 'Medium',
    topic: 'College Dataset',
    prompt: 'Find the name and dept of every student who is not enrolled in any course.',
    schemaSummary: 'students | enrollments',
    seedSql: COLLEGE_SEED,
    starterQuery: 'SELECT s.name, s.dept FROM students s LEFT JOIN enrollments e ON e.student_id = s.id;',
    solutionQuery: 'SELECT s.name, s.dept FROM students s LEFT JOIN enrollments e ON e.student_id = s.id WHERE e.student_id IS NULL;',
    hint: 'Use LEFT JOIN and filter WHERE e.student_id IS NULL.',
  },
  {
    id: 'college-course-avg',
    title: 'Average Score per Course (College)',
    difficulty: 'Medium',
    topic: 'College Dataset',
    prompt: 'Return course title and rounded average score (avg_score) for every course, ordered highest to lowest.',
    schemaSummary: 'courses | enrollments',
    seedSql: COLLEGE_SEED,
    starterQuery: 'SELECT c.title, ROUND(AVG(e.score), 1) AS avg_score FROM courses c JOIN enrollments e ON e.course_id = c.id GROUP BY c.id, c.title;',
    solutionQuery: 'SELECT c.title, ROUND(AVG(e.score), 1) AS avg_score FROM courses c JOIN enrollments e ON e.course_id = c.id GROUP BY c.id, c.title ORDER BY avg_score DESC;',
    hint: 'Group by course id and title, then ORDER BY avg_score DESC.',
  },
  // Hospital Management Dataset
  {
    id: 'hospital-completed-revenue',
    title: 'Completed Fees by Specialty (Hospital)',
    difficulty: 'Easy',
    topic: 'Hospital Dataset',
    prompt: 'Calculate total fee revenue (total_fees) from completed appointments per doctor specialty.',
    schemaSummary: 'doctors(id, name, specialty) | appointments(id, doctor_id, patient_id, fee, status)',
    seedSql: HOSPITAL_SEED,
    starterQuery: "SELECT d.specialty, SUM(a.fee) AS total_fees FROM doctors d JOIN appointments a ON a.doctor_id = d.id WHERE a.status = 'completed' GROUP BY d.specialty;",
    solutionQuery: "SELECT d.specialty, SUM(a.fee) AS total_fees FROM doctors d JOIN appointments a ON a.doctor_id = d.id WHERE a.status = 'completed' GROUP BY d.specialty ORDER BY total_fees DESC;",
    hint: "Filter WHERE a.status = 'completed' before grouping by d.specialty.",
  },
  {
    id: 'hospital-doctor-workload',
    title: 'Completed Visits per Doctor (Hospital)',
    difficulty: 'Medium',
    topic: 'Hospital Dataset',
    prompt: 'Return doctor name and completed_visits count for every doctor ordered descending (ties may appear in any order).',
    schemaSummary: 'doctors | appointments',
    seedSql: HOSPITAL_SEED,
    starterQuery: "SELECT d.name, COUNT(a.id) AS completed_visits FROM doctors d LEFT JOIN appointments a ON a.doctor_id = d.id AND a.status = 'completed' GROUP BY d.id, d.name;",
    solutionQuery: "SELECT d.name, COUNT(a.id) AS completed_visits FROM doctors d LEFT JOIN appointments a ON a.doctor_id = d.id AND a.status = 'completed' GROUP BY d.id, d.name ORDER BY completed_visits DESC;",
    hint: "Keep status = 'completed' inside the LEFT JOIN ON condition so doctors with 0 visits stay.",
  },
  // Banking Simulation Dataset
  {
    id: 'banking-branch-balance',
    title: 'Total Balance per Branch (Banking)',
    difficulty: 'Easy',
    topic: 'Banking Dataset',
    prompt: 'Return each branch and its total balance (total_balance), ordered descending.',
    schemaSummary: 'accounts(id, holder, branch, balance)',
    seedSql: BANKING_SEED,
    starterQuery: 'SELECT branch, SUM(balance) AS total_balance FROM accounts GROUP BY branch;',
    solutionQuery: 'SELECT branch, SUM(balance) AS total_balance FROM accounts GROUP BY branch ORDER BY total_balance DESC;',
    hint: 'Group by branch and SUM(balance).',
  },
  {
    id: 'banking-net-flow',
    title: 'Net Transaction Flow per Holder (Banking)',
    difficulty: 'Hard',
    topic: 'Banking Dataset',
    prompt: 'Compute net_flow per account holder (deposits positive, withdrawals negative) using CASE WHEN.',
    schemaSummary: 'accounts | transactions(id, account_id, kind, amount)',
    seedSql: BANKING_SEED,
    starterQuery: "SELECT a.holder, SUM(CASE WHEN t.kind = 'deposit' THEN t.amount ELSE -t.amount END) AS net_flow FROM accounts a JOIN transactions t ON t.account_id = a.id GROUP BY a.id, a.holder;",
    solutionQuery: "SELECT a.holder, SUM(CASE WHEN t.kind = 'deposit' THEN t.amount ELSE -t.amount END) AS net_flow FROM accounts a JOIN transactions t ON t.account_id = a.id GROUP BY a.id, a.holder ORDER BY net_flow DESC;",
    hint: "Use SUM(CASE WHEN t.kind = 'deposit' THEN t.amount ELSE -t.amount END).",
  },
  {
    id: 'banking-high-balance-holders',
    title: 'Holders Above Branch Average (Banking)',
    difficulty: 'Hard',
    topic: 'Banking Dataset',
    prompt: 'Return holder, branch, and balance for accounts with balance strictly above their own branch average.',
    schemaSummary: 'accounts(id, holder, branch, balance)',
    seedSql: BANKING_SEED,
    starterQuery: 'SELECT a.holder, a.branch, a.balance FROM accounts a WHERE a.balance > (SELECT AVG(b.balance) FROM accounts b WHERE b.branch = a.branch);',
    solutionQuery: 'SELECT a.holder, a.branch, a.balance FROM accounts a WHERE a.balance > (SELECT AVG(b.balance) FROM accounts b WHERE b.branch = a.branch) ORDER BY a.balance DESC;',
    hint: 'Correlate the subquery on b.branch = a.branch.',
  },
];
