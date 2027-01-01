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
    prompt: 'Using a window function (RANK or DENSE_RANK), return department name, employee name, and salary for the highest-paid employee(s) in each department, ordered by department name.',
    schemaSummary: 'departments(id, name) | employees(id, name, dept_id, salary, manager_id)',
    seedSql: HR_SEED,
    starterQuery: 'WITH ranked AS (\n  SELECT d.name AS dept, e.name AS emp, e.salary\n  -- Add DENSE_RANK() window function partitioned by dept_id\n  FROM employees e\n  JOIN departments d ON d.id = e.dept_id\n)\nSELECT dept, emp, salary FROM ranked;\n',
    solutionQuery: 'WITH ranked AS (SELECT d.name AS dept, e.name AS emp, e.salary, DENSE_RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) AS rnk FROM employees e JOIN departments d ON d.id = e.dept_id) SELECT dept, emp, salary FROM ranked WHERE rnk = 1 ORDER BY dept, emp;',
    hint: 'DENSE_RANK() OVER (PARTITION BY dept_id ORDER BY salary DESC) handles ties cleanly!',
  },
];
