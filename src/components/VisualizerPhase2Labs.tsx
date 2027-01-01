import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, Search, Trash2 } from 'lucide-react';

export type Phase2LabKey = 'hash-table' | 'lru-cache' | 'avl-tree' | 'trie';

// ============================================================
// AVL Tree Pure Helpers (LL, RR, LR, RL rotations + balance factor)
// ============================================================
interface AvlNode {
  val: number;
  h: number;
  left: AvlNode | null;
  right: AvlNode | null;
}

const avlH = (n: AvlNode | null) => (n ? n.h : 0);
const avlBf = (n: AvlNode | null) => (n ? avlH(n.left) - avlH(n.right) : 0);
const makeAvl = (val: number, left: AvlNode | null = null, right: AvlNode | null = null): AvlNode => ({
  val,
  left,
  right,
  h: 1 + Math.max(avlH(left), avlH(right)),
});

function rotRight(y: AvlNode): AvlNode {
  const x = y.left!;
  const T2 = x.right;
  return makeAvl(x.val, x.left, makeAvl(y.val, T2, y.right));
}

function rotLeft(x: AvlNode): AvlNode {
  const y = x.right!;
  const T2 = y.left;
  return makeAvl(y.val, makeAvl(x.val, x.left, T2), y.right);
}

function insertAvl(root: AvlNode | null, val: number, log: string[]): AvlNode {
  if (!root) return makeAvl(val);
  let node: AvlNode;
  if (val < root.val) node = makeAvl(root.val, insertAvl(root.left, val, log), root.right);
  else if (val > root.val) node = makeAvl(root.val, root.left, insertAvl(root.right, val, log));
  else return root;

  const bf = avlBf(node);
  if (bf > 1 && val < node.left!.val) {
    log.push(`LL Rotation at node ${node.val} (BF=${bf})`);
    return rotRight(node);
  }
  if (bf < -1 && val > node.right!.val) {
    log.push(`RR Rotation at node ${node.val} (BF=${bf})`);
    return rotLeft(node);
  }
  if (bf > 1 && val > node.left!.val) {
    log.push(`LR Rotation at node ${node.val} (BF=${bf})`);
    return rotRight(makeAvl(node.val, rotLeft(node.left!), node.right));
  }
  if (bf < -1 && val < node.right!.val) {
    log.push(`RL Rotation at node ${node.val} (BF=${bf})`);
    return rotLeft(makeAvl(node.val, node.left, rotRight(node.right!)));
  }
  return node;
}

function layoutAvl(
  node: AvlNode | null,
  x: number,
  y: number,
  dx: number,
  nodes: Array<{ val: number; x: number; y: number; h: number; bf: number }>,
  edges: Array<{ x1: number; y1: number; x2: number; y2: number }>
) {
  if (!node) return;
  nodes.push({ val: node.val, x, y, h: node.h, bf: avlBf(node) });
  if (node.left) {
    edges.push({ x1: x, y1: y, x2: x - dx, y2: y + 58 });
    layoutAvl(node.left, x - dx, y + 58, Math.max(30, dx * 0.54), nodes, edges);
  }
  if (node.right) {
    edges.push({ x1: x, y1: y, x2: x + dx, y2: y + 58 });
    layoutAvl(node.right, x + dx, y + 58, Math.max(30, dx * 0.54), nodes, edges);
  }
}

// ============================================================
// Trie Pure Helpers
// ============================================================
interface TrieNode {
  ch: string;
  end: boolean;
  children: Record<string, TrieNode>;
}

function buildTrie(words: string[]): TrieNode {
  const root: TrieNode = { ch: '∅', end: false, children: {} };
  for (const w of words) {
    let cur = root;
    for (const c of w.toLowerCase()) {
      if (!cur.children[c]) cur.children[c] = { ch: c, end: false, children: {} };
      cur = cur.children[c];
    }
    cur.end = true;
  }
  return root;
}

// ============================================================
// Hash Table Types
// ============================================================
type CollisionMode = 'chaining' | 'linear' | 'quadratic' | 'double';

export const VisualizerPhase2Labs: React.FC<{ lab: Phase2LabKey }> = ({ lab }) => {
  // Hash Table State
  const [htSize, setHtSize] = useState(7);
  const [htMode, setHtMode] = useState<CollisionMode>('chaining');
  const [htKeys, setHtKeys] = useState<number[]>([12, 19, 5, 26, 33]);
  const [htInput, setHtInput] = useState('14');
  const [htProbePath, setHtProbePath] = useState<number[]>([]);
  const [htMsg, setHtMsg] = useState('Insert or search integer keys to inspect buckets, collisions, and load factor.');

  const hashState = useMemo(() => {
    const h1 = (k: number) => ((k % htSize) + htSize) % htSize;
    const h2 = (k: number) => 1 + (((k % (htSize - 1)) + (htSize - 1)) % (htSize - 1));
    let collisions = 0;

    if (htMode === 'chaining') {
      const buckets: number[][] = Array.from({ length: htSize }, () => []);
      for (const k of htKeys) {
        const idx = h1(k);
        if (buckets[idx].length > 0) collisions++;
        if (!buckets[idx].includes(k)) buckets[idx].push(k);
      }
      return { buckets, collisions, placed: htKeys.length, dropped: [] as number[] };
    }

    const slots: Array<number | null> = Array.from({ length: htSize }, () => null);
    const dropped: number[] = [];
    let placed = 0;
    for (const k of htKeys) {
      let done = false;
      for (let i = 0; i < htSize; i++) {
        const idx =
          htMode === 'linear'
            ? (h1(k) + i) % htSize
            : htMode === 'quadratic'
              ? (h1(k) + i * i) % htSize
              : (h1(k) + i * h2(k)) % htSize;
        if (slots[idx] === null || slots[idx] === k) {
          if (slots[idx] === null) { slots[idx] = k; placed++; }
          done = true;
          break;
        }
        collisions++;
      }
      if (!done) dropped.push(k);
    }
    return {
      buckets: slots.map((s) => (s === null ? [] : [s])),
      collisions,
      placed,
      dropped,
    };
  }, [htKeys, htSize, htMode]);

  const handleHtSearch = () => {
    const k = Number(htInput);
    if (!Number.isInteger(k)) { setHtMsg('Enter a valid integer key.'); return; }
    const h1 = ((k % htSize) + htSize) % htSize;
    const h2 = 1 + (((k % (htSize - 1)) + (htSize - 1)) % (htSize - 1));
    if (htMode === 'chaining') {
      setHtProbePath([h1]);
      const found = hashState.buckets[h1].includes(k);
      setHtMsg(found ? `Found key ${k} in bucket [${h1}] (h(${k}) = ${k} mod ${htSize}).` : `Key ${k} not found in bucket [${h1}].`);
      return;
    }
    const path: number[] = [];
    let foundIdx = -1;
    for (let i = 0; i < htSize; i++) {
      const idx = htMode === 'linear' ? (h1 + i) % htSize : htMode === 'quadratic' ? (h1 + i * i) % htSize : (h1 + i * h2) % htSize;
      path.push(idx);
      if (hashState.buckets[idx][0] === k) { foundIdx = idx; break; }
      if (hashState.buckets[idx].length === 0) break;
    }
    setHtProbePath(path);
    setHtMsg(foundIdx >= 0 ? `Found ${k} at slot [${foundIdx}] after probing [${path.join(' → ')}].` : `Key ${k} not found (probed [${path.join(' → ')}]).`);
  };

  // LRU Cache State
  const [lruCap, setLruCap] = useState(4);
  const [lruEntries, setLruEntries] = useState<Array<{ key: string; val: string }>>([
    { key: 'D', val: '40' },
    { key: 'C', val: '30' },
    { key: 'A', val: '10' },
  ]);
  const [lruKey, setLruKey] = useState('B');
  const [lruVal, setLruVal] = useState('20');
  const [lruLog, setLruLog] = useState<string[]>(['Initialized LRU cache with capacity 4 (left = MRU, right = LRU).']);
  const [lruHits, setLruHits] = useState(0);
  const [lruMisses, setLruMisses] = useState(0);

  const lruPut = () => {
    const k = lruKey.trim();
    if (!k) return;
    const exists = lruEntries.some((e) => e.key === k);
    let next = [{ key: k, val: lruVal }, ...lruEntries.filter((e) => e.key !== k)];
    let note = `put("${k}", "${lruVal}") → ${exists ? 'updated & moved to MRU' : 'inserted at MRU'}`;
    if (next.length > lruCap) {
      const evicted = next.pop()!;
      note += ` · Evicted LRU "${evicted.key}"`;
    }
    setLruEntries(next);
    setLruLog((l) => [note, ...l].slice(0, 8));
  };

  const lruGet = () => {
    const k = lruKey.trim();
    const hit = lruEntries.find((e) => e.key === k);
    if (!hit) {
      setLruMisses((m) => m + 1);
      setLruLog((l) => [`get("${k}") → MISS (-1)`, ...l].slice(0, 8));
      return;
    }
    setLruHits((h) => h + 1);
    setLruEntries([hit, ...lruEntries.filter((e) => e.key !== k)]);
    setLruLog((l) => [`get("${k}") → HIT ("${hit.val}") · moved to MRU`, ...l].slice(0, 8));
  };

  // AVL Tree State
  const [avlValues, setAvlValues] = useState<number[]>([30, 20, 40, 10, 25]);
  const [avlInput, setAvlInput] = useState('5');
  const avlBuilt = useMemo(() => {
    let root: AvlNode | null = null;
    const rotations: string[] = [];
    for (const v of avlValues) root = insertAvl(root, v, rotations);
    const nodes: Array<{ val: number; x: number; y: number; h: number; bf: number }> = [];
    const edges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    layoutAvl(root, 260, 34, 120, nodes, edges);
    return { nodes, edges, rotations, height: avlH(root) };
  }, [avlValues]);

  // Trie State
  const [trieWords, setTrieWords] = useState<string[]>(['code', 'coder', 'codify', 'cat', 'car', 'card']);
  const [trieWordInput, setTrieWordInput] = useState('cart');
  const [triePrefix, setTriePrefix] = useState('cod');

  const trieData = useMemo(() => {
    const root = buildTrie(trieWords);
    const q = triePrefix.trim().toLowerCase();
    const matches = q ? trieWords.filter((w) => w.startsWith(q)) : trieWords;
    // BFS collect rows for clean SVG tree display
    const nodes: Array<{ id: string; ch: string; end: boolean; x: number; y: number; px?: number; py?: number; hit: boolean }> = [];
    const queue: Array<{ n: TrieNode; depth: number; path: string; x: number; span: number; px?: number; py?: number }> = [
      { n: root, depth: 0, path: '', x: 260, span: 210 },
    ];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const y = 30 + cur.depth * 48;
      const hit = q.length > 0 && (cur.path === '' || q.startsWith(cur.path) || cur.path.startsWith(q));
      nodes.push({ id: cur.path || 'root', ch: cur.n.ch, end: cur.n.end, x: cur.x, y, px: cur.px, py: cur.py, hit });
      const keys = Object.keys(cur.n.children).sort();
      const step = keys.length > 1 ? (cur.span * 2) / (keys.length + 1) : 0;
      keys.forEach((ch, idx) => {
        const cx = keys.length === 1 ? cur.x : cur.x - cur.span + step * (idx + 1);
        queue.push({ n: cur.n.children[ch], depth: cur.depth + 1, path: cur.path + ch, x: cx, span: Math.max(26, cur.span * 0.45), px: cur.x, py: y });
      });
    }
    return { nodes, matches };
  }, [trieWords, triePrefix]);

  // ---------------- HASH TABLE ----------------
  if (lab === 'hash-table') {
    const loadFactor = (hashState.placed / htSize).toFixed(2);
    return (
      <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0 }}>Hash Table Collision Lab</h3>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
              Compare Separate Chaining, Linear Probing, Quadratic Probing &amp; Double Hashing live.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="lang-pill">Load Factor: {loadFactor}</span>
            <span className="lang-pill">Collisions: {hashState.collisions}</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="input sm-select" value={htMode} onChange={(e) => { setHtMode(e.target.value as CollisionMode); setHtProbePath([]); }}>
            <option value="chaining">Separate Chaining</option>
            <option value="linear">Linear Probing</option>
            <option value="quadratic">Quadratic Probing</option>
            <option value="double">Double Hashing</option>
          </select>
          <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Size (m):
            <input type="number" min={5} max={13} className="input mono" style={{ width: 58 }} value={htSize} onChange={(e) => { setHtSize(Math.max(5, Math.min(13, Number(e.target.value) || 7))); setHtProbePath([]); }} />
          </label>
          <input type="number" className="input mono" style={{ width: 92 }} value={htInput} onChange={(e) => setHtInput(e.target.value)} placeholder="Key" />
          <button
            type="button"
            className="btn primary sm"
            onClick={() => {
              const k = Number(htInput);
              if (!Number.isInteger(k)) { setHtMsg('Enter an integer key.'); return; }
              if (htKeys.includes(k)) { setHtMsg(`Key ${k} is already in the table.`); return; }
              setHtKeys((p) => [...p, k]);
              setHtProbePath([((k % htSize) + htSize) % htSize]);
              setHtMsg(`Inserted ${k} using h(${k}) = ${k} mod ${htSize} = ${((k % htSize) + htSize) % htSize}.`);
            }}
          >
            <Plus size={13} /> Insert
          </button>
          <button type="button" className="btn sm" onClick={handleHtSearch}><Search size={13} /> Search</button>
          <button type="button" className="btn sm" onClick={() => { setHtKeys(htKeys.filter((x) => x !== Number(htInput))); setHtMsg(`Deleted ${htInput} (if present).`); }}>
            <Trash2 size={13} /> Delete
          </button>
          <button type="button" className="btn sm" onClick={() => { setHtKeys([]); setHtProbePath([]); setHtMsg('Table cleared.'); }}>
            <RotateCcw size={13} /> Clear
          </button>
        </div>

        <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{htMsg}</div>
        {hashState.dropped.length > 0 && (
          <div className="vz2-mycode-alert warn">
            Table full for open addressing — could not place: [{hashState.dropped.join(', ')}]. Increase table size or switch to Separate Chaining.
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {hashState.buckets.map((bk, idx) => {
            const hit = htProbePath.includes(idx);
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 12px',
                  borderRadius: 9,
                  border: `1px solid ${hit ? '#f59e0b' : 'var(--border)'}`,
                  background: hit ? 'rgba(245,158,11,0.12)' : 'var(--surface-2)',
                }}
              >
                <span className="mono" style={{ width: 38, fontWeight: 700, fontSize: 12 }}>[{idx}]</span>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {bk.length === 0 ? (
                    <span className="muted" style={{ fontSize: 12 }}>empty</span>
                  ) : (
                    bk.map((k, j) => (
                      <span key={j} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span className="lang-pill mono" style={{ background: '#3b82f6', color: '#fff', border: 'none' }}>{k}</span>
                        {j < bk.length - 1 && <span className="muted">→</span>}
                      </span>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------------- LRU CACHE ----------------
  if (lab === 'lru-cache') {
    const total = lruHits + lruMisses;
    return (
      <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0 }}>LRU Cache (HashMap + Doubly Linked List)</h3>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
              Most Recently Used (left) to Least Recently Used (right) — evicts rightmost item when full.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <span className="lang-pill">Hits: {lruHits}</span>
            <span className="lang-pill">Misses: {lruMisses}</span>
            <span className="lang-pill">Hit Rate: {total ? Math.round((lruHits / total) * 100) : 0}%</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Capacity:
            <input type="number" min={2} max={6} className="input mono" style={{ width: 56 }} value={lruCap} onChange={(e) => {
              const cap = Math.max(2, Math.min(6, Number(e.target.value) || 4));
              setLruCap(cap);
              setLruEntries((prev) => prev.slice(0, cap));
            }} />
          </label>
          <input className="input mono" style={{ width: 78 }} value={lruKey} onChange={(e) => setLruKey(e.target.value)} placeholder="Key" />
          <input className="input mono" style={{ width: 78 }} value={lruVal} onChange={(e) => setLruVal(e.target.value)} placeholder="Val" />
          <button type="button" className="btn primary sm" onClick={lruPut}>put(k, v)</button>
          <button type="button" className="btn sm" onClick={lruGet}>get(k)</button>
          <button type="button" className="btn sm" onClick={() => { setLruEntries([]); setLruHits(0); setLruMisses(0); setLruLog(['Cache cleared.']); }}>
            <RotateCcw size={13} /> Clear
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: 14, borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)', minHeight: 82 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#22c55e' }}>MRU →</span>
          {lruEntries.length === 0 && <span className="muted" style={{ fontSize: 12.5 }}>Cache empty</span>}
          {lruEntries.map((e, i) => (
            <React.Fragment key={e.key}>
              <div style={{ padding: '10px 14px', borderRadius: 10, background: i === 0 ? '#22c55e' : i === lruEntries.length - 1 && lruEntries.length === lruCap ? '#f97316' : '#3b82f6', color: '#fff', fontFamily: 'var(--mono)', fontSize: 12.5, textAlign: 'center' }}>
                <div style={{ fontWeight: 800 }}>{e.key}</div>
                <div style={{ fontSize: 11, opacity: 0.9 }}>val={e.val}</div>
              </div>
              {i < lruEntries.length - 1 && <span className="muted">⇄</span>}
            </React.Fragment>
          ))}
          <span style={{ fontSize: 11, fontWeight: 700, color: '#f97316' }}>← LRU</span>
        </div>

        <div style={{ fontSize: 12, fontFamily: 'var(--mono)', display: 'flex', flexDirection: 'column', gap: 3, color: 'var(--muted)' }}>
          {lruLog.map((l, i) => <div key={i}>{i === 0 ? '▸ ' : '  '}{l}</div>)}
        </div>
      </div>
    );
  }

  // ---------------- AVL TREE ----------------
  if (lab === 'avl-tree') {
    return (
      <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ margin: 0 }}>AVL Self-Balancing Tree</h3>
            <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
              Every node displays its Balance Factor (BF = h(L) - h(R)) and automatically triggers LL, RR, LR, or RL rotations.
            </p>
          </div>
          <span className="lang-pill">Height: {avlBuilt.height}</span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="number" className="input mono" style={{ width: 92 }} value={avlInput} onChange={(e) => setAvlInput(e.target.value)} placeholder="Integer" />
          <button
            type="button"
            className="btn primary sm"
            onClick={() => {
              const n = Number(avlInput);
              if (!Number.isFinite(n)) return;
              if (!avlValues.includes(n)) setAvlValues((p) => [...p, n]);
            }}
          >
            <Plus size={13} /> Insert Node
          </button>
          <button type="button" className="btn sm" onClick={() => setAvlValues([10, 20, 30, 40, 50, 25])}>
            Load RR/RL Stress
          </button>
          <button type="button" className="btn sm" onClick={() => setAvlValues([])}>
            <RotateCcw size={13} /> Clear
          </button>
        </div>

        <svg viewBox="0 0 520 260" style={{ width: '100%', maxWidth: 740, background: 'var(--surface-2)', borderRadius: 12, border: '1px solid var(--border)' }}>
          {avlBuilt.edges.map((e, i) => (
            <line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="rgba(148,163,184,0.5)" strokeWidth={2} />
          ))}
          {avlBuilt.nodes.map((n) => (
            <g key={n.val}>
              <circle cx={n.x} cy={n.y} r={21} fill={Math.abs(n.bf) === 0 ? '#22c55e' : '#3b82f6'} stroke="rgba(255,255,255,0.28)" strokeWidth={2} />
              <text x={n.x} y={n.y + 4} textAnchor="middle" fill="#fff" fontWeight={700} fontSize={12}>{n.val}</text>
              <text x={n.x} y={n.y + 33} textAnchor="middle" fill="#94a3b8" fontSize={10} fontFamily="monospace">BF={n.bf} h={n.h}</text>
            </g>
          ))}
          {avlBuilt.nodes.length === 0 && (
            <text x={260} y={130} textAnchor="middle" fill="#94a3b8" fontSize={13}>Tree is empty — insert integers above</text>
          )}
        </svg>

        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
          <strong>Rotations triggered ({avlBuilt.rotations.length}):</strong>{' '}
          {avlBuilt.rotations.length === 0 ? 'None yet (balanced).' : avlBuilt.rotations.join(' · ')}
        </div>
      </div>
    );
  }

  // ---------------- TRIE ----------------
  return (
    <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>Trie (Prefix Tree) Autocomplete Lab</h3>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: 12.5 }}>
            Insert lowercase words and type a prefix to highlight matching paths. Green ring marks complete words.
          </p>
        </div>
        <span className="lang-pill">{trieWords.length} Words</span>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="input mono" style={{ width: 130 }} value={trieWordInput} onChange={(e) => setTrieWordInput(e.target.value)} placeholder="New word" />
        <button
          type="button"
          className="btn primary sm"
          onClick={() => {
            const w = trieWordInput.trim().toLowerCase().replace(/[^a-z]/g, '');
            if (w && w.length <= 8 && !trieWords.includes(w)) setTrieWords((p) => [...p, w]);
          }}
        >
          <Plus size={13} /> Insert Word
        </button>
        <input className="input mono" style={{ width: 130 }} value={triePrefix} onChange={(e) => setTriePrefix(e.target.value)} placeholder="Search prefix..." />
        <button type="button" className="btn sm" onClick={() => setTrieWords([])}><RotateCcw size={13} /> Clear</button>
      </div>

      <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
        <strong>Prefix matches for "{triePrefix}":</strong> [{trieData.matches.join(', ') || 'none'}]
      </div>

      <svg viewBox="0 0 520 265" style={{ width: '100%', maxWidth: 740, background: 'var(--surface-2)', borderRadius: 12, border: '1px solid var(--border)' }}>
        {trieData.nodes.map((n) =>
          n.px !== undefined && n.py !== undefined ? (
            <line key={`e-${n.id}`} x1={n.px} y1={n.py} x2={n.x} y2={n.y} stroke={n.hit ? '#f59e0b' : 'rgba(148,163,184,0.35)'} strokeWidth={n.hit ? 2.5 : 1.5} />
          ) : null
        )}
        {trieData.nodes.map((n) => (
          <g key={n.id}>
            <circle cx={n.x} cy={n.y} r={14} fill={n.end ? '#22c55e' : n.hit ? '#f59e0b' : '#334155'} stroke={n.end ? '#bbf7d0' : 'rgba(255,255,255,0.2)'} strokeWidth={n.end ? 2.5 : 1.2} />
            <text x={n.x} y={n.y + 4} textAnchor="middle" fill="#fff" fontSize={12} fontWeight={700} fontFamily="monospace">{n.ch}</text>
          </g>
        ))}
      </svg>
    </div>
  );
};
