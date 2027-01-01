/**
 * Phase 4 — Computer Science Systems Pure Engine:
 * - OS CPU Scheduling (FCFS, SJF, SRTF, Round Robin, Priority)
 * - OS Page Replacement (FIFO, LRU, Optimal)
 * - OS Disk Scheduling (FCFS, SSTF, SCAN, C-SCAN, LOOK, C-LOOK)
 * - OS Memory Allocation (First Fit, Best Fit, Worst Fit)
 *
 * Pure TypeScript — zero DOM dependencies, fully unit-testable in Node.
 */

// ============================================================
// 1. CPU SCHEDULING
// ============================================================
export type CpuAlgo = 'fcfs' | 'sjf' | 'srtf' | 'rr' | 'priority';

export interface CpuProcess {
  pid: string;
  arrival: number;
  burst: number;
  priority: number; // lower number = higher priority
}

export interface GanttSegment {
  pid: string; // 'IDLE' or process pid
  start: number;
  end: number;
}

export interface CpuProcessResult extends CpuProcess {
  completion: number;
  turnaround: number;
  waiting: number;
  response: number;
}

export interface CpuScheduleResult {
  algo: CpuAlgo;
  gantt: GanttSegment[];
  rows: CpuProcessResult[];
  avgWaiting: number;
  avgTurnaround: number;
  avgResponse: number;
  cpuUtilization: number;
  makespan: number;
}

function mergeGantt(raw: GanttSegment[]): GanttSegment[] {
  const out: GanttSegment[] = [];
  for (const seg of raw) {
    if (seg.end <= seg.start) continue;
    const last = out[out.length - 1];
    if (last && last.pid === seg.pid && last.end === seg.start) {
      last.end = seg.end;
    } else {
      out.push({ ...seg });
    }
  }
  return out;
}

export function runCpuScheduling(algo: CpuAlgo, procs: CpuProcess[], quantum = 2): CpuScheduleResult {
  const clean = procs
    .filter((p) => p.burst > 0)
    .map((p) => ({
      pid: p.pid.trim() || 'P',
      arrival: Math.max(0, Math.round(p.arrival)),
      burst: Math.max(1, Math.round(p.burst)),
      priority: Math.round(p.priority),
    }));
  if (clean.length === 0) {
    return { algo, gantt: [], rows: [], avgWaiting: 0, avgTurnaround: 0, avgResponse: 0, cpuUtilization: 0, makespan: 0 };
  }

  const n = clean.length;
  const rem = clean.map((p) => p.burst);
  const firstStart = new Array<number>(n).fill(-1);
  const completion = new Array<number>(n).fill(0);
  const ganttRaw: GanttSegment[] = [];
  let done = 0;
  let t = Math.min(...clean.map((p) => p.arrival));
  if (t > 0) ganttRaw.push({ pid: 'IDLE', start: 0, end: t });

  if (algo === 'fcfs' || algo === 'sjf' || algo === 'priority') {
    const finished = new Array<boolean>(n).fill(false);
    while (done < n) {
      const avail: number[] = [];
      for (let i = 0; i < n; i++) if (!finished[i] && clean[i].arrival <= t) avail.push(i);
      if (avail.length === 0) {
        const nextArr = Math.min(...clean.filter((_, i) => !finished[i]).map((p) => p.arrival));
        ganttRaw.push({ pid: 'IDLE', start: t, end: nextArr });
        t = nextArr;
        continue;
      }
      avail.sort((a, b) => {
        if (algo === 'fcfs') return clean[a].arrival - clean[b].arrival || a - b;
        if (algo === 'sjf') return clean[a].burst - clean[b].burst || clean[a].arrival - clean[b].arrival || a - b;
        return clean[a].priority - clean[b].priority || clean[a].arrival - clean[b].arrival || a - b;
      });
      const idx = avail[0];
      firstStart[idx] = t;
      ganttRaw.push({ pid: clean[idx].pid, start: t, end: t + clean[idx].burst });
      t += clean[idx].burst;
      completion[idx] = t;
      finished[idx] = true;
      done++;
    }
  } else if (algo === 'srtf') {
    while (done < n) {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (rem[i] > 0 && clean[i].arrival <= t) {
          if (best === -1 || rem[i] < rem[best] || (rem[i] === rem[best] && clean[i].arrival < clean[best].arrival)) {
            best = i;
          }
        }
      }
      if (best === -1) {
        ganttRaw.push({ pid: 'IDLE', start: t, end: t + 1 });
        t++;
        continue;
      }
      if (firstStart[best] === -1) firstStart[best] = t;
      ganttRaw.push({ pid: clean[best].pid, start: t, end: t + 1 });
      rem[best]--;
      t++;
      if (rem[best] === 0) {
        completion[best] = t;
        done++;
      }
    }
  } else {
    // Round Robin
    const q = Math.max(1, Math.round(quantum));
    const order = clean.map((_, i) => i).sort((a, b) => clean[a].arrival - clean[b].arrival || a - b);
    const inQueue = new Array<boolean>(n).fill(false);
    const queue: number[] = [];
    const enqueueArrivals = (time: number) => {
      for (const i of order) {
        if (!inQueue[i] && rem[i] > 0 && clean[i].arrival <= time) {
          queue.push(i);
          inQueue[i] = true;
        }
      }
    };
    enqueueArrivals(t);
    while (done < n) {
      if (queue.length === 0) {
        const nextArr = Math.min(...clean.filter((_, i) => rem[i] > 0).map((p) => p.arrival));
        ganttRaw.push({ pid: 'IDLE', start: t, end: nextArr });
        t = nextArr;
        enqueueArrivals(t);
        continue;
      }
      const idx = queue.shift()!;
      if (firstStart[idx] === -1) firstStart[idx] = t;
      const run = Math.min(q, rem[idx]);
      ganttRaw.push({ pid: clean[idx].pid, start: t, end: t + run });
      t += run;
      rem[idx] -= run;
      enqueueArrivals(t);
      if (rem[idx] > 0) queue.push(idx);
      else {
        completion[idx] = t;
        done++;
      }
    }
  }

  const gantt = mergeGantt(ganttRaw);
  const rows: CpuProcessResult[] = clean.map((p, i) => {
    const turnaround = completion[i] - p.arrival;
    const waiting = turnaround - p.burst;
    const response = firstStart[i] - p.arrival;
    return { ...p, completion: completion[i], turnaround, waiting, response };
  });
  const totalBusy = clean.reduce((s, p) => s + p.burst, 0);
  const makespan = gantt.length ? gantt[gantt.length - 1].end : 0;
  return {
    algo,
    gantt,
    rows,
    avgWaiting: round2(rows.reduce((s, r) => s + r.waiting, 0) / n),
    avgTurnaround: round2(rows.reduce((s, r) => s + r.turnaround, 0) / n),
    avgResponse: round2(rows.reduce((s, r) => s + r.response, 0) / n),
    cpuUtilization: makespan > 0 ? round2((totalBusy / makespan) * 100) : 0,
    makespan,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ============================================================
// 2. PAGE REPLACEMENT (FIFO, LRU, Optimal)
// ============================================================
export type PageAlgo = 'fifo' | 'lru' | 'optimal';

export interface PageStep {
  step: number;
  page: number;
  frames: Array<number | null>;
  hit: boolean;
  evicted: number | null;
}

export interface PageResult {
  algo: PageAlgo;
  steps: PageStep[];
  hits: number;
  faults: number;
  hitRate: number;
  faultRate: number;
}

export function runPageReplacement(algo: PageAlgo, refs: number[], frameCount: number): PageResult {
  const cap = Math.max(1, Math.min(8, Math.round(frameCount)));
  const frames: Array<number | null> = new Array(cap).fill(null);
  const fifoOrder: number[] = [];
  const lastUsed = new Map<number, number>();
  const steps: PageStep[] = [];
  let hits = 0;
  let faults = 0;

  refs.forEach((page, i) => {
    let evicted: number | null = null;
    const hitIdx = frames.indexOf(page);
    if (hitIdx !== -1) {
      hits++;
      lastUsed.set(page, i);
      steps.push({ step: i + 1, page, frames: frames.slice(), hit: true, evicted: null });
      return;
    }

    faults++;
    const emptyIdx = frames.indexOf(null);
    if (emptyIdx !== -1) {
      frames[emptyIdx] = page;
      fifoOrder.push(emptyIdx);
    } else if (algo === 'fifo') {
      const victimSlot = fifoOrder.shift()!;
      evicted = frames[victimSlot];
      frames[victimSlot] = page;
      fifoOrder.push(victimSlot);
    } else if (algo === 'lru') {
      let victimSlot = 0;
      let oldest = Infinity;
      frames.forEach((f, idx) => {
        const u = lastUsed.get(f!) ?? -1;
        if (u < oldest) { oldest = u; victimSlot = idx; }
      });
      evicted = frames[victimSlot];
      frames[victimSlot] = page;
    } else {
      // Optimal (Belady): evict page used farthest in future (or never)
      let victimSlot = 0;
      let farthest = -1;
      frames.forEach((f, idx) => {
        let nextUse = refs.indexOf(f!, i + 1);
        if (nextUse === -1) nextUse = Infinity;
        if (nextUse > farthest) { farthest = nextUse; victimSlot = idx; }
      });
      evicted = frames[victimSlot];
      frames[victimSlot] = page;
    }
    lastUsed.set(page, i);
    steps.push({ step: i + 1, page, frames: frames.slice(), hit: false, evicted });
  });

  const total = refs.length || 1;
  return {
    algo,
    steps,
    hits,
    faults,
    hitRate: round2((hits / total) * 100),
    faultRate: round2((faults / total) * 100),
  };
}

// ============================================================
// 3. DISK SCHEDULING (FCFS, SSTF, SCAN, C-SCAN, LOOK, C-LOOK)
// ============================================================
export type DiskAlgo = 'fcfs' | 'sstf' | 'scan' | 'cscan' | 'look' | 'clook';

export interface DiskResult {
  algo: DiskAlgo;
  sequence: number[];
  totalSeek: number;
}

export function runDiskScheduling(
  algo: DiskAlgo,
  requests: number[],
  head: number,
  maxTrack = 199,
  direction: 'right' | 'left' = 'right'
): DiskResult {
  const clean = requests.map((r) => Math.max(0, Math.min(maxTrack, Math.round(r))));
  const seq: number[] = [Math.max(0, Math.min(maxTrack, Math.round(head)))];

  if (algo === 'fcfs') {
    seq.push(...clean);
  } else if (algo === 'sstf') {
    const pool = clean.slice();
    let cur = seq[0];
    while (pool.length > 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      pool.forEach((p, idx) => {
        const d = Math.abs(p - cur);
        if (d < bestDist) { bestDist = d; bestIdx = idx; }
      });
      cur = pool.splice(bestIdx, 1)[0];
      seq.push(cur);
    }
  } else {
    const cur = seq[0];
    const left = clean.filter((r) => r < cur).sort((a, b) => a - b);
    const right = clean.filter((r) => r >= cur).sort((a, b) => a - b);
    if (algo === 'scan') {
      if (direction === 'right') {
        seq.push(...right);
        if (left.length > 0) { seq.push(maxTrack); seq.push(...left.reverse()); }
      } else {
        seq.push(...left.reverse());
        if (right.length > 0) { seq.push(0); seq.push(...right); }
      }
    } else if (algo === 'cscan') {
      if (direction === 'right') {
        seq.push(...right);
        if (left.length > 0) { seq.push(maxTrack, 0, ...left); }
      } else {
        seq.push(...left.reverse());
        if (right.length > 0) { seq.push(0, maxTrack, ...right.reverse()); }
      }
    } else if (algo === 'look') {
      if (direction === 'right') seq.push(...right, ...left.reverse());
      else seq.push(...left.reverse(), ...right);
    } else {
      // C-LOOK
      if (direction === 'right') seq.push(...right, ...left);
      else seq.push(...left.reverse(), ...right.reverse());
    }
  }

  let totalSeek = 0;
  for (let i = 1; i < seq.length; i++) totalSeek += Math.abs(seq[i] - seq[i - 1]);
  return { algo, sequence: seq, totalSeek };
}

// ============================================================
// 4. MEMORY ALLOCATION (First Fit, Best Fit, Worst Fit)
// ============================================================
export type MemAlgo = 'first' | 'best' | 'worst';

export interface MemResult {
  algo: MemAlgo;
  allocations: Array<{ processIdx: number; size: number; blockIdx: number | null }>;
  remaining: number[];
  original: number[];
  totalInternalFrag: number;
}

export function runMemoryAllocation(algo: MemAlgo, blockSizes: number[], processSizes: number[]): MemResult {
  const original = blockSizes.map((b) => Math.max(1, Math.round(b)));
  const remaining = original.slice();
  const allocations: MemResult['allocations'] = [];

  processSizes.forEach((pSize, pIdx) => {
    const size = Math.max(1, Math.round(pSize));
    let chosen = -1;
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i] < size) continue;
      if (chosen === -1) chosen = i;
      else if (algo === 'best' && remaining[i] < remaining[chosen]) chosen = i;
      else if (algo === 'worst' && remaining[i] > remaining[chosen]) chosen = i;
      if (algo === 'first') break;
    }
    if (chosen !== -1) {
      remaining[chosen] -= size;
      allocations.push({ processIdx: pIdx, size, blockIdx: chosen });
    } else {
      allocations.push({ processIdx: pIdx, size, blockIdx: null });
    }
  });

  const usedBlocks = new Set(allocations.filter((a) => a.blockIdx !== null).map((a) => a.blockIdx!));
  const totalInternalFrag = Array.from(usedBlocks).reduce((s, idx) => s + remaining[idx], 0);
  return { algo, allocations, remaining, original, totalInternalFrag };
}
