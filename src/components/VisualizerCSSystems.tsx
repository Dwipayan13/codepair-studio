import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  runCpuScheduling,
  runDiskScheduling,
  runMemoryAllocation,
  runPageReplacement,
  type CpuAlgo,
  type CpuProcess,
  type DiskAlgo,
  type MemAlgo,
  type PageAlgo,
} from '../visualizer/csSystemsEngine';
import { calcSubnet, runBankersAlgorithm } from '../visualizer/advancedEngine';

export type CsTopic = 'cpu' | 'paging' | 'disk' | 'memory' | 'bankers' | 'sql-join' | 'normalization' | 'tcp' | 'sliding-net' | 'subnet' | 'dns';
type JoinType = 'INNER' | 'LEFT' | 'RIGHT' | 'FULL' | 'CROSS';

const GANTT_COLORS = ['#3b82f6', '#a855f7', '#06b6d4', '#22c55e', '#f59e0b', '#ec4899', '#6366f1'];

export const VisualizerCSSystems: React.FC<{ initialTopic?: string }> = ({ initialTopic }) => {
  const validTopics: CsTopic[] = ['cpu', 'paging', 'disk', 'memory', 'bankers', 'sql-join', 'normalization', 'tcp', 'sliding-net', 'subnet', 'dns'];
  const [topic, setTopic] = useState<CsTopic>(() =>
    initialTopic && validTopics.includes(initialTopic as CsTopic) ? (initialTopic as CsTopic) : 'cpu'
  );

  // OS — CPU Scheduling
  const [cpuAlgo, setCpuAlgo] = useState<CpuAlgo>('rr');
  const [quantum, setQuantum] = useState(2);
  const [procs, setProcs] = useState<CpuProcess[]>([
    { pid: 'P1', arrival: 0, burst: 5, priority: 2 },
    { pid: 'P2', arrival: 1, burst: 3, priority: 1 },
    { pid: 'P3', arrival: 2, burst: 8, priority: 3 },
    { pid: 'P4', arrival: 3, burst: 2, priority: 2 },
  ]);
  const cpuRes = useMemo(() => runCpuScheduling(cpuAlgo, procs, quantum), [cpuAlgo, procs, quantum]);

  // OS — Page Replacement
  const [pageAlgo, setPageAlgo] = useState<PageAlgo>('lru');
  const [pageFrames, setPageFrames] = useState(3);
  const [pageRefRaw, setPageRefRaw] = useState('7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1');
  const pageRefs = useMemo(
    () => pageRefRaw.split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n)).map(Math.round).slice(0, 24),
    [pageRefRaw]
  );
  const pageRes = useMemo(() => runPageReplacement(pageAlgo, pageRefs, pageFrames), [pageAlgo, pageRefs, pageFrames]);

  // OS — Disk Scheduling
  const [diskAlgo, setDiskAlgo] = useState<DiskAlgo>('scan');
  const [diskHead, setDiskHead] = useState(53);
  const [diskDir, setDiskDir] = useState<'right' | 'left'>('right');
  const [diskReqRaw, setDiskReqRaw] = useState('98, 183, 37, 122, 14, 124, 65, 67');
  const diskReqs = useMemo(
    () => diskReqRaw.split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n)).map(Math.round).slice(0, 16),
    [diskReqRaw]
  );
  const diskRes = useMemo(() => runDiskScheduling(diskAlgo, diskReqs, diskHead, 199, diskDir), [diskAlgo, diskReqs, diskHead, diskDir]);

  // OS — Memory Allocation
  const [memAlgo, setMemAlgo] = useState<MemAlgo>('best');
  const [blocksRaw, setBlocksRaw] = useState('100, 500, 200, 300, 600');
  const [memProcsRaw, setMemProcsRaw] = useState('212, 417, 112, 426');
  const memBlocks = useMemo(() => blocksRaw.split(/[,\s]+/).map(Number).filter((n) => n > 0), [blocksRaw]);
  const memProcs = useMemo(() => memProcsRaw.split(/[,\s]+/).map(Number).filter((n) => n > 0), [memProcsRaw]);
  const memRes = useMemo(() => runMemoryAllocation(memAlgo, memBlocks, memProcs), [memAlgo, memBlocks, memProcs]);

  // DBMS — SQL JOIN Highlighter
  const [joinType, setJoinType] = useState<JoinType>('INNER');
  const [empRows, setEmpRows] = useState([
    { id: 1, name: 'Asha', deptId: 10 },
    { id: 2, name: 'Rohan', deptId: 20 },
    { id: 3, name: 'Meera', deptId: 30 },
    { id: 4, name: 'Dev', deptId: 99 },
  ]);
  const [deptRows] = useState([
    { deptId: 10, dept: 'Engineering' },
    { deptId: 20, dept: 'Product' },
    { deptId: 40, dept: 'Security' },
  ]);
  const joinedRows = useMemo(() => {
    const out: Array<{ emp: string; eDept: string; dept: string; matched: boolean }> = [];
    if (joinType === 'CROSS') {
      empRows.forEach((e) => deptRows.forEach((d) => out.push({ emp: e.name, eDept: String(e.deptId), dept: d.dept, matched: e.deptId === d.deptId })));
      return out;
    }
    const matchedDepts = new Set<number>();
    if (joinType === 'INNER' || joinType === 'LEFT' || joinType === 'FULL') {
      empRows.forEach((e) => {
        const hits = deptRows.filter((d) => d.deptId === e.deptId);
        if (hits.length > 0) {
          hits.forEach((d) => { matchedDepts.add(d.deptId); out.push({ emp: e.name, eDept: String(e.deptId), dept: d.dept, matched: true }); });
        } else if (joinType !== 'INNER') {
          out.push({ emp: e.name, eDept: String(e.deptId), dept: 'NULL', matched: false });
        }
      });
    }
    if (joinType === 'RIGHT') {
      deptRows.forEach((d) => {
        const hits = empRows.filter((e) => e.deptId === d.deptId);
        if (hits.length > 0) hits.forEach((e) => out.push({ emp: e.name, eDept: String(e.deptId), dept: d.dept, matched: true }));
        else out.push({ emp: 'NULL', eDept: 'NULL', dept: d.dept, matched: false });
      });
    }
    if (joinType === 'FULL') {
      deptRows.filter((d) => !matchedDepts.has(d.deptId)).forEach((d) => out.push({ emp: 'NULL', eDept: 'NULL', dept: d.dept, matched: false }));
    }
    return out;
  }, [joinType, empRows, deptRows]);

  // Networks — TCP Handshake
  const [tcpStep, setTcpStep] = useState(0);
  const tcpFrames = [
    { dir: 'c2s', label: 'SYN (seq=100)', cState: 'SYN_SENT', sState: 'LISTEN', desc: 'Client initiates connection with random Initial Sequence Number (ISN=100).' },
    { dir: 's2c', label: 'SYN-ACK (seq=300, ack=101)', cState: 'SYN_SENT', sState: 'SYN_RCVD', desc: 'Server acknowledges client SYN (ack=101) and sends its own SYN (seq=300).' },
    { dir: 'c2s', label: 'ACK (seq=101, ack=301)', cState: 'ESTABLISHED', sState: 'ESTABLISHED', desc: 'Client confirms server SYN — full-duplex TCP connection is ESTABLISHED!' },
    { dir: 'c2s', label: 'PSH-ACK Data (len=48)', cState: 'ESTABLISHED', sState: 'ESTABLISHED', desc: 'Client sends HTTP/application payload bytes.' },
    { dir: 'c2s', label: 'FIN (seq=149)', cState: 'FIN_WAIT_1', sState: 'CLOSE_WAIT', desc: 'Client begins graceful shutdown.' },
    { dir: 's2c', label: 'ACK + FIN (ack=150)', cState: 'TIME_WAIT', sState: 'LAST_ACK', desc: 'Server confirms and closes its send stream.' },
    { dir: 'c2s', label: 'Final ACK', cState: 'CLOSED', sState: 'CLOSED', desc: 'Connection cleanly closed on both sides.' },
  ];

  // Networks — Sliding Window
  const [netProto, setNetProto] = useState<'saw' | 'gbn' | 'sr'>('gbn');
  const [netWin, setNetWin] = useState(3);
  const [dropFrame, setDropFrame] = useState(2);
  const netEvents = useMemo(() => {
    const out: string[] = [];
    const total = 5;
    if (netProto === 'saw') {
      for (let f = 0; f < total; f++) {
        out.push(`Send Frame ${f}`);
        if (f === dropFrame) {
          out.push(`✖ Frame ${f} LOST → Timeout → Retransmit Frame ${f}`);
        }
        out.push(`← Received ACK ${f}`);
      }
    } else if (netProto === 'gbn') {
      out.push(`Send window [0..${Math.min(total - 1, netWin - 1)}]`);
      out.push(`✖ Frame ${dropFrame} LOST in transit`);
      out.push(`Receiver discards out-of-order frames after ${dropFrame}`);
      out.push(`Timeout → Go-Back-N retransmits [${dropFrame}..${Math.min(total - 1, dropFrame + netWin - 1)}]`);
      out.push(`← Cumulative ACKs complete all ${total} frames!`);
    } else {
      out.push(`Send window [0..${Math.min(total - 1, netWin - 1)}]`);
      out.push(`✖ Frame ${dropFrame} LOST in transit`);
      out.push(`Receiver buffers valid out-of-order frames after ${dropFrame}`);
      out.push(`Selective Repeat retransmits ONLY Frame ${dropFrame}`);
      out.push(`← Receiver delivers buffered frames in order & sends ACKs!`);
    }
    return out;
  }, [netProto, netWin, dropFrame]);

  // OS — Banker's Algorithm state
  const [bankAvailRaw, setBankAvailRaw] = useState('3, 3, 2');
  const bankAvail = useMemo(() => bankAvailRaw.split(/[,\s]+/).map(Number).filter((x) => Number.isFinite(x) && x >= 0).slice(0, 3), [bankAvailRaw]);
  const bankAlloc = [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]];
  const bankMax = [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]];
  const bankRes = useMemo(
    () => runBankersAlgorithm(bankAlloc, bankMax, bankAvail.length === 3 ? bankAvail : [3, 3, 2]),
    [bankAvail]
  );

  // DBMS — Normalization step
  const [normStep, setNormStep] = useState<0 | 1 | 2 | 3>(0);

  // Networks — Subnetting & DNS
  const [subIp, setSubIp] = useState('192.168.10.42');
  const [subCidr, setSubCidr] = useState(26);
  const subInfo = useMemo(() => calcSubnet(subIp, subCidr), [subIp, subCidr]);
  const [dnsDomain, setDnsDomain] = useState('codepair.studio');
  const [dnsStep, setDnsStep] = useState(0);
  const dnsFlow = [
    { hop: 'Browser → Local OS Cache', desc: `Checks local cache for "${dnsDomain}" A record.` },
    { hop: 'OS → Recursive Resolver (ISP / 1.1.1.1)', desc: 'Cache miss — asks configured recursive DNS resolver.' },
    { hop: 'Resolver → Root Nameserver (.)', desc: 'Root replies with referral to the TLD nameserver (.studio).' },
    { hop: 'Resolver → TLD Nameserver', desc: 'TLD replies with authoritative nameserver NS record.' },
    { hop: 'Resolver → Authoritative Nameserver', desc: `Returns IPv4 A record for "${dnsDomain}" (cached with TTL).` },
    { hop: 'Browser Opens TCP + TLS', desc: 'Uses resolved IP address to connect via HTTPS.' },
  ];

  const topics: Array<{ id: CsTopic; group: string; label: string }> = [
    { id: 'cpu', group: 'OS', label: 'CPU Scheduling' },
    { id: 'paging', group: 'OS', label: 'Page Replacement' },
    { id: 'disk', group: 'OS', label: 'Disk Scheduling' },
    { id: 'memory', group: 'OS', label: 'Memory Allocation' },
    { id: 'bankers', group: 'OS', label: "Banker's Algorithm" },
    { id: 'sql-join', group: 'DBMS', label: 'SQL JOIN Highlighter' },
    { id: 'normalization', group: 'DBMS', label: 'Normalization & ER' },
    { id: 'tcp', group: 'Net', label: 'TCP 3-Way Handshake' },
    { id: 'sliding-net', group: 'Net', label: 'Sliding Window (ARQ)' },
    { id: 'subnet', group: 'Net', label: 'IPv4 Subnetting' },
    { id: 'dns', group: 'Net', label: 'DNS Resolution' },
  ];

  return (
    <div style={{ maxWidth: 1280, width: '100%', margin: '0 auto', padding: '16px 16px 32px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="vz2-card" style={{ padding: 14 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {topics.map((t) => (
            <button key={t.id} type="button" className={`filter-chip ${topic === t.id ? 'active' : ''}`} onClick={() => setTopic(t.id)}>
              {t.group} · {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* OS: CPU SCHEDULING */}
      {topic === 'cpu' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>CPU Scheduling &amp; Gantt Chart Simulator</h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="input sm-select" value={cpuAlgo} onChange={(e) => setCpuAlgo(e.target.value as CpuAlgo)}>
                <option value="fcfs">FCFS</option>
                <option value="sjf">SJF (Non-preemptive)</option>
                <option value="srtf">SRTF (Preemptive)</option>
                <option value="rr">Round Robin</option>
                <option value="priority">Priority (low = high)</option>
              </select>
              {cpuAlgo === 'rr' && (
                <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Quantum: <input type="number" min={1} max={10} className="input mono" style={{ width: 52 }} value={quantum} onChange={(e) => setQuantum(Math.max(1, Number(e.target.value) || 2))} />
                </label>
              )}
              <button type="button" className="btn sm" onClick={() => setProcs((p) => [...p, { pid: `P${p.length + 1}`, arrival: 0, burst: 4, priority: 2 }])}>
                <Plus size={12} /> Add Process
              </button>
            </div>
          </div>

          {/* Animated Gantt Bar */}
          <div className="vz2-gantt">
            {cpuRes.gantt.map((seg, i) => {
              const widthPct = cpuRes.makespan > 0 ? ((seg.end - seg.start) / cpuRes.makespan) * 100 : 0;
              const color = seg.pid === 'IDLE' ? '#475569' : GANTT_COLORS[procs.findIndex((p) => p.pid === seg.pid) % GANTT_COLORS.length] ?? '#3b82f6';
              return (
                <div key={i} className="vz2-gantt-seg" style={{ width: `${Math.max(5, widthPct)}%`, background: color }}>
                  <strong>{seg.pid}</strong>
                  <span>{seg.start}–{seg.end}</span>
                </div>
              );
            })}
          </div>

          <div className="cls-kpi-strip">
            <div className="cls-kpi"><strong>{cpuRes.avgWaiting}</strong><span>Avg Waiting</span></div>
            <div className="cls-kpi"><strong>{cpuRes.avgTurnaround}</strong><span>Avg Turnaround</span></div>
            <div className="cls-kpi"><strong>{cpuRes.avgResponse}</strong><span>Avg Response</span></div>
            <div className="cls-kpi ok"><strong>{cpuRes.cpuUtilization}%</strong><span>CPU Utilization</span></div>
          </div>

          <div className="history-table-wrap">
            <table className="history-table">
              <thead>
                <tr><th>PID</th><th>Arrival</th><th>Burst</th><th>Priority</th><th>Completion</th><th>Turnaround</th><th>Waiting</th><th>Response</th><th></th></tr>
              </thead>
              <tbody>
                {cpuRes.rows.map((r, idx) => (
                  <tr key={idx}>
                    <td className="mono"><strong>{r.pid}</strong></td>
                    <td><input type="number" min={0} className="input mono" style={{ width: 58, padding: '2px 5px' }} value={procs[idx]?.arrival ?? 0} onChange={(e) => setProcs((p) => p.map((x, i) => (i === idx ? { ...x, arrival: Math.max(0, Number(e.target.value) || 0) } : x)))} /></td>
                    <td><input type="number" min={1} className="input mono" style={{ width: 58, padding: '2px 5px' }} value={procs[idx]?.burst ?? 1} onChange={(e) => setProcs((p) => p.map((x, i) => (i === idx ? { ...x, burst: Math.max(1, Number(e.target.value) || 1) } : x)))} /></td>
                    <td><input type="number" min={1} className="input mono" style={{ width: 58, padding: '2px 5px' }} value={procs[idx]?.priority ?? 1} onChange={(e) => setProcs((p) => p.map((x, i) => (i === idx ? { ...x, priority: Math.max(1, Number(e.target.value) || 1) } : x)))} /></td>
                    <td className="mono">{r.completion}</td>
                    <td className="mono">{r.turnaround}</td>
                    <td className="mono">{r.waiting}</td>
                    <td className="mono">{r.response}</td>
                    <td>{procs.length > 1 && <button type="button" className="btn sm" onClick={() => setProcs((p) => p.filter((_, i) => i !== idx))}><Trash2 size={11} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* OS: PAGE REPLACEMENT */}
      {topic === 'paging' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0 }}>Page Replacement Simulator (FIFO, LRU, Optimal)</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input sm-select" value={pageAlgo} onChange={(e) => setPageAlgo(e.target.value as PageAlgo)}>
              <option value="fifo">FIFO</option>
              <option value="lru">LRU</option>
              <option value="optimal">Optimal (Belady)</option>
            </select>
            <label style={{ fontSize: 12 }}>Frames: <input type="number" min={1} max={6} className="input mono" style={{ width: 54 }} value={pageFrames} onChange={(e) => setPageFrames(Math.max(1, Math.min(6, Number(e.target.value) || 3)))} /></label>
            <input className="input mono" style={{ flex: 1, minWidth: 220 }} value={pageRefRaw} onChange={(e) => setPageRefRaw(e.target.value)} placeholder="Reference string" />
          </div>
          <div className="cls-kpi-strip">
            <div className="cls-kpi ok"><strong>{pageRes.hits} ({pageRes.hitRate}%)</strong><span>Page Hits</span></div>
            <div className="cls-kpi"><strong>{pageRes.faults} ({pageRes.faultRate}%)</strong><span>Page Faults</span></div>
          </div>
          <div className="vz2-dp-wrap">
            <table className="vz2-dp-table">
              <thead>
                <tr><th>Ref</th>{pageRes.steps.map((s) => <th key={s.step}>{s.page}</th>)}</tr>
              </thead>
              <tbody>
                {Array.from({ length: pageFrames }, (_, fIdx) => (
                  <tr key={fIdx}>
                    <th>F{fIdx + 1}</th>
                    {pageRes.steps.map((s) => <td key={s.step}>{s.frames[fIdx] ?? '-'}</td>)}
                  </tr>
                ))}
                <tr>
                  <th>Result</th>
                  {pageRes.steps.map((s) => (
                    <td key={s.step} style={{ color: s.hit ? '#22c55e' : '#ef4444', fontWeight: 800 }}>
                      {s.hit ? 'H' : 'F'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* OS: DISK SCHEDULING */}
      {topic === 'disk' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Disk Head Scheduling Visualizer</h3>
            <span className="lang-pill">Total Seek Distance: {diskRes.totalSeek} tracks</span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input sm-select" value={diskAlgo} onChange={(e) => setDiskAlgo(e.target.value as DiskAlgo)}>
              <option value="fcfs">FCFS</option>
              <option value="sstf">SSTF</option>
              <option value="scan">SCAN (Elevator)</option>
              <option value="cscan">C-SCAN</option>
              <option value="look">LOOK</option>
              <option value="clook">C-LOOK</option>
            </select>
            <label style={{ fontSize: 12 }}>Head: <input type="number" min={0} max={199} className="input mono" style={{ width: 64 }} value={diskHead} onChange={(e) => setDiskHead(Number(e.target.value) || 53)} /></label>
            <select className="input sm-select" value={diskDir} onChange={(e) => setDiskDir(e.target.value as 'right' | 'left')}>
              <option value="right">Right (→ 199)</option>
              <option value="left">Left (← 0)</option>
            </select>
            <input className="input mono" style={{ flex: 1, minWidth: 200 }} value={diskReqRaw} onChange={(e) => setDiskReqRaw(e.target.value)} />
          </div>
          <svg viewBox="0 0 560 220" style={{ width: '100%', maxWidth: 780, background: 'var(--surface-2)', borderRadius: 12, border: '1px solid var(--border)' }}>
            {diskRes.sequence.map((track, i) => {
              const x = 26 + (track / 199) * 508;
              const y = 24 + i * Math.min(20, 170 / Math.max(1, diskRes.sequence.length));
              const nextTrack = diskRes.sequence[i + 1];
              const nx = nextTrack !== undefined ? 26 + (nextTrack / 199) * 508 : x;
              const ny = 24 + (i + 1) * Math.min(20, 170 / Math.max(1, diskRes.sequence.length));
              return (
                <g key={i}>
                  {nextTrack !== undefined && <line x1={x} y1={y} x2={nx} y2={ny} stroke="#06b6d4" strokeWidth={2.2} />}
                  <circle cx={x} cy={y} r={4.5} fill={i === 0 ? '#22c55e' : '#a855f7'} />
                  <text x={x + 7} y={y + 4} fill="#94a3b8" fontSize={10} fontFamily="monospace">{track}</text>
                </g>
              );
            })}
          </svg>
          <div className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>
            Sequence: {diskRes.sequence.join(' → ')}
          </div>
        </div>
      )}

      {/* OS: MEMORY ALLOCATION */}
      {topic === 'memory' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Contiguous Memory Allocation</h3>
            <span className="lang-pill">Unused Inside Allocated Blocks: {memRes.totalInternalFrag} KB</span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input sm-select" value={memAlgo} onChange={(e) => setMemAlgo(e.target.value as MemAlgo)}>
              <option value="first">First Fit</option>
              <option value="best">Best Fit</option>
              <option value="worst">Worst Fit</option>
            </select>
            <label style={{ fontSize: 12 }}>Blocks (KB): <input className="input mono" style={{ width: 170 }} value={blocksRaw} onChange={(e) => setBlocksRaw(e.target.value)} /></label>
            <label style={{ fontSize: 12 }}>Processes (KB): <input className="input mono" style={{ width: 160 }} value={memProcsRaw} onChange={(e) => setMemProcsRaw(e.target.value)} /></label>
          </div>
          <div className="history-table-wrap">
            <table className="history-table">
              <thead><tr><th>Process</th><th>Requested</th><th>Assigned Block</th><th>Remaining in Block</th></tr></thead>
              <tbody>
                {memRes.allocations.map((a) => (
                  <tr key={a.processIdx}>
                    <td className="mono"><strong>P{a.processIdx + 1}</strong></td>
                    <td className="mono">{a.size} KB</td>
                    <td className="mono" style={{ color: a.blockIdx !== null ? '#22c55e' : '#ef4444' }}>
                      {a.blockIdx !== null ? `Block #${a.blockIdx + 1} (${memRes.original[a.blockIdx]} KB)` : 'Not Allocated'}
                    </td>
                    <td className="mono">{a.blockIdx !== null ? `${memRes.remaining[a.blockIdx]} KB` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DBMS: SQL JOIN HIGHLIGHTER */}
      {topic === 'sql-join' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>SQL JOIN Visual Row Highlighter</h3>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {(['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS'] as JoinType[]).map((jt) => (
                <button key={jt} type="button" className={`filter-chip ${joinType === jt ? 'active' : ''}`} onClick={() => setJoinType(jt)}>
                  {jt} JOIN
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="btn sm" onClick={() => setEmpRows((r) => [...r, { id: r.length + 1, name: `User${r.length + 1}`, deptId: 10 }])}>
              <Plus size={12} /> Add Employee (dept 10)
            </button>
            <button type="button" className="btn sm" onClick={() => setEmpRows([{ id: 1, name: 'Asha', deptId: 10 }, { id: 2, name: 'Rohan', deptId: 20 }, { id: 3, name: 'Meera', deptId: 30 }, { id: 4, name: 'Dev', deptId: 99 }])}>
              <RotateCcw size={12} /> Reset
            </button>
          </div>
          <div className="history-table-wrap">
            <table className="history-table">
              <thead><tr><th>Employee</th><th>emp.deptId</th><th>Department</th><th>Match Status</th></tr></thead>
              <tbody>
                {joinedRows.map((row, i) => (
                  <tr key={i} style={{ background: row.matched ? 'rgba(34,197,94,0.12)' : 'rgba(245,158,11,0.1)' }}>
                    <td>{row.emp}</td>
                    <td className="mono">{row.eDept}</td>
                    <td>{row.dept}</td>
                    <td style={{ color: row.matched ? '#22c55e' : '#f59e0b', fontWeight: 700 }}>{row.matched ? 'Matched' : 'NULL padded'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* NETWORKS: TCP 3-WAY HANDSHAKE */}
      {topic === 'tcp' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>TCP 3-Way Handshake &amp; Graceful Close</h3>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button type="button" className="btn sm" disabled={tcpStep === 0} onClick={() => setTcpStep((s) => Math.max(0, s - 1))}><ChevronLeft size={13} /></button>
              <span className="mono" style={{ fontSize: 12 }}>Step {tcpStep + 1}/{tcpFrames.length}</span>
              <button type="button" className="btn sm" disabled={tcpStep >= tcpFrames.length - 1} onClick={() => setTcpStep((s) => Math.min(tcpFrames.length - 1, s + 1))}><ChevronRight size={13} /></button>
            </div>
          </div>
          <div className="vz2-net-diagram">
            <div className="vz2-net-col">
              <strong>Client</strong>
              <span className="lang-pill">{tcpFrames[tcpStep].cState}</span>
            </div>
            <div className="vz2-net-mid">
              {tcpFrames.slice(0, tcpStep + 1).map((f, i) => (
                <div key={i} className={`vz2-net-pkt ${f.dir} ${i === tcpStep ? 'active' : ''}`}>
                  <span>{f.dir === 'c2s' ? `${f.label} →` : `← ${f.label}`}</span>
                </div>
              ))}
            </div>
            <div className="vz2-net-col">
              <strong>Server</strong>
              <span className="lang-pill">{tcpFrames[tcpStep].sState}</span>
            </div>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{tcpFrames[tcpStep].desc}</p>
        </div>
      )}

      {/* NETWORKS: SLIDING WINDOW ARQ */}
      {topic === 'sliding-net' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0 }}>Sliding Window Protocols (ARQ)</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="input sm-select" value={netProto} onChange={(e) => setNetProto(e.target.value as 'saw' | 'gbn' | 'sr')}>
              <option value="saw">Stop-and-Wait</option>
              <option value="gbn">Go-Back-N</option>
              <option value="sr">Selective Repeat</option>
            </select>
            {netProto !== 'saw' && (
              <label style={{ fontSize: 12 }}>Window Size: <input type="number" min={2} max={4} className="input mono" style={{ width: 52 }} value={netWin} onChange={(e) => setNetWin(Math.max(2, Math.min(4, Number(e.target.value) || 3)))} /></label>
            )}
            <label style={{ fontSize: 12 }}>Simulate Loss on Frame: <input type="number" min={0} max={4} className="input mono" style={{ width: 52 }} value={dropFrame} onChange={(e) => setDropFrame(Math.max(0, Math.min(4, Number(e.target.value) || 2)))} /></label>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontFamily: 'var(--mono)', fontSize: 12.5 }}>
            {netEvents.map((ev, i) => (
              <div
                key={i}
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: ev.startsWith('✖') ? 'rgba(239,68,68,0.12)' : ev.startsWith('←') ? 'rgba(34,197,94,0.12)' : 'var(--surface-2)',
                }}
              >
                {i + 1}. {ev}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* OS: BANKER'S ALGORITHM */}
      {topic === 'bankers' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Banker&apos;s Algorithm (Deadlock Avoidance)</h3>
            <span className="lang-pill" style={{ color: bankRes.safe ? '#22c55e' : '#ef4444' }}>
              {bankRes.safe ? `Safe: ${bankRes.sequence.map((i) => `P${i}`).join(' → ')}` : 'UNSAFE (Potential Deadlock)'}
            </span>
          </div>
          <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            Available Vector (A, B, C):
            <input className="input mono" style={{ width: 130 }} value={bankAvailRaw} onChange={(e) => setBankAvailRaw(e.target.value)} />
            <span className="muted">(Try <code>1, 0, 0</code> to trigger an unsafe state!)</span>
          </label>
          <div className="history-table-wrap">
            <table className="history-table">
              <thead><tr><th>Process</th><th>Allocation (A B C)</th><th>Max (A B C)</th><th>Need = Max − Alloc</th></tr></thead>
              <tbody>
                {bankAlloc.map((al, i) => (
                  <tr key={i}>
                    <td className="mono"><strong>P{i}</strong></td>
                    <td className="mono">{al.join('  ')}</td>
                    <td className="mono">{bankMax[i].join('  ')}</td>
                    <td className="mono">{bankRes.need[i].join('  ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DBMS: NORMALIZATION & ER SUMMARY */}
      {topic === 'normalization' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Database Normalization (UNF → 1NF → 2NF → 3NF) &amp; ER Relations</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['UNF', '1NF', '2NF', '3NF'] as const).map((lbl, i) => (
                <button key={lbl} type="button" className={`filter-chip ${normStep === i ? 'active' : ''}`} onClick={() => setNormStep(i as 0 | 1 | 2 | 3)}>{lbl}</button>
              ))}
            </div>
          </div>
          {normStep === 0 && <p className="muted" style={{ margin: 0 }}><strong>Unnormalized (UNF):</strong> Repeating group <code>Courses = &quot;DSA, DBMS&quot;</code> stored in one cell — breaks atomicity.</p>}
          {normStep === 1 && <p className="muted" style={{ margin: 0 }}><strong>First Normal Form (1NF):</strong> Atomic values only! Composite PK: <code>(StudentID, CourseID)</code>. Issue: <em>partial dependency</em> <code>StudentID → StudentName</code>.</p>}
          {normStep === 2 && <p className="muted" style={{ margin: 0 }}><strong>Second Normal Form (2NF):</strong> Split out <code>Students(StudentID, StudentName)</code> &amp; <code>Enrollments(StudentID, CourseID)</code>. Issue: <em>transitive dependency</em> <code>CourseID → DeptID → DeptName</code>.</p>}
          {normStep === 3 && <p style={{ margin: 0, color: '#22c55e' }}><strong>Third Normal Form (3NF):</strong> Zero transitive dependencies! Schema: <code>Students</code> — (1:N) — <code>Enrollments</code> — (N:1) — <code>Courses</code> — (N:1) — <code>Departments</code>.</p>}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontFamily: 'var(--mono)', fontSize: 12 }}>
            <div className="vz2-card" style={{ padding: 10 }}><strong>Students</strong><br />PK StudentID<br />Name</div>
            <div className="vz2-card" style={{ padding: 10 }}><strong>Enrollments</strong><br />PK/FK StudentID<br />PK/FK CourseID</div>
            <div className="vz2-card" style={{ padding: 10 }}><strong>Courses</strong><br />PK CourseID<br />Title, FK DeptID</div>
            <div className="vz2-card" style={{ padding: 10 }}><strong>Departments</strong><br />PK DeptID<br />DeptName</div>
          </div>
        </div>
      )}

      {/* NETWORKS: IPv4 SUBNETTING */}
      {topic === 'subnet' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0 }}>IPv4 Subnetting &amp; CIDR Calculator</h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="input mono" style={{ width: 170 }} value={subIp} onChange={(e) => setSubIp(e.target.value)} placeholder="192.168.10.42" />
            <span>/</span>
            <input type="number" min={1} max={30} className="input mono" style={{ width: 64 }} value={subCidr} onChange={(e) => setSubCidr(Number(e.target.value))} />
          </div>
          {!subInfo.ok ? (
            <div className="vz2-mycode-alert error">{subInfo.error}</div>
          ) : (
            <>
              <div className="cls-kpi-strip">
                <div className="cls-kpi"><strong>{subInfo.network}</strong><span>Network ID</span></div>
                <div className="cls-kpi"><strong>{subInfo.broadcast}</strong><span>Broadcast</span></div>
                <div className="cls-kpi"><strong>{subInfo.mask}</strong><span>Subnet Mask</span></div>
                <div className="cls-kpi ok"><strong>{subInfo.usableHosts?.toLocaleString()}</strong><span>Usable Hosts</span></div>
              </div>
              <div className="mono muted" style={{ fontSize: 12.5 }}>
                Usable Range: <strong>{subInfo.firstHost}</strong> – <strong>{subInfo.lastHost}</strong><br />
                Binary IP: <code>{subInfo.binaryIp}</code>
              </div>
            </>
          )}
        </div>
      )}

      {/* NETWORKS: DNS RESOLUTION */}
      {topic === 'dns' && (
        <div className="vz2-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>DNS Recursive Resolution Flow</h3>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input className="input mono" style={{ width: 165 }} value={dnsDomain} onChange={(e) => { setDnsDomain(e.target.value); setDnsStep(0); }} />
              <button type="button" className="btn sm" disabled={dnsStep === 0} onClick={() => setDnsStep((s) => Math.max(0, s - 1))}><ChevronLeft size={13} /></button>
              <span className="mono" style={{ fontSize: 12 }}>{dnsStep + 1}/{dnsFlow.length}</span>
              <button type="button" className="btn sm" disabled={dnsStep >= dnsFlow.length - 1} onClick={() => setDnsStep((s) => Math.min(dnsFlow.length - 1, s + 1))}><ChevronRight size={13} /></button>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {dnsFlow.slice(0, dnsStep + 1).map((f, i) => (
              <div key={i} className={`vz2-net-pkt ${i % 2 === 0 ? 'c2s' : 's2c'} ${i === dnsStep ? 'active' : ''}`} style={{ flexDirection: 'column', gap: 2 }}>
                <strong>{i + 1}. {f.hop}</strong>
                <span className="muted" style={{ fontSize: 11.5 }}>{f.desc}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
