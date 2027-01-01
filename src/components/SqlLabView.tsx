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
  Sparkles,
  XCircle,
} from 'lucide-react';
import { SQL_PROBLEMS, type SqlProblem } from '../../shared/sqlProblems';
import { MarkdownText } from './MarkdownText';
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
  const [showHint, setShowHint] = useState(false);
  const [sqlSearch, setSqlSearch] = useState('');
  const [sqlDiff, setSqlDiff] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [schemaTables, setSchemaTables] = useState<Array<{ name: string; columns: Array<{ name: string; type: string; pk: boolean }> }>>([]);
  const [mentorBusy, setMentorBusy] = useState(false);
  const [mentorReply, setMentorReply] = useState<string | null>(null);
  const [mentorErr, setMentorErr] = useState<string | null>(null);
  const [solvedSqlIds, setSolvedSqlIds] = useState<string[]>(() => {
    try {
      const r = localStorage.getItem('codepair:sql-solved');
      return r ? JSON.parse(r) : [];
    } catch {
      return [];
    }
  });

  const sqlRef = useRef<SqlJsStatic | null>(null);
  const problem: SqlProblem =
    SQL_PROBLEMS.find((p) => p.id === selectedId) ?? SQL_PROBLEMS[0];

  useEffect(() => {
    fetch('/api/progress', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const remote: unknown = d?.progress?.sql?.solvedIds;
        if (Array.isArray(remote) && remote.length > 0) {
          setSolvedSqlIds((prev) => {
            const merged = Array.from(new Set([...prev, ...remote.map(String)]));
            try { localStorage.setItem('codepair:sql-solved', JSON.stringify(merged)); } catch { /* ignore */ }
            return merged;
          });
        }
      })
      .catch(() => {});
  }, []);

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
    setMentorReply(null);
    setMentorErr(null);
  };

  useEffect(() => {
    if (!engineReady || !sqlRef.current) return;
    const db = new sqlRef.current.Database();
    try {
      db.run(problem.seedSql);
      const tRes = db.exec(`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`);
      const names = (tRes[0]?.values ?? []).map((r) => String(r[0]));
      const tables = names.map((tName) => {
        const info = db.exec(`PRAGMA table_info(${tName})`);
        const cols = (info[0]?.values ?? []).map((r) => ({
          name: String(r[1]),
          type: String(r[2] || 'ANY'),
          pk: Number(r[5]) === 1,
        }));
        return { name: tName, columns: cols };
      });
      setSchemaTables(tables);
    } catch {
      setSchemaTables([]);
    } finally {
      db.close();
    }
  }, [engineReady, problem.seedSql]);

  const askSqlMentor = async (mode: 'hint' | 'explain' | 'optimize') => {
    setMentorBusy(true);
    setMentorErr(null);
    try {
      const res = await fetch('/api/ai/sql-mentor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: problem.prompt,
          schemaSummary: problem.schemaSummary,
          query,
          mode,
          errorText: error || (passed === false ? 'Query output did not match expected result set.' : undefined),
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || d.error || 'AI SQL Mentor unavailable.');
      setMentorReply(d.review || null);
    } catch (e) {
      setMentorErr(e instanceof Error ? e.message : 'Unable to reach AI SQL Mentor.');
    } finally {
      setMentorBusy(false);
    }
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
        const ok = sameResults(actual, exp);
        setPassed(ok);
        if (ok) {
          setSolvedSqlIds((prev) => {
            if (prev.includes(problem.id)) return prev;
            const next = [...prev, problem.id];
            try { localStorage.setItem('codepair:sql-solved', JSON.stringify(next)); } catch { /* ignore */ }
            fetch('/api/progress/sql', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ payload: { solvedIds: next } }),
            }).catch(() => {});
            return next;
          });
        }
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
            <div style={{ padding: '10px 10px 8px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <input
                className="input"
                style={{ fontSize: 12.5 }}
                placeholder="Search SQL challenges…"
                value={sqlSearch}
                onChange={(e) => setSqlSearch(e.target.value)}
                aria-label="Search SQL challenges"
              />
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {(['All', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={`filter-chip ${sqlDiff === lvl ? 'active' : ''}`}
                    style={{ fontSize: 10.5, padding: '2px 7px' }}
                    onClick={() => setSqlDiff(lvl)}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
            {SQL_PROBLEMS.filter((p) => {
              if (sqlDiff !== 'All' && p.difficulty !== sqlDiff) return false;
              const q = sqlSearch.trim().toLowerCase();
              if (!q) return true;
              return `${p.title} ${p.topic}`.toLowerCase().includes(q);
            }).map((p) => (
              <button
                key={p.id}
                type="button"
                className={`sql-prob-btn ${p.id === selectedId ? 'active' : ''}`}
                onClick={() => {
                  setShowHint(false);
                  selectProblem(p);
                }}
              >
                <div>
                  <div className="cell-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {solvedSqlIds.includes(p.id) && <CheckCircle2 size={12} color="#10b981" />}
                    {p.title}
                  </div>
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
              <strong>Schema ({solvedSqlIds.length}/{SQL_PROBLEMS.length} solved):</strong> {problem.schemaSummary}
              {schemaTables.length > 0 && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
                  {schemaTables.map((t) => (
                    <div key={t.name} style={{ padding: '6px 9px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 11 }}>
                      <strong style={{ color: 'var(--accent)' }}>{t.name}</strong>
                      <div style={{ color: 'var(--muted)', marginTop: 2 }}>
                        {t.columns.map((c) => `${c.name}: ${c.type}${c.pk ? ' [PK]' : ''}`).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div style={{ marginTop: 8 }}>
              <button type="button" className="btn sm" onClick={() => setShowHint((v) => !v)}>
                {showHint ? 'Hide Hint' : 'Reveal Hint'}
              </button>
              {showHint && (
                <div className="resume-hint" style={{ marginTop: 6 }}>
                  <strong>Hint:</strong> {problem.hint}
                </div>
              )}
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
              <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askSqlMentor('hint')}>
                <Sparkles size={13} /> AI Hint
              </button>
              <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askSqlMentor('explain')}>
                Explain
              </button>
              <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askSqlMentor('optimize')}>
                Optimize
              </button>
            </div>

            {mentorErr && <div className="form-error" style={{ marginTop: 8 }}>{mentorErr}</div>}
            {mentorReply && (
              <div className="ai-review-box" style={{ marginTop: 10 }}>
                <div className="ai-review-head"><span><Sparkles size={12} /> AI SQL Mentor</span></div>
                <div className="ai-review-body"><MarkdownText text={mentorReply} /></div>
              </div>
            )}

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
