import React, { useEffect, useRef, useState } from 'react';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  Database as DbIcon,
  Eye,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { SQL_PROBLEMS, type SqlProblem } from '../../shared/sqlProblems';
import type { ThemeMode } from '../App';
import { ThemeToggle } from './ThemeToggle';

interface QueryResult {
  columns: string[];
  values: unknown[][];
}

interface SqlLabViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
}

function normalizeCell(v: unknown): string {
  if (v === null || v === undefined) return '__NULL__';
  if (typeof v === 'number' && Number.isFinite(v)) {
    return `N:${Math.round(v * 1e6) / 1e6}`;
  }
  return `S:${String(v).trim()}`;
}

/**
 * Compares SQL query results accurately:
 * - Preserves column count & row count
 * - Handles NULLs & numeric floating-point tolerances
 * - Compares as an UNORDERED MULTISET (preserving duplicate row counts) when ordering
 *   is not strictly mandated, so valid alternative tied-row orders are ACCEPTED!
 */
export function sameResults(a: QueryResult, b: QueryResult, exactOrder = false): boolean {
  if (a.columns.length !== b.columns.length) return false;
  if (a.values.length !== b.values.length) return false;
  const rowsA = a.values.map((r) => JSON.stringify(r.map(normalizeCell)));
  const rowsB = b.values.map((r) => JSON.stringify(r.map(normalizeCell)));
  if (exactOrder) {
    return rowsA.every((row, i) => row === rowsB[i]);
  }
  // Unordered multiset equality (preserves duplicate counts!)
  const counts = new Map<string, number>();
  for (const r of rowsA) counts.set(r, (counts.get(r) ?? 0) + 1);
  for (const r of rowsB) {
    const c = counts.get(r);
    if (!c) return false;
    if (c === 1) counts.delete(r);
    else counts.set(r, c - 1);
  }
  return counts.size === 0;
}

export const SqlLabView: React.FC<SqlLabViewProps> = ({ theme, onCycleTheme, onBack }) => {
  const [selectedId, setSelectedId] = useState(SQL_PROBLEMS[0].id);
  const [query, setQuery] = useState(SQL_PROBLEMS[0].starterQuery);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [expected, setExpected] = useState<QueryResult | null>(null);
  const [passed, setPassed] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  const sqlRef = useRef<SqlJsStatic | null>(null);
  const problem: SqlProblem =
    SQL_PROBLEMS.find((p) => p.id === selectedId) ?? SQL_PROBLEMS[0];

  useEffect(() => {
    let active = true;
    initSqlJs({ locateFile: () => '/sql-wasm.wasm' })
      .then((SQL) => {
        if (!active) return;
        sqlRef.current = SQL;
        setEngineReady(true);
      })
      .catch((err) => {
        if (!active) return;
        setEngineError(err instanceof Error ? err.message : 'Failed to load SQLite engine.');
      });
    return () => {
      active = false;
    };
  }, []);

  const selectProblem = (p: SqlProblem) => {
    setSelectedId(p.id);
    setQuery(p.starterQuery);
    setResult(null);
    setExpected(null);
    setPassed(null);
    setError(null);
    setShowSolution(false);
  };

  const runOnFreshDb = (sqlText: string): QueryResult => {
    const SQL = sqlRef.current;
    if (!SQL) throw new Error('SQLite WASM engine is still loading.');
    const db: Database = new SQL.Database();
    try {
      db.run(problem.seedSql);
      const res = db.exec(sqlText);
      if (!res || res.length === 0) return { columns: [], values: [] };
      const last = res[res.length - 1];
      return { columns: last.columns, values: last.values };
    } finally {
      db.close();
    }
  };

  const handleRun = (checkSolution: boolean) => {
    setError(null);
    setPassed(null);
    try {
      const actual = runOnFreshDb(query);
      setResult(actual);
      if (checkSolution) {
        const exp = runOnFreshDb(problem.solutionQuery);
        setExpected(exp);
        setPassed(sameResults(actual, exp));
      } else {
        setExpected(null);
      }
    } catch (err) {
      setResult(null);
      setExpected(null);
      setError(err instanceof Error ? err.message : 'SQL syntax error.');
    }
  };

  return (
    <div className="home-shell">
      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          <div className="brand-icon">
            <Code2 size={18} />
          </div>
          <span className="brand-name">SQL Practice Lab</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          <span className="nav-pill">
            <DbIcon size={12} /> {engineReady ? 'SQLite WASM Ready (In-Browser)' : 'Loading SQLite...'}
          </span>
        </div>
      </header>

      <main className="home-main">
        <div className="section-head">
          <h2>Interactive SQL Interview Lab ({SQL_PROBLEMS.length} Challenges)</h2>
          <p>
            Execute real SQLite queries safely inside your browser with zero server load — inspect schemas, run joins/window functions, and verify exact result rows.
          </p>
        </div>

        <div className="sql-lab-grid">
          <aside className="history-card sql-sidebar">
            {SQL_PROBLEMS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`sql-prob-btn ${p.id === selectedId ? 'active' : ''}`}
                onClick={() => selectProblem(p)}
              >
                <div>
                  <div className="cell-title">{p.title}</div>
                  <div className="cell-sub">{p.topic}</div>
                </div>
                <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>
                  {p.difficulty}
                </span>
              </button>
            ))}
          </aside>

          <section className="history-card sql-main">
            <div className="rubric-header" style={{ padding: '0 0 12px' }}>
              <div>
                <div className="rubric-title">{problem.title}</div>
                <div className="rubric-sub">{problem.topic}</div>
              </div>
              <span className={`diff-badge ${problem.difficulty.toLowerCase()}`}>
                {problem.difficulty}
              </span>
            </div>

            <p className="pv-prompt" style={{ marginBottom: 8 }}>{problem.prompt}</p>
            <div className="example-box" style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>
              <strong>Schema:</strong> {problem.schemaSummary}
            </div>
            <div className="resume-hint" style={{ marginTop: 6 }}>
              <strong>Hint:</strong> {problem.hint}
            </div>

            {engineError && <div className="form-error">{engineError}</div>}

            <textarea
              className="input sql-editor"
              rows={7}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              spellCheck={false}
            />

            <div className="sql-actions">
              <button
                type="button"
                className="btn sm primary"
                disabled={!engineReady}
                onClick={() => handleRun(true)}
              >
                <CheckCircle2 size={13} /> Check Solution
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={!engineReady}
                onClick={() => handleRun(false)}
              >
                <Play size={13} /> Run Query
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => setShowSolution((v) => !v)}
              >
                <Eye size={13} /> {showSolution ? 'Hide Solution' : 'Show Solution'}
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => selectProblem(problem)}
              >
                <RotateCcw size={13} /> Reset
              </button>
            </div>

            {showSolution && (
              <pre className="solution-box">{problem.solutionQuery}</pre>
            )}

            {error && <div className="form-error">{error}</div>}

            {passed !== null && (
              <div className={`mcq-exp ${passed ? 'ok' : 'bad'}`} style={{ marginTop: 8 }}>
                {passed ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={14} /> <strong>Accepted!</strong> Matches expected result set (order-flexible multiset comparison; preserves duplicates &amp; NULLs).
                  </span>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <XCircle size={14} /> <strong>Mismatch:</strong> Compare your output rows and columns with the expected result set below.
                  </span>
                )}
              </div>
            )}

            {result && (
              <div style={{ marginTop: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                  <div className="section-label" style={{ margin: 0 }}>Your Output ({result.values.length} rows)</div>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      const esc = (v: unknown) => {
                        const s = v === null || v === undefined ? '' : String(v);
                        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
                      };
                      const csv = [
                        result.columns.map(esc).join(','),
                        ...result.values.map((r) => r.map(esc).join(',')),
                      ].join('\n');
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `${problem.id}-output.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Export CSV
                  </button>
                </div>
                <div className="history-table-wrap">
                  <table className="history-table">
                    <thead>
                      <tr>
                        {result.columns.map((c, i) => (
                          <th key={i}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.values.length === 0 ? (
                        <tr>
                          <td colSpan={Math.max(1, result.columns.length)} className="history-empty">
                            0 rows returned
                          </td>
                        </tr>
                      ) : (
                        result.values.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td key={ci} className="mono">
                                {cell === null ? 'NULL' : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {expected && passed === false && (
              <div style={{ marginTop: 12 }}>
                <div className="section-label">Expected Output ({expected.values.length} rows)</div>
                <div className="history-table-wrap">
                  <table className="history-table">
                    <thead>
                      <tr>
                        {expected.columns.map((c, i) => (
                          <th key={i}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {expected.values.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td key={ci} className="mono">
                              {cell === null ? 'NULL' : String(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
