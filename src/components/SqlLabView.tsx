import React, { useEffect, useMemo, useRef, useState } from 'react';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Code2,
  Copy,
  Database as DbIcon,
  Download,
  Eye,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { SQL_PROBLEMS, type SqlProblem } from '../../shared/sqlProblems';
import type { ThemeMode } from '../App';
import {
  PLAYGROUND_PRESETS,
  SQL_CHEAT_SHEET,
  appendSqlHistory,
  computeSqlDiff,
  escapeCsvCell,
  explainQueryPlanRow,
  explainSqlError,
  formatSqlBasic,
  loadSavedQueries,
  loadSqlHistory,
  normalizeSqlCell,
  saveSavedQueries,
  type QueryResult,
  type SavedSqlQuery,
  type SqlHistoryItem,
} from '../utils/sqlLabHelpers';
import { ConfirmDialog } from './ConfirmDialog';
import { MarkdownText } from './MarkdownText';
import { ThemeToggle } from './ThemeToggle';
import { clearRoadmapReturn, loadRoadmapReturn } from '../utils/roadmapHelpers';

type SqlTab = 'challenges' | 'playground' | 'visualizer' | 'cheatsheet' | 'workspace';
type VizTopic = 'joins' | 'where_having' | 'union' | 'count_null';

interface SqlLabViewProps {
  theme: ThemeMode;
  onCycleTheme: () => void;
  onBack: () => void;
  onReturnToRoadmap?: (trackId: string) => void;
}

export function sameResults(a: QueryResult, b: QueryResult, exactOrder = false): boolean {
  if (a.columns.length !== b.columns.length) return false;
  if (a.values.length !== b.values.length) return false;
  const rowsA = a.values.map((r) => JSON.stringify(r.map(normalizeSqlCell)));
  const rowsB = b.values.map((r) => JSON.stringify(r.map(normalizeSqlCell)));
  if (exactOrder) return rowsA.every((row, i) => row === rowsB[i]);
  return computeSqlDiff(a, b).exactMatch;
}

function renderCell(cell: unknown): React.ReactNode {
  if (cell === null || cell === undefined) {
    return <span className="sql-null-pill">NULL</span>;
  }
  if (cell === '') {
    return <span className="muted" style={{ fontStyle: 'italic' }}>&quot;&quot; (empty)</span>;
  }
  return String(cell);
}

export const SqlLabView: React.FC<SqlLabViewProps> = ({ theme, onCycleTheme, onBack, onReturnToRoadmap }) => {
  const roadmapReturn = useMemo(() => loadRoadmapReturn(), []);
  const [activeTab, setActiveTab] = useState<SqlTab>('challenges');
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const sqlRef = useRef<SqlJsStatic | null>(null);

  // Challenges state
  const [selectedId, setSelectedId] = useState(SQL_PROBLEMS[0].id);
  const [query, setQuery] = useState(() => {
    try {
      return localStorage.getItem(`codepair:sql-draft:${SQL_PROBLEMS[0].id}`) || SQL_PROBLEMS[0].starterQuery;
    } catch {
      return SQL_PROBLEMS[0].starterQuery;
    }
  });
  const [result, setResult] = useState<QueryResult | null>(null);
  const [expected, setExpected] = useState<QueryResult | null>(null);
  const [passed, setPassed] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planRows, setPlanRows] = useState<string[]>([]);
  const [diffOnly, setDiffOnly] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [sqlSearch, setSqlSearch] = useState('');
  const [sqlDiff, setSqlDiff] = useState<'All' | 'Easy' | 'Medium' | 'Hard'>('All');
  const [sqlTopic, setSqlTopic] = useState('All');
  const [sqlStatus, setSqlStatus] = useState<'All' | 'Solved' | 'Unsolved'>('All');
  const [schemaTables, setSchemaTables] = useState<Array<{ name: string; columns: Array<{ name: string; type: string; pk: boolean; notnull: boolean }> }>>([]);
  const [previewTable, setPreviewTable] = useState<{ name: string; data: QueryResult } | null>(null);

  // AI Mentor state
  const [mentorBusy, setMentorBusy] = useState(false);
  const [mentorReply, setMentorReply] = useState<string | null>(null);
  const [mentorErr, setMentorErr] = useState<string | null>(null);

  // Solved tracking
  const [solvedSqlIds, setSolvedSqlIds] = useState<string[]>(() => {
    try {
      const r = localStorage.getItem('codepair:sql-solved');
      return r ? JSON.parse(r) : [];
    } catch {
      return [];
    }
  });

  // Playground state (isolated live SQLite DB instance!)
  const pgDbRef = useRef<Database | null>(null);
  const [pgPresetId, setPgPresetId] = useState('ecommerce');
  const [pgSql, setPgSql] = useState(PLAYGROUND_PRESETS[1].sampleQuery);
  const [pgResult, setPgResult] = useState<QueryResult | null>(null);
  const [pgError, setPgError] = useState<string | null>(null);
  const [pgTables, setPgTables] = useState<Array<{ name: string; columns: Array<{ name: string; type: string }> }>>([]);
  const [pgResetConfirm, setPgResetConfirm] = useState(false);
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [newTblName, setNewTblName] = useState('custom_items');
  const [newCols, setNewCols] = useState<Array<{ name: string; type: string; pk: boolean; notNull: boolean; unique: boolean }>>([
    { name: 'id', type: 'INTEGER', pk: true, notNull: true, unique: false },
    { name: 'title', type: 'TEXT', pk: false, notNull: true, unique: false },
  ]);

  // Visualizer state
  const [vizTopic, setVizTopic] = useState<VizTopic>('joins');
  const [cheatSearch, setCheatSearch] = useState('');

  // Workspace (Saved queries + history)
  const [savedQueries, setSavedQueries] = useState<SavedSqlQuery[]>(() => loadSavedQueries());
  const [queryHistory, setQueryHistory] = useState<SqlHistoryItem[]>(() => loadSqlHistory());
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  };

  const problem: SqlProblem = SQL_PROBLEMS.find((p) => p.id === selectedId) ?? SQL_PROBLEMS[0];

  // Load remote solved IDs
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

  // Init SQLite WASM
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
      try { pgDbRef.current?.close(); } catch { /* ignore */ }
    };
  }, []);

  // Autosave current challenge query draft
  useEffect(() => {
    try {
      localStorage.setItem(`codepair:sql-draft:${problem.id}`, query);
    } catch {
      // ignore
    }
  }, [problem.id, query]);

  const refreshSchemaFor = (db: Database) => {
    const tRes = db.exec(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`);
    const names = (tRes[0]?.values ?? []).map((r) => String(r[0]));
    return names.map((tName) => {
      const info = db.exec(`PRAGMA table_info("${tName}")`);
      const cols = (info[0]?.values ?? []).map((r) => ({
        name: String(r[1]),
        type: String(r[2] || 'ANY'),
        pk: Number(r[5]) === 1,
        notnull: Number(r[3]) === 1,
      }));
      return { name: tName, columns: cols };
    });
  };

  // Load challenge schema
  useEffect(() => {
    if (!engineReady || !sqlRef.current) return;
    const db = new sqlRef.current.Database();
    try {
      db.run(problem.seedSql);
      setSchemaTables(refreshSchemaFor(db));
      setPreviewTable(null);
    } catch {
      setSchemaTables([]);
    } finally {
      db.close();
    }
  }, [engineReady, problem.seedSql]);

  // Init / reset Playground DB
  const initPlaygroundDb = (presetId: string) => {
    const SQL = sqlRef.current;
    if (!SQL) return;
    try { pgDbRef.current?.close(); } catch { /* ignore */ }
    const preset = PLAYGROUND_PRESETS.find((x) => x.id === presetId) ?? PLAYGROUND_PRESETS[0];
    const db = new SQL.Database();
    if (preset.seedSql.trim()) db.run(preset.seedSql);
    pgDbRef.current = db;
    setPgPresetId(preset.id);
    setPgSql(preset.sampleQuery);
    setPgResult(null);
    setPgError(null);
    setPgTables(refreshSchemaFor(db));
  };

  useEffect(() => {
    if (engineReady && !pgDbRef.current) {
      initPlaygroundDb('ecommerce');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineReady]);

  const selectProblem = (p: SqlProblem) => {
    setSelectedId(p.id);
    let saved = p.starterQuery;
    try {
      saved = localStorage.getItem(`codepair:sql-draft:${p.id}`) || p.starterQuery;
    } catch { /* ignore */ }
    setQuery(saved);
    setResult(null);
    setExpected(null);
    setPassed(null);
    setError(null);
    setPlanRows([]);
    setShowSolution(false);
    setShowHint(false);
    setMentorReply(null);
    setMentorErr(null);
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

  const handlePreviewTable = (tName: string) => {
    try {
      const data = runOnFreshDb(`SELECT * FROM "${tName}" LIMIT 25;`);
      setPreviewTable({ name: tName, data });
    } catch {
      setPreviewTable(null);
    }
  };

  const handleRun = (checkSolution: boolean) => {
    setError(null);
    setPassed(null);
    setPlanRows([]);
    try {
      const actual = runOnFreshDb(query);
      setResult(actual);
      setQueryHistory(
        appendSqlHistory({
          id: `h-${Date.now().toString(36)}`,
          sql: query,
          context: problem.title,
          rows: actual.values.length,
          ok: true,
          at: new Date().toISOString(),
        })
      );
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
      const msg = err instanceof Error ? err.message : 'SQL syntax error.';
      setResult(null);
      setExpected(null);
      setError(msg);
      setQueryHistory(
        appendSqlHistory({
          id: `h-${Date.now().toString(36)}`,
          sql: query,
          context: problem.title,
          rows: 0,
          ok: false,
          error: msg,
          at: new Date().toISOString(),
        })
      );
    }
  };

  const handleExplainPlan = () => {
    try {
      const plan = runOnFreshDb(`EXPLAIN QUERY PLAN ${query.replace(/;\s*$/, '')}`);
      const details = plan.values.map((r) => String(r[3] ?? r[r.length - 1] ?? ''));
      setPlanRows(details);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate query plan.');
    }
  };

  const handleRunPlayground = () => {
    const db = pgDbRef.current;
    if (!db) return;
    setPgError(null);
    try {
      const res = db.exec(pgSql);
      if (res && res.length > 0) {
        const last = res[res.length - 1];
        setPgResult({ columns: last.columns, values: last.values });
        setQueryHistory(
          appendSqlHistory({
            id: `pg-${Date.now().toString(36)}`,
            sql: pgSql,
            context: `Playground: ${pgPresetId}`,
            rows: last.values.length,
            ok: true,
            at: new Date().toISOString(),
          })
        );
      } else {
        setPgResult({ columns: [], values: [] });
        showToast('Statement executed cleanly (0 rows returned).');
      }
      setPgTables(refreshSchemaFor(db));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'SQL error.';
      setPgError(msg);
      setPgResult(null);
    }
  };

  const generatedCreateSql = useMemo(() => {
    const cleanTbl = newTblName.replace(/[^a-zA-Z0-9_]/g, '_') || 'custom_table';
    const defs = newCols
      .filter((c) => c.name.trim())
      .map((c) => {
        const parts = [`"${c.name.replace(/[^a-zA-Z0-9_]/g, '_')}"`, c.type];
        if (c.pk) parts.push('PRIMARY KEY');
        if (c.notNull && !c.pk) parts.push('NOT NULL');
        if (c.unique && !c.pk) parts.push('UNIQUE');
        return `  ${parts.join(' ')}`;
      });
    return `CREATE TABLE "${cleanTbl}" (\n${defs.join(',\n')}\n);`;
  }, [newTblName, newCols]);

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

  const saveCurrentQuery = (sqlText: string, label: string) => {
    const item: SavedSqlQuery = {
      id: `sq-${Date.now().toString(36)}`,
      name: label,
      sql: sqlText,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...savedQueries];
    setSavedQueries(next);
    saveSavedQueries(next);
    showToast(`Saved "${label}" to My Workspace.`);
  };

  const exportResultCsv = (data: QueryResult, filename: string) => {
    const csv = [
      data.columns.map(escapeCsvCell).join(','),
      ...data.values.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportResultJson = (data: QueryResult, filename: string) => {
    const objs = data.values.map((row) =>
      Object.fromEntries(data.columns.map((c, i) => [c, row[i]]))
    );
    const blob = new Blob([JSON.stringify(objs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Live SQLite JOIN & Concept Comparison Engine!
  const vizOutput = useMemo(() => {
    if (!engineReady || !sqlRef.current) return null;
    const db = new sqlRef.current.Database();
    try {
      db.run(`
        CREATE TABLE emp (id INTEGER, name TEXT, dept_id INTEGER);
        CREATE TABLE dept (id INTEGER, dept_name TEXT);
        INSERT INTO emp VALUES (1,'Aarav',10),(2,'Meera',20),(3,'Rohan',NULL),(4,'Diya',30);
        INSERT INTO dept VALUES (10,'Eng'),(20,'Design'),(40,'HR'),(20,'Design-Dup');
        CREATE TABLE scores (grp TEXT, val INTEGER);
        INSERT INTO scores VALUES ('A',10),('A',20),('A',NULL),('B',30),('B',5),('C',NULL);
        CREATE TABLE t1 (x TEXT); INSERT INTO t1 VALUES ('Alpha'),('Beta'),('Alpha');
        CREATE TABLE t2 (x TEXT); INSERT INTO t2 VALUES ('Beta'),('Gamma');
      `);
      const run = (q: string): QueryResult => {
        const res = db.exec(q);
        return res[0] ? { columns: res[0].columns, values: res[0].values } : { columns: [], values: [] };
      };
      if (vizTopic === 'joins') {
        return {
          title: 'Live JOIN Comparison (Duplicate Keys & NULLs)',
          note: 'Notice dept_id=20 appears twice in dept (row multiplicity!), emp Rohan has NULL dept_id, and HR (40) has no employee.',
          panels: [
            { label: 'INNER JOIN (Matched only)', sql: 'SELECT e.name, d.dept_name FROM emp e INNER JOIN dept d ON e.dept_id = d.id;', data: run('SELECT e.name, d.dept_name FROM emp e INNER JOIN dept d ON e.dept_id = d.id;') },
            { label: 'LEFT JOIN (Keep all left rows)', sql: 'SELECT e.name, d.dept_name FROM emp e LEFT JOIN dept d ON e.dept_id = d.id;', data: run('SELECT e.name, d.dept_name FROM emp e LEFT JOIN dept d ON e.dept_id = d.id;') },
            { label: 'LEFT ANTI-JOIN (Unmatched left)', sql: 'SELECT e.name FROM emp e LEFT JOIN dept d ON e.dept_id = d.id WHERE d.id IS NULL;', data: run('SELECT e.name FROM emp e LEFT JOIN dept d ON e.dept_id = d.id WHERE d.id IS NULL;') },
            { label: 'CROSS JOIN (Cartesian product)', sql: 'SELECT e.name, d.dept_name FROM emp e CROSS JOIN dept d;', data: run('SELECT e.name, d.dept_name FROM emp e CROSS JOIN dept d;') },
          ],
        };
      }
      if (vizTopic === 'where_having') {
        return {
          title: 'WHERE (Row Filter) vs HAVING (Group Filter)',
          note: 'WHERE removes individual rows BEFORE grouping; HAVING filters entire groups AFTER aggregation.',
          panels: [
            { label: 'WHERE val >= 10 (Before grouping)', sql: 'SELECT grp, SUM(val) AS total FROM scores WHERE val >= 10 GROUP BY grp;', data: run('SELECT grp, SUM(val) AS total FROM scores WHERE val >= 10 GROUP BY grp;') },
            { label: 'HAVING SUM(val) >= 30 (After grouping)', sql: 'SELECT grp, SUM(val) AS total FROM scores GROUP BY grp HAVING SUM(val) >= 30;', data: run('SELECT grp, SUM(val) AS total FROM scores GROUP BY grp HAVING SUM(val) >= 30;') },
          ],
        };
      }
      if (vizTopic === 'union') {
        return {
          title: 'UNION (Deduplicates) vs UNION ALL (Preserves Duplicates)',
          note: 't1 contains Alpha twice and Beta appears in both t1 and t2.',
          panels: [
            { label: 'UNION (Unique rows)', sql: 'SELECT x FROM t1 UNION SELECT x FROM t2;', data: run('SELECT x FROM t1 UNION SELECT x FROM t2;') },
            { label: 'UNION ALL (All rows kept)', sql: 'SELECT x FROM t1 UNION ALL SELECT x FROM t2;', data: run('SELECT x FROM t1 UNION ALL SELECT x FROM t2;') },
          ],
        };
      }
      return {
        title: 'COUNT(*) vs COUNT(column) — NULL Handling',
        note: 'COUNT(*) counts every row including NULLs. COUNT(val) skips rows where val IS NULL.',
        panels: [
          { label: 'Per-Group COUNT Comparison', sql: 'SELECT grp, COUNT(*) AS count_all, COUNT(val) AS count_non_null FROM scores GROUP BY grp;', data: run('SELECT grp, COUNT(*) AS count_all, COUNT(val) AS count_non_null FROM scores GROUP BY grp;') },
        ],
      };
    } finally {
      db.close();
    }
  }, [engineReady, vizTopic]);

  const diffSummary = useMemo(
    () => (result && expected ? computeSqlDiff(result, expected) : null),
    [result, expected]
  );

  const sqlTopics = useMemo(
    () => Array.from(new Set(SQL_PROBLEMS.map((p) => p.topic))).sort(),
    []
  );

  const filteredProblems = SQL_PROBLEMS.filter((p) => {
    if (sqlDiff !== 'All' && p.difficulty !== sqlDiff) return false;
    if (sqlTopic !== 'All' && p.topic !== sqlTopic) return false;
    if (sqlStatus === 'Solved' && !solvedSqlIds.includes(p.id)) return false;
    if (sqlStatus === 'Unsolved' && solvedSqlIds.includes(p.id)) return false;
    const q = sqlSearch.trim().toLowerCase();
    return !q || `${p.title} ${p.topic} ${p.difficulty}`.toLowerCase().includes(q);
  });

  const filteredCheats = SQL_CHEAT_SHEET.filter((c) => {
    const q = cheatSearch.trim().toLowerCase();
    return !q || `${c.category} ${c.title} ${c.syntax} ${c.note}`.toLowerCase().includes(q);
  });

  return (
    <div className="home-shell">
      {toast && <div className="pc-toast" role="status">{toast}</div>}

      <header className="home-nav">
        <div className="brand">
          <button type="button" className="btn sm" onClick={onBack}>
            <ArrowLeft size={14} /> Home
          </button>
          {roadmapReturn && onReturnToRoadmap && (
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                clearRoadmapReturn();
                onReturnToRoadmap(roadmapReturn.trackId);
              }}
              title={`Return to ${roadmapReturn.trackTitle}`}
            >
              <ArrowLeft size={13} /> {roadmapReturn.trackTitle}
            </button>
          )}
          <div className="brand-icon"><Code2 size={18} /></div>
          <span className="brand-name">SQL Lab</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="lang-pill">{solvedSqlIds.length}/{SQL_PROBLEMS.length} Solved</span>
          <ThemeToggle theme={theme} onCycleTheme={onCycleTheme} />
          <span className="nav-pill">
            <DbIcon size={12} /> {engineReady ? 'SQLite WASM Ready' : 'Loading SQLite…'}
          </span>
        </div>
      </header>

      <main className="home-main">
        {/* Horizontal Tabs */}
        <nav className="pc-tabs" role="tablist" aria-label="SQL Lab sections" style={{ marginBottom: 16 }}>
          {([
            ['challenges', `SQL Challenges (${SQL_PROBLEMS.length})`],
            ['playground', 'SQL Playground'],
            ['visualizer', 'JOIN & SQL Visualizer'],
            ['cheatsheet', 'Cheat Sheet'],
            ['workspace', `My Workspace (${savedQueries.length})`],
          ] as Array<[SqlTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className={`pc-tab ${activeTab === id ? 'active' : ''}`}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* ================= TAB 1: SQL CHALLENGES ================= */}
        {activeTab === 'challenges' && (
          <div className="sql-lab-grid">
            <aside className="history-card sql-sidebar">
              <div style={{ padding: '10px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ position: 'relative' }}>
                  <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--dim)' }} />
                  <input
                    className="input"
                    style={{ fontSize: 12.5, width: '100%', paddingLeft: 28 }}
                    placeholder="Search SQL challenges…"
                    value={sqlSearch}
                    onChange={(e) => setSqlSearch(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {(['All', 'Easy', 'Medium', 'Hard'] as const).map((lvl) => (
                    <button key={lvl} type="button" className={`filter-chip ${sqlDiff === lvl ? 'active' : ''}`} style={{ fontSize: 10.5, padding: '2px 7px' }} onClick={() => setSqlDiff(lvl)}>{lvl}</button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <select className="input sm-select" style={{ fontSize: 11, flex: 1 }} value={sqlTopic} onChange={(e) => setSqlTopic(e.target.value)}>
                    <option value="All">All Topics</option>
                    {sqlTopics.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select className="input sm-select" style={{ fontSize: 11, width: 88 }} value={sqlStatus} onChange={(e) => setSqlStatus(e.target.value as typeof sqlStatus)}>
                    <option value="All">All</option>
                    <option value="Solved">Solved</option>
                    <option value="Unsolved">Unsolved</option>
                  </select>
                </div>
              </div>
              {filteredProblems.map((p) => (
                <button key={p.id} type="button" className={`sql-prob-btn ${p.id === selectedId ? 'active' : ''}`} onClick={() => selectProblem(p)}>
                  <div>
                    <div className="cell-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      {solvedSqlIds.includes(p.id) && <CheckCircle2 size={12} color="#10b981" />}
                      {p.title}
                    </div>
                    <div className="cell-sub">{p.topic}</div>
                  </div>
                  <span className={`diff-badge ${p.difficulty.toLowerCase()}`}>{p.difficulty}</span>
                </button>
              ))}
            </aside>

            <section className="history-card sql-main">
              <div className="rubric-header" style={{ padding: '0 0 12px' }}>
                <div>
                  <div className="rubric-title">{problem.title}</div>
                  <div className="rubric-sub">{problem.topic}</div>
                </div>
                <span className={`diff-badge ${problem.difficulty.toLowerCase()}`}>{problem.difficulty}</span>
              </div>

              <p className="pv-prompt" style={{ marginBottom: 8 }}>{problem.prompt}</p>

              {/* Interactive Schema Explorer */}
              <div className="example-box" style={{ fontSize: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  <strong><Table2 size={13} style={{ verticalAlign: -2 }} /> Interactive Schema Explorer</strong>
                  <span className="muted" style={{ fontSize: 11 }}>Click Preview Data to inspect real SQLite rows</span>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {schemaTables.map((t) => (
                    <div key={t.name} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 11.5, minWidth: 190 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ color: 'var(--accent)' }}>{t.name}</strong>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button type="button" className="btn sm" style={{ padding: '1px 6px', fontSize: 10 }} onClick={() => handlePreviewTable(t.name)}>Preview</button>
                          <button type="button" className="btn sm" style={{ padding: '1px 6px', fontSize: 10 }} onClick={() => setQuery(`SELECT * FROM ${t.name} LIMIT 10;`)}>SELECT</button>
                        </div>
                      </div>
                      <div style={{ color: 'var(--muted)', marginTop: 4, fontFamily: 'var(--mono)', fontSize: 11 }}>
                        {t.columns.map((c) => `${c.name}: ${c.type}${c.pk ? ' [PK]' : ''}${c.notnull ? '*' : ''}`).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
                {previewTable && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong>Table Preview: <code>{previewTable.name}</code> ({previewTable.data.values.length} rows)</strong>
                      <button type="button" className="btn sm" style={{ padding: '1px 6px', fontSize: 10 }} onClick={() => setPreviewTable(null)}><X size={11} /></button>
                    </div>
                    <div className="history-table-wrap">
                      <table className="history-table">
                        <thead><tr>{previewTable.data.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
                        <tbody>
                          {previewTable.data.values.map((r, ri) => (
                            <tr key={ri}>{r.map((c, ci) => <td key={ci} className="mono">{renderCell(c)}</td>)}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {engineError && <div className="form-error">{engineError}</div>}

              <textarea
                className="input sql-editor"
                rows={7}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleRun(false);
                  }
                }}
                spellCheck={false}
                aria-label="SQL Query Editor"
              />

              {/* Grouped Action Bar */}
              <div className="sql-actions" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn sm primary" disabled={!engineReady} onClick={() => handleRun(true)}>
                    <CheckCircle2 size={13} /> Check Solution
                  </button>
                  <button type="button" className="btn sm" disabled={!engineReady} onClick={() => handleRun(false)} title="Shortcut: Ctrl+Enter">
                    <Play size={13} /> Run Query
                  </button>
                  <button type="button" className="btn sm" onClick={() => setQuery(formatSqlBasic(query))}>Format</button>
                  <button type="button" className="btn sm" disabled={!engineReady} onClick={handleExplainPlan}>EXPLAIN Plan</button>
                  <button type="button" className="btn sm" onClick={() => saveCurrentQuery(query, problem.title)}><Bookmark size={12} /> Save</button>
                  <button type="button" className="btn sm" onClick={() => { setQuery(problem.starterQuery); setResult(null); setExpected(null); setPassed(null); setError(null); }}>
                    <RotateCcw size={13} /> Reset
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn sm" onClick={() => setShowHint((v) => !v)}>{showHint ? 'Hide Hint' : 'Hint'}</button>
                  <button type="button" className="btn sm" onClick={() => setShowSolution((v) => !v)}><Eye size={13} /> {showSolution ? 'Hide Solution' : 'Solution'}</button>
                  <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askSqlMentor('hint')}><Sparkles size={13} /> AI Hint</button>
                  <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askSqlMentor('explain')}>Explain</button>
                  <button type="button" className="btn sm" disabled={mentorBusy} onClick={() => askSqlMentor('optimize')}>Optimize</button>
                </div>
              </div>

              {showHint && <div className="resume-hint" style={{ marginTop: 8 }}><strong>Hint:</strong> {problem.hint}</div>}
              {showSolution && <pre className="solution-box">{problem.solutionQuery}</pre>}
              {mentorErr && <div className="form-error" style={{ marginTop: 8 }}>{mentorErr}</div>}
              {mentorReply && (
                <div className="ai-review-box" style={{ marginTop: 10 }}>
                  <div className="ai-review-head"><span><Sparkles size={12} /> AI SQL Tutor</span></div>
                  <div className="ai-review-body"><MarkdownText text={mentorReply} /></div>
                </div>
              )}

              {planRows.length > 0 && (
                <div className="example-box" style={{ marginTop: 10, fontSize: 12 }}>
                  <strong>SQLite EXPLAIN QUERY PLAN</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 6 }}>
                    {planRows.map((d, i) => (
                      <div key={i} style={{ padding: '6px 9px', borderRadius: 7, background: 'var(--surface)', border: '1px solid var(--border)' }}>
                        <code style={{ fontSize: 11.5 }}>{d}</code>
                        <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{explainQueryPlanRow(d)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Friendly SQL Error Explainer */}
              {error && (() => {
                const exp = explainSqlError(error);
                return (
                  <div className="vz2-mycode-alert warn" style={{ marginTop: 10, flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                    <strong>{exp.concept}: {exp.summary}</strong>
                    <span style={{ fontSize: 12 }}>Tip: {exp.suggestion}</span>
                    <code style={{ fontSize: 11, opacity: 0.85 }}>SQLite: {error}</code>
                  </div>
                );
              })()}

              {/* Detailed Solution Diff Feedback */}
              {passed !== null && diffSummary && (
                <div className={`mcq-exp ${passed ? 'ok' : 'bad'}`} style={{ marginTop: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {passed ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                      <strong>{passed ? 'Accepted!' : 'Mismatch:'}</strong> {diffSummary.message}
                    </span>
                    {!passed && (
                      <button type="button" className="btn sm" onClick={() => setDiffOnly((v) => !v)}>
                        {diffOnly ? 'Show Full Tables' : 'Differences Only'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Side-by-Side Result Comparison */}
              {result && (
                <div className={expected && !passed ? 'p1-dual-grid' : ''} style={{ marginTop: 10 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                      <div className="section-label" style={{ margin: 0 }}>Your Output ({result.values.length} rows)</div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button type="button" className="btn sm" onClick={() => exportResultCsv(result, `${problem.id}.csv`)}>CSV</button>
                        <button type="button" className="btn sm" onClick={() => exportResultJson(result, `${problem.id}.json`)}>JSON</button>
                      </div>
                    </div>
                    <div className="history-table-wrap">
                      <table className="history-table">
                        <thead><tr>{result.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
                        <tbody>
                          {(diffOnly && diffSummary ? diffSummary.extraRows : result.values).length === 0 ? (
                            <tr><td colSpan={Math.max(1, result.columns.length)} className="history-empty">{diffOnly ? 'No extra rows.' : '0 rows returned'}</td></tr>
                          ) : (
                            (diffOnly && diffSummary ? diffSummary.extraRows : result.values).map((row, ri) => (
                              <tr key={ri}>{row.map((cell, ci) => <td key={ci} className="mono">{renderCell(cell)}</td>)}</tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {expected && passed === false && (
                    <div>
                      <div className="section-label" style={{ margin: '0 0 6px' }}>Expected Output ({expected.values.length} rows)</div>
                      <div className="history-table-wrap">
                        <table className="history-table">
                          <thead><tr>{expected.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
                          <tbody>
                            {(diffOnly && diffSummary ? diffSummary.missingRows : expected.values).length === 0 ? (
                              <tr><td colSpan={Math.max(1, expected.columns.length)} className="history-empty">No missing rows.</td></tr>
                            ) : (
                              (diffOnly && diffSummary ? diffSummary.missingRows : expected.values).map((row, ri) => (
                                <tr key={ri}>{row.map((cell, ci) => <td key={ci} className="mono">{renderCell(cell)}</td>)}</tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================= TAB 2: SQL PLAYGROUND ================= */}
        {activeTab === 'playground' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="history-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <strong style={{ fontSize: 13 }}>Starter Database:</strong>
                {PLAYGROUND_PRESETS.map((pr) => (
                  <button key={pr.id} type="button" className={`filter-chip ${pgPresetId === pr.id ? 'active' : ''}`} onClick={() => initPlaygroundDb(pr.id)}>
                    {pr.name}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn sm primary" onClick={() => setTableModalOpen(true)}><Plus size={13} /> Visual Table Creator</button>
                <button type="button" className="btn sm" onClick={() => setPgResetConfirm(true)}><RotateCcw size={13} /> Reset DB</button>
              </div>
            </div>

            <div className="p1-dual-grid" style={{ gridTemplateColumns: 'minmax(0, 260px) minmax(0, 1fr)' }}>
              <aside className="history-card" style={{ padding: 12 }}>
                <strong style={{ fontSize: 13 }}>Tables ({pgTables.length})</strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                  {pgTables.length === 0 ? (
                    <span className="muted" style={{ fontSize: 12 }}>No tables yet. Run CREATE TABLE or use Visual Table Creator.</span>
                  ) : (
                    pgTables.map((t) => (
                      <div key={t.name} style={{ padding: 8, borderRadius: 8, background: 'var(--surface-2)', fontSize: 11.5 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ color: 'var(--accent)' }}>{t.name}</strong>
                          <button type="button" className="btn sm" style={{ padding: '1px 5px', fontSize: 10 }} onClick={() => setPgSql(`SELECT * FROM "${t.name}" LIMIT 50;`)}>SELECT</button>
                        </div>
                        <div className="muted mono" style={{ fontSize: 10.5, marginTop: 3 }}>
                          {t.columns.map((c) => `${c.name} (${c.type})`).join(', ')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </aside>

              <section className="history-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="muted" style={{ fontSize: 12 }}>Isolated in-browser SQLite dialect (supports CTEs, Window Functions, Transactions, DDL/DML).</div>
                <textarea className="input sql-editor" rows={8} value={pgSql} onChange={(e) => setPgSql(e.target.value)} spellCheck={false} />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn sm primary" disabled={!engineReady} onClick={handleRunPlayground}><Play size={13} /> Run in Sandbox</button>
                  <button type="button" className="btn sm" onClick={() => setPgSql(formatSqlBasic(pgSql))}>Format</button>
                  <button type="button" className="btn sm" onClick={() => saveCurrentQuery(pgSql, `Playground (${pgPresetId})`)}><Bookmark size={12} /> Save Query</button>
                  {pgResult && pgResult.columns.length > 0 && (
                    <button type="button" className="btn sm" onClick={() => exportResultCsv(pgResult, `playground-${pgPresetId}.csv`)}><Download size={12} /> Export CSV</button>
                  )}
                </div>
                {pgError && <div className="form-error">{pgError}</div>}
                {pgResult && (
                  <div className="history-table-wrap">
                    <table className="history-table">
                      <thead><tr>{pgResult.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
                      <tbody>
                        {pgResult.values.length === 0 ? (
                          <tr><td colSpan={Math.max(1, pgResult.columns.length)} className="history-empty">Query succeeded (0 rows returned).</td></tr>
                        ) : (
                          pgResult.values.map((r, ri) => (
                            <tr key={ri}>{r.map((c, ci) => <td key={ci} className="mono">{renderCell(c)}</td>)}</tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ================= TAB 3: JOIN & SQL VISUALIZER ================= */}
        {activeTab === 'visualizer' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {([
                ['joins', 'JOIN Comparison'],
                ['where_having', 'WHERE vs HAVING'],
                ['union', 'UNION vs UNION ALL'],
                ['count_null', 'COUNT(*) vs COUNT(col)'],
              ] as Array<[VizTopic, string]>).map(([k, label]) => (
                <button key={k} type="button" className={`filter-chip ${vizTopic === k ? 'active' : ''}`} onClick={() => setVizTopic(k)}>{label}</button>
              ))}
            </div>
            {vizOutput && (
              <>
                <div className="history-card" style={{ padding: 14 }}>
                  <strong style={{ fontSize: 16 }}>{vizOutput.title}</strong>
                  <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>{vizOutput.note}</p>
                </div>
                <div className="p1-dual-grid">
                  {vizOutput.panels.map((p) => (
                    <div key={p.label} className="history-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: 14 }}>{p.label}</strong>
                        <span className="lang-pill mono">{p.data.values.length} rows</span>
                      </div>
                      <pre className="example-box" style={{ fontSize: 11.5, margin: 0, whiteSpace: 'pre-wrap' }}>{p.sql}</pre>
                      <div className="history-table-wrap">
                        <table className="history-table">
                          <thead><tr>{p.data.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
                          <tbody>
                            {p.data.values.map((r, ri) => (
                              <tr key={ri}>{r.map((c, ci) => <td key={ci} className="mono">{renderCell(c)}</td>)}</tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ================= TAB 4: CHEAT SHEET ================= */}
        {activeTab === 'cheatsheet' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input className="input" style={{ maxWidth: 360 }} placeholder="Search SQL cheat sheet…" value={cheatSearch} onChange={(e) => setCheatSearch(e.target.value)} />
            <div className="p1-dual-grid">
              {filteredCheats.map((c) => (
                <div key={c.title} className="history-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="lang-pill" style={{ fontSize: 10.5 }}>{c.category}</span>
                    <button
                      type="button"
                      className="btn sm primary"
                      onClick={() => { setPgSql(c.example); setActiveTab('playground'); }}
                    >
                      <BookOpen size={12} /> Try in Playground
                    </button>
                  </div>
                  <strong style={{ fontSize: 14.5 }}>{c.title}</strong>
                  <pre className="example-box" style={{ fontSize: 11.5, margin: 0, whiteSpace: 'pre-wrap' }}>{c.syntax}</pre>
                  <span className="muted" style={{ fontSize: 12.5 }}>{c.note}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= TAB 5: MY WORKSPACE ================= */}
        {activeTab === 'workspace' && (
          <div className="p1-dual-grid">
            <div className="history-card" style={{ padding: 14 }}>
              <strong style={{ fontSize: 15 }}>Saved Queries ({savedQueries.length})</strong>
              {savedQueries.length === 0 ? (
                <div className="history-empty">No saved queries yet. Click Save in Challenges or Playground.</div>
              ) : (
                <div className="dash-mini-list" style={{ marginTop: 10 }}>
                  {savedQueries.map((s) => (
                    <div key={s.id} className="dash-mini-row">
                      <div style={{ minWidth: 0 }}>
                        <strong style={{ fontSize: 13 }}>{s.name}</strong>
                        <div className="muted mono" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 280 }}>{s.sql}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button type="button" className="btn sm primary" onClick={() => { setPgSql(s.sql); setActiveTab('playground'); }}>Open</button>
                        <button type="button" className="btn sm" onClick={() => { navigator.clipboard?.writeText(s.sql); showToast('Copied SQL.'); }}><Copy size={12} /></button>
                        <button type="button" className="icon-pill danger" onClick={() => { const next = savedQueries.filter((x) => x.id !== s.id); setSavedQueries(next); saveSavedQueries(next); }}><Trash2 size={12} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="history-card" style={{ padding: 14 }}>
              <strong style={{ fontSize: 15 }}>Recent Query History ({queryHistory.length})</strong>
              {queryHistory.length === 0 ? (
                <div className="history-empty">Run any query to build your local history.</div>
              ) : (
                <div className="dash-mini-list" style={{ marginTop: 10 }}>
                  {queryHistory.slice(0, 15).map((h) => (
                    <div key={h.id} className="dash-mini-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <span className={h.ok ? 'chip-green' : 'lang-pill'} style={{ fontSize: 10 }}>{h.ok ? `${h.rows} rows` : 'Error'}</span>
                          <strong style={{ fontSize: 12.5 }}>{h.context}</strong>
                        </div>
                        <div className="muted mono" style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 280 }}>{h.sql}</div>
                      </div>
                      <button type="button" className="btn sm" onClick={() => { setPgSql(h.sql); setActiveTab('playground'); }}>Reopen</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Visual Table Creator Modal */}
      {tableModalOpen && (
        <div className="vz2-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setTableModalOpen(false)}>
          <div className="vz2-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 580 }}>
            <div className="vz2-modal-head">
              <h3 style={{ margin: 0, fontSize: 17 }}>Visual Table Creator</h3>
              <button type="button" className="btn sm" onClick={() => setTableModalOpen(false)}><X size={14} /></button>
            </div>
            <div className="vz2-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label className="field"><span>Table Name</span><input className="input mono" value={newTblName} onChange={(e) => setNewTblName(e.target.value)} /></label>
              {newCols.map((c, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input className="input mono" style={{ flex: 2, minWidth: 110 }} value={c.name} placeholder="column" onChange={(e) => setNewCols((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} />
                  <select className="input sm-select" value={c.type} onChange={(e) => setNewCols((prev) => prev.map((x, i) => i === idx ? { ...x, type: e.target.value } : x))}>
                    <option value="INTEGER">INTEGER</option>
                    <option value="TEXT">TEXT</option>
                    <option value="REAL">REAL</option>
                    <option value="BLOB">BLOB</option>
                  </select>
                  <label style={{ fontSize: 11.5 }}><input type="checkbox" checked={c.pk} onChange={(e) => setNewCols((prev) => prev.map((x, i) => i === idx ? { ...x, pk: e.target.checked } : x))} /> PK</label>
                  <label style={{ fontSize: 11.5 }}><input type="checkbox" checked={c.notNull} onChange={(e) => setNewCols((prev) => prev.map((x, i) => i === idx ? { ...x, notNull: e.target.checked } : x))} /> NN</label>
                  <label style={{ fontSize: 11.5 }}><input type="checkbox" checked={c.unique} onChange={(e) => setNewCols((prev) => prev.map((x, i) => i === idx ? { ...x, unique: e.target.checked } : x))} /> UQ</label>
                  <button type="button" className="icon-pill danger" onClick={() => setNewCols((prev) => prev.filter((_, i) => i !== idx))} disabled={newCols.length <= 1}><X size={12} /></button>
                </div>
              ))}
              <button type="button" className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setNewCols((p) => [...p, { name: `col_${p.length + 1}`, type: 'TEXT', pk: false, notNull: false, unique: false }])}>+ Add Column</button>
              <pre className="example-box" style={{ fontSize: 11.5, margin: 0 }}>{generatedCreateSql}</pre>
            </div>
            <div className="vz2-modal-foot">
              <button type="button" className="btn sm" onClick={() => setTableModalOpen(false)}>Cancel</button>
              <button
                type="button"
                className="btn sm primary"
                onClick={() => {
                  const db = pgDbRef.current;
                  if (!db) return;
                  try {
                    db.run(generatedCreateSql);
                    setPgTables(refreshSchemaFor(db));
                    setPgSql(`SELECT * FROM "${newTblName.replace(/[^a-zA-Z0-9_]/g, '_')}";`);
                    setTableModalOpen(false);
                    showToast(`Created table "${newTblName}".`);
                  } catch (e) {
                    setPgError(e instanceof Error ? e.message : 'Unable to create table.');
                  }
                }}
              >
                Create Table
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pgResetConfirm}
        title="Reset Playground Database?"
        message="This drops all custom tables and rows inside your temporary SQLite sandbox and reloads the selected starter preset."
        confirmLabel="Reset Database"
        danger
        onConfirm={() => { initPlaygroundDb(pgPresetId); setPgResetConfirm(false); }}
        onCancel={() => setPgResetConfirm(false)}
      />
    </div>
  );
};
