export interface QueryResult {
  columns: string[];
  values: unknown[][];
}

export function normalizeSqlCell(v: unknown): string {
  if (v === null || v === undefined) return '__NULL__';
  if (typeof v === 'number' && Number.isFinite(v)) {
    return `N:${Math.round(v * 1e6) / 1e6}`;
  }
  return `S:${String(v).trim()}`;
}

export interface SqlDiffSummary {
  columnCountMatch: boolean;
  expectedCols: number;
  actualCols: number;
  expectedRows: number;
  actualRows: number;
  missingRows: unknown[][];
  extraRows: unknown[][];
  exactMatch: boolean;
  message: string;
}

export function computeSqlDiff(actual: QueryResult, expected: QueryResult): SqlDiffSummary {
  const colMatch = actual.columns.length === expected.columns.length;
  const key = (r: unknown[]) => JSON.stringify(r.map(normalizeSqlCell));

  const expCounts = new Map<string, { row: unknown[]; count: number }>();
  for (const r of expected.values) {
    const k = key(r);
    const prev = expCounts.get(k);
    if (prev) prev.count += 1;
    else expCounts.set(k, { row: r, count: 1 });
  }

  const extraRows: unknown[][] = [];
  for (const r of actual.values) {
    const k = key(r);
    const hit = expCounts.get(k);
    if (!hit) {
      extraRows.push(r);
    } else if (hit.count === 1) {
      expCounts.delete(k);
    } else {
      hit.count -= 1;
    }
  }

  const missingRows: unknown[][] = [];
  for (const entry of expCounts.values()) {
    for (let i = 0; i < entry.count; i++) missingRows.push(entry.row);
  }

  const exactMatch = colMatch && missingRows.length === 0 && extraRows.length === 0;
  let message = 'Accepted! Your result matches the expected output.';
  if (!colMatch) {
    message = `Your query returned ${actual.columns.length} column(s), but ${expected.columns.length} column(s) were expected. Check your SELECT list.`;
  } else if (!exactMatch) {
    const parts: string[] = [
      `Your query returned ${actual.values.length} row(s) vs ${expected.values.length} expected.`,
    ];
    if (missingRows.length > 0) parts.push(`${missingRows.length} missing row(s).`);
    if (extraRows.length > 0) parts.push(`${extraRows.length} extra row(s).`);
    parts.push('Review your WHERE, JOIN, GROUP BY, or HAVING conditions.');
    message = parts.join(' ');
  }

  return {
    columnCountMatch: colMatch,
    expectedCols: expected.columns.length,
    actualCols: actual.columns.length,
    expectedRows: expected.values.length,
    actualRows: actual.values.length,
    missingRows,
    extraRows,
    exactMatch,
    message,
  };
}

export interface SqlErrorExplanation {
  summary: string;
  suggestion: string;
  concept: string;
}

export function explainSqlError(rawError: string): SqlErrorExplanation {
  const e = rawError.toLowerCase();
  if (e.includes('no such table')) {
    return {
      summary: 'The table name in your query does not exist in the active database.',
      suggestion: 'Inspect the Schema Explorer on the left to verify exact table spelling.',
      concept: 'FROM / Schema',
    };
  }
  if (e.includes('no such column')) {
    return {
      summary: 'One of the column names or aliases referenced does not exist.',
      suggestion: 'Check column spelling, table alias prefixes (e.g. e.name), or wrap string literals in single quotes (\'text\').',
      concept: 'Columns & Aliases',
    };
  }
  if (e.includes('ambiguous column')) {
    return {
      summary: 'Two joined tables share the same column name.',
      suggestion: 'Prefix the column with its table name or alias (e.g. employees.id instead of id).',
      concept: 'JOIN Qualifying',
    };
  }
  if (e.includes('misuse of aggregate')) {
    return {
      summary: 'An aggregate function (COUNT/SUM/AVG/MIN/MAX) was used where row-level filtering is expected.',
      suggestion: 'Move aggregate conditions from WHERE into HAVING after GROUP BY.',
      concept: 'WHERE vs HAVING',
    };
  }
  if (e.includes('unique constraint')) {
    return {
      summary: 'Duplicate value violates a PRIMARY KEY or UNIQUE constraint.',
      suggestion: 'Ensure inserted/updated IDs or unique columns do not already exist.',
      concept: 'Constraints',
    };
  }
  if (e.includes('not null constraint')) {
    return {
      summary: 'A required NOT NULL column received a NULL or omitted value.',
      suggestion: 'Provide a non-null value for every required column in your INSERT/UPDATE.',
      concept: 'NULL Handling',
    };
  }
  if (e.includes('incomplete input')) {
    return {
      summary: 'Your SQL statement ended unexpectedly before finishing.',
      suggestion: 'Check for unclosed parentheses, quotes, or a missing expression after a keyword.',
      concept: 'SQL Syntax',
    };
  }
  if (e.includes('syntax error')) {
    return {
      summary: 'SQLite could not parse your query structure.',
      suggestion: 'Check clause order: SELECT → FROM → JOIN → WHERE → GROUP BY → HAVING → ORDER BY → LIMIT, plus commas between columns.',
      concept: 'Clause Order',
    };
  }
  return {
    summary: 'SQLite encountered an execution error running your query.',
    suggestion: 'Review the original error message and test one clause at a time.',
    concept: 'SQLite Execution',
  };
}

export function formatSqlBasic(sql: string): string {
  const keywords = [
    'SELECT', 'FROM', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'CROSS JOIN',
    'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT', 'OFFSET',
    'UNION ALL', 'UNION', 'WITH', 'VALUES', 'SET',
  ];
  let out = sql.replace(/\s+/g, ' ').trim();
  for (const kw of keywords) {
    const re = new RegExp(`\\b${kw}\\b`, 'gi');
    out = out.replace(re, `\n${kw}`);
  }
  return out.replace(/^\n+/, '').replace(/,\s*/g, ',\n  ');
}

export function escapeCsvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // Protect spreadsheet users against formula injection
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function explainQueryPlanRow(detail: string): string {
  const d = detail.toUpperCase();
  if (d.includes('USING INDEX') || d.includes('USING COVERING INDEX')) {
    return 'Fast index lookup — avoids scanning every row.';
  }
  if (d.includes('SCAN ')) {
    return 'Full table scan — reads every row (fine for small tables; consider an index on large tables).';
  }
  if (d.includes('TEMP B-TREE')) {
    return 'Temporary sorting structure created for ORDER BY / GROUP BY / DISTINCT.';
  }
  return 'Query execution step reported by SQLite.';
}

// ============================================================
// Playground Starter Databases (100% Fictional Practice Data)
// ============================================================
export interface PlaygroundPreset {
  id: string;
  name: string;
  desc: string;
  seedSql: string;
  sampleQuery: string;
}

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: 'blank',
    name: 'Blank Sandbox',
    desc: 'Start empty and build your own tables with SQL or the Visual Table Creator.',
    seedSql: '',
    sampleQuery: '-- Create your own tables and run SQLite queries here!\nCREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL);\nINSERT INTO notes (title) VALUES (\'Hello SQLite\');\nSELECT * FROM notes;',
  },
  {
    id: 'ecommerce',
    name: 'E-commerce Store',
    desc: 'Customers, products, orders & items with NULL emails and unmatched rows.',
    seedSql: `
      CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT, email TEXT);
      CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT, price REAL);
      CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, product_id INTEGER, qty INTEGER, order_date TEXT);
      INSERT INTO customers VALUES (1,'Aarav','Kolkata','aarav@demo.test'),(2,'Meera','Bengaluru',NULL),(3,'Rohan','Pune','rohan@demo.test'),(4,'Diya','Delhi','diya@demo.test');
      INSERT INTO products VALUES (10,'Laptop','Electronics',65000),(11,'Mouse','Electronics',1200),(12,'Desk','Furniture',14000),(13,'Lamp','Furniture',2500);
      INSERT INTO orders VALUES (101,1,10,1,'2027-01-01'),(102,1,11,2,'2027-01-02'),(103,2,12,1,'2027-01-02'),(104,3,11,3,'2027-01-03');
    `,
    sampleQuery: `SELECT c.name, SUM(p.price * o.qty) AS total_spent\nFROM customers c\nLEFT JOIN orders o ON c.id = o.customer_id\nLEFT JOIN products p ON o.product_id = p.id\nGROUP BY c.id, c.name\nORDER BY total_spent DESC;`,
  },
  {
    id: 'college',
    name: 'College Management',
    desc: 'Departments, students & exam marks — great for DBMS lab practicals.',
    seedSql: `
      CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT NOT NULL, dept_id INTEGER, semester INTEGER);
      CREATE TABLE marks (student_id INTEGER, subject TEXT, score INTEGER);
      INSERT INTO departments VALUES (1,'CSE'),(2,'ECE'),(3,'ME');
      INSERT INTO students VALUES (1,'Ananya',1,6),(2,'Vikram',1,6),(3,'Sneha',2,4),(4,'Kabir',2,4),(5,'Zara',NULL,2);
      INSERT INTO marks VALUES (1,'DBMS',92),(1,'OS',88),(2,'DBMS',76),(2,'OS',81),(3,'Signals',95),(4,'Signals',68);
    `,
    sampleQuery: `SELECT s.name, d.name AS dept, ROUND(AVG(m.score), 1) AS avg_score\nFROM students s\nLEFT JOIN departments d ON s.dept_id = d.id\nLEFT JOIN marks m ON s.id = m.student_id\nGROUP BY s.id, s.name, d.name;`,
  },
  {
    id: 'hr',
    name: 'HR & Salaries',
    desc: 'Employees, managers & salaries — ideal for SELF JOIN and window functions.',
    seedSql: `
      CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT NOT NULL, dept TEXT, salary INTEGER, manager_id INTEGER);
      INSERT INTO employees VALUES (1,'Priya','Eng',140000,NULL),(2,'Dev','Eng',110000,1),(3,'Neha','Eng',110000,1),(4,'Arjun','Sales',85000,NULL),(5,'Isha','Sales',72000,4);
    `,
    sampleQuery: `SELECT name, dept, salary,\n  DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS dept_rank\nFROM employees;`,
  },
];

// ============================================================
// Searchable SQL Cheat Sheet (Try Example opens safely in Playground)
// ============================================================
export interface SqlCheatItem {
  category: string;
  title: string;
  syntax: string;
  note: string;
  example: string;
}

export const SQL_CHEAT_SHEET: SqlCheatItem[] = [
  { category: 'Basic Queries', title: 'SELECT & DISTINCT', syntax: 'SELECT DISTINCT col FROM table;', note: 'Eliminates duplicate rows in output.', example: 'SELECT DISTINCT city FROM customers;' },
  { category: 'Filtering', title: 'WHERE & NULL Check', syntax: 'SELECT * FROM t WHERE col IS NULL;', note: 'Always use IS NULL / IS NOT NULL — never = NULL.', example: 'SELECT * FROM customers WHERE email IS NULL;' },
  { category: 'Joins', title: 'INNER vs LEFT JOIN', syntax: 'SELECT * FROM a LEFT JOIN b ON a.id = b.a_id;', note: 'LEFT JOIN keeps unmatched rows from left table with NULLs on right.', example: 'SELECT c.name, o.id FROM customers c LEFT JOIN orders o ON c.id = o.customer_id;' },
  { category: 'Aggregation', title: 'GROUP BY & HAVING', syntax: 'SELECT k, COUNT(*) FROM t GROUP BY k HAVING COUNT(*) > 1;', note: 'WHERE filters rows before grouping; HAVING filters groups after.', example: 'SELECT category, COUNT(*) AS cnt FROM products GROUP BY category HAVING COUNT(*) >= 2;' },
  { category: 'Window Functions', title: 'ROW_NUMBER / RANK / DENSE_RANK', syntax: 'DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC)', note: 'Does not collapse rows like GROUP BY. Handles ties differently.', example: 'SELECT name, salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk FROM employees;' },
  { category: 'CTEs', title: 'WITH Common Table Expression', syntax: 'WITH cte AS (SELECT ...) SELECT * FROM cte;', note: 'Improves readability for multi-step queries.', example: 'WITH high_emp AS (SELECT * FROM employees WHERE salary >= 100000)\nSELECT name, dept FROM high_emp;' },
  { category: 'Set Operations', title: 'UNION vs UNION ALL', syntax: 'SELECT a FROM t1 UNION ALL SELECT a FROM t2;', note: 'UNION removes duplicates; UNION ALL keeps all rows (faster).', example: 'SELECT name FROM customers UNION ALL SELECT name FROM products;' },
  { category: 'DDL', title: 'CREATE TABLE & Constraints', syntax: 'CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);', note: 'SQLite uses dynamic type affinity unless STRICT is declared.', example: 'CREATE TABLE items (id INTEGER PRIMARY KEY, label TEXT NOT NULL);' },
  { category: 'Indexes', title: 'CREATE INDEX & EXPLAIN', syntax: 'EXPLAIN QUERY PLAN SELECT ...;', note: 'Verify whether SQLite performs SCAN vs SEARCH USING INDEX.', example: 'EXPLAIN QUERY PLAN SELECT * FROM orders WHERE customer_id = 1;' },
];

// ============================================================
// Saved Queries & History Storage
// ============================================================
export interface SavedSqlQuery {
  id: string;
  name: string;
  sql: string;
  createdAt: string;
}

export interface SqlHistoryItem {
  id: string;
  sql: string;
  context: string;
  rows: number;
  ok: boolean;
  error?: string;
  at: string;
}

const SAVED_KEY = 'codepair:sql-saved-queries';
const HIST_KEY = 'codepair:sql-query-history';

export function loadSavedQueries(): SavedSqlQuery[] {
  try {
    const r = localStorage.getItem(SAVED_KEY);
    return r ? JSON.parse(r) : [];
  } catch {
    return [];
  }
}

export function saveSavedQueries(list: SavedSqlQuery[]): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    // ignore
  }
}

export function loadSqlHistory(): SqlHistoryItem[] {
  try {
    const r = localStorage.getItem(HIST_KEY);
    return r ? JSON.parse(r) : [];
  } catch {
    return [];
  }
}

export function appendSqlHistory(item: SqlHistoryItem): SqlHistoryItem[] {
  const next = [item, ...loadSqlHistory()].slice(0, 40);
  try {
    localStorage.setItem(HIST_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
