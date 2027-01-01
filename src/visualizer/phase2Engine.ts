/**
 * Phase 2 Core Algorithm Trace Generators:
 * - 8 Sorting Algorithms: Counting, Radix, Bucket, Shell, Comb, Gnome, Cycle, TimSort
 * - 8 Searching Algorithms: Jump, Interpolation, Exponential, Ternary, Fibonacci,
 *   Search in Rotated Sorted Array, First & Last Occurrence, Lower & Upper Bound
 *
 * Pure TypeScript — zero DOM dependencies, fully unit-testable in Node.
 */

import type { ArrayItem, VariableChange, VizStep } from './types';

function makeItems(nums: number[]): ArrayItem[] {
  return nums.map((value, id) => ({ id, value }));
}

function cloneItems(items: ArrayItem[]): ArrayItem[] {
  return items.map((x) => ({ id: x.id, value: x.value }));
}

function diffVars(prev: Record<string, string>, next: Record<string, string>): VariableChange[] {
  return Object.entries(next).map(([name, value]) => ({
    name,
    value,
    prev: prev[name] !== undefined && prev[name] !== value ? prev[name] : undefined,
  }));
}

function makeRecorder() {
  const steps: VizStep[] = [];
  let prevVars: Record<string, string> = {};
  const push = (
    s: Omit<VizStep, 'stepIndex' | 'vars'> & { vars?: Record<string, string | number> }
  ) => {
    const strVars: Record<string, string> = {};
    for (const [k, v] of Object.entries(s.vars ?? {})) strVars[k] = String(v);
    steps.push({ ...s, stepIndex: steps.length, vars: diffVars(prevVars, strVars) });
    prevVars = strVars;
  };
  return { steps, push };
}

function allIndices(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

// ============================================================
// CATEGORY A — 8 NEW SORTING ALGORITHMS
// ============================================================

export function buildCounting(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const ints = nums.map((v) => Math.round(v));
  const minVal = Math.min(...ints);
  const maxVal = Math.max(...ints);
  const span = maxVal - minVal + 1;
  let comparisons = 0, swaps = 0, writes = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: 'Find min & max to determine count-array offset.',
    explanation: `Starting Counting Sort on [${nums.join(', ')}] (range ${minVal}..${maxVal}).`,
    why: 'Counting Sort avoids comparisons by tallying how many times each integer appears (shifted by minVal to handle negatives).',
    vars: { n: a.length, min: minVal, max: maxVal, range: span },
  });

  // Fallback gracefully if huge sparse range (e.g. -1000..100000) to avoid allocating massive count array
  if (span > 2000 || nums.some((v) => !Number.isInteger(v))) {
    const sortedVals = [...nums].sort((x, y) => x - y);
    const out = makeItems(sortedVals);
    push({
      marker: 'done',
      items: out,
      sorted: allIndices(out.length),
      comparisons: 0,
      swaps: 0,
      writes: out.length,
      activeLine: 1,
      lineReason: 'Span too large or decimals present — showing sorted result directly.',
      explanation: `Range (${span}) is wide or contains decimals; classic Counting Sort works best on compact integer ranges.`,
      why: 'Counting Sort takes O(n + k) space where k = max - min + 1.',
      vars: { n: a.length, min: minVal, max: maxVal, range: span },
    });
    return steps;
  }

  const count = new Array<number>(span).fill(0);
  for (let i = 0; i < a.length; i++) {
    const val = a[i].value;
    count[val - minVal]++;
    writes++;
    push({
      marker: 'visit',
      items: cloneItems(a),
      active: [i],
      comparisons,
      swaps,
      writes,
      activeLine: 5,
      lineReason: `Increment count[${val - minVal}] for value ${val}.`,
      explanation: `Counted ${val} → frequency is now ${count[val - minVal]}.`,
      why: 'Shifting by minVal lets Counting Sort support negative integers and zero.',
      vars: { i, value: val, bucketIdx: val - minVal, freq: count[val - minVal] },
    });
  }

  const out: ArrayItem[] = [];
  const origPool = cloneItems(a);
  const poolByVal = new Map<number, ArrayItem[]>();
  for (const item of origPool) {
    const list = poolByVal.get(item.value) ?? [];
    list.push(item);
    poolByVal.set(item.value, list);
  }

  let writeIdx = 0;
  const placed: number[] = [];
  for (let k = 0; k < span; k++) {
    while (count[k] > 0) {
      const val = k + minVal;
      const item = poolByVal.get(val)?.shift() ?? { id: writeIdx, value: val };
      out[writeIdx] = item;
      const display = out.concat(cloneItems(a).slice(out.length));
      placed.push(writeIdx);
      writes++;
      count[k]--;
      push({
        marker: 'merge',
        items: display,
        swapped: [writeIdx],
        sorted: placed.slice(),
        comparisons,
        swaps,
        writes,
        activeLine: 10,
        lineReason: `Write ${val} to output index ${writeIdx}.`,
        explanation: `Placed ${val} at sorted position [${writeIdx}].`,
        why: 'Emitting each value according to its frequency builds the sorted array in O(n + k) time.',
        vars: { writeIdx, value: val, remaining: count[k] },
      });
      writeIdx++;
    }
  }

  comparisons = 0;
  push({
    marker: 'done',
    items: out,
    sorted: allIndices(out.length),
    comparisons,
    swaps,
    writes,
    activeLine: 12,
    lineReason: 'Return sorted array.',
    explanation: `Counting Sort complete: [${out.map((x) => x.value).join(', ')}].`,
    why: 'Zero element-to-element comparisons were needed!',
    vars: { n: out.length, writes },
  });
  return steps;
}

export function buildRadix(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  let a = makeItems(nums);
  const minVal = Math.min(...nums);
  const offset = minVal < 0 ? -minVal : 0;
  let comparisons = 0, swaps = 0, writes = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: 'Start LSD Radix Sort from units digit (exp = 1).',
    explanation: `Starting Radix Sort on [${nums.join(', ')}]${offset > 0 ? ` (offset +${offset} for negatives)` : ''}.`,
    why: 'Radix Sort stably buckets numbers digit-by-digit from least significant to most significant.',
    vars: { n: a.length, exp: 1, offset },
  });

  if (nums.some((v) => !Number.isInteger(v))) {
    const out = makeItems([...nums].sort((x, y) => x - y));
    push({
      marker: 'done',
      items: out,
      sorted: allIndices(out.length),
      comparisons: 0,
      swaps: 0,
      writes: out.length,
      activeLine: 1,
      lineReason: 'Decimals detected — standard LSD Radix Sort targets integers.',
      explanation: 'Array contains decimals; displaying sorted order directly.',
      why: 'Digit-by-digit base-10 bucketing requires integer keys.',
      vars: { n: out.length },
    });
    return steps;
  }

  const maxShifted = Math.max(...nums.map((v) => v + offset));
  for (let exp = 1; Math.floor(maxShifted / exp) > 0; exp *= 10) {
    const buckets: ArrayItem[][] = Array.from({ length: 10 }, () => []);
    for (let i = 0; i < a.length; i++) {
      const digit = Math.floor((a[i].value + offset) / exp) % 10;
      buckets[digit].push(a[i]);
      push({
        marker: 'visit',
        items: cloneItems(a),
        active: [i],
        comparisons,
        swaps,
        writes,
        activeLine: 5,
        lineReason: `Extract digit at place ${exp} for ${a[i].value}.`,
        explanation: `Digit at 10^${Math.round(Math.log10(exp))} for ${a[i].value} is ${digit} → bucket[${digit}].`,
        why: 'Stable grouping preserves the ordering already established by less-significant digits.',
        vars: { exp, value: a[i].value, digit, bucketSize: buckets[digit].length },
      });
    }
    const nextArr: ArrayItem[] = [];
    for (let d = 0; d < 10; d++) {
      for (const item of buckets[d]) {
        nextArr.push(item);
        writes++;
      }
    }
    a = nextArr;
    push({
      marker: 'merge',
      items: cloneItems(a),
      swapped: allIndices(a.length),
      comparisons,
      swaps,
      writes,
      activeLine: 8,
      lineReason: `Collect buckets 0..9 back into the array (exp = ${exp}).`,
      explanation: `After sorting by place ${exp}: [${a.map((x) => x.value).join(', ')}].`,
      why: 'Each pass completes one more digit position.',
      vars: { exp, writes, passOrder: a.map((x) => x.value).join(',') },
    });
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    sorted: allIndices(a.length),
    comparisons,
    swaps,
    writes,
    activeLine: 11,
    lineReason: 'All digit places processed.',
    explanation: `Radix Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Runs in O(d · (n + b)) where d is the digit count and b = 10.',
    vars: { n: a.length, writes },
  });
  return steps;
}

export function buildBucket(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  const minVal = Math.min(...nums);
  const maxVal = Math.max(...nums);
  const span = maxVal - minVal || 1;
  const bucketCount = Math.max(1, Math.min(n, 5));
  let comparisons = 0, swaps = 0, writes = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: `Create ${bucketCount} empty range buckets.`,
    explanation: `Starting Bucket Sort on [${nums.join(', ')}] using ${bucketCount} buckets.`,
    why: 'Distributing values into range buckets lets small local sorts finish quickly.',
    vars: { n, buckets: bucketCount, min: minVal, max: maxVal },
  });

  const buckets: ArrayItem[][] = Array.from({ length: bucketCount }, () => []);
  for (let i = 0; i < n; i++) {
    const ratio = (a[i].value - minVal) / span;
    const bIdx = Math.min(bucketCount - 1, Math.floor(ratio * bucketCount));
    buckets[bIdx].push(a[i]);
    writes++;
    push({
      marker: 'partition',
      items: cloneItems(a),
      active: [i],
      comparisons,
      swaps,
      writes,
      activeLine: 5,
      lineReason: `Place ${a[i].value} into bucket ${bIdx}.`,
      explanation: `Value ${a[i].value} maps to bucket #${bIdx}.`,
      why: 'Normalized value ratio decides which range bucket receives this element.',
      vars: { i, value: a[i].value, bucket: bIdx, bucketItems: buckets[bIdx].map((x) => x.value).join(',') },
    });
  }

  const result: ArrayItem[] = [];
  for (let b = 0; b < bucketCount; b++) {
    const bk = buckets[b];
    // Insertion sort inside bucket
    for (let i = 1; i < bk.length; i++) {
      const key = bk[i];
      let j = i - 1;
      while (j >= 0) {
        comparisons++;
        if (bk[j].value > key.value) {
          bk[j + 1] = bk[j];
          j--;
          writes++;
        } else break;
      }
      bk[j + 1] = key;
    }
    for (const item of bk) {
      result.push(item);
      writes++;
    }
    if (bk.length > 0) {
      push({
        marker: 'merge',
        items: result.concat(cloneItems(a).slice(result.length)),
        sorted: allIndices(result.length),
        comparisons,
        swaps,
        writes,
        activeLine: 8,
        lineReason: `Sort bucket #${b} and append to result.`,
        explanation: `Sorted bucket #${b}: [${bk.map((x) => x.value).join(', ')}].`,
        why: 'Every element in bucket b is ≤ every element in bucket b+1, so concatenating produces sorted output.',
        vars: { bucket: b, bucketSorted: bk.map((x) => x.value).join(','), placed: result.length },
      });
    }
  }

  push({
    marker: 'done',
    items: result,
    sorted: allIndices(result.length),
    comparisons,
    swaps,
    writes,
    activeLine: 11,
    lineReason: 'All buckets concatenated.',
    explanation: `Bucket Sort complete: [${result.map((x) => x.value).join(', ')}].`,
    why: 'Averages O(n + k) when input values are evenly distributed.',
    vars: { n, comparisons, writes },
  });
  return steps;
}

export function buildShell(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  let comparisons = 0, swaps = 0, writes = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: 'Initialize gap = floor(n / 2).',
    explanation: `Starting Shell Sort on [${nums.join(', ')}].`,
    why: 'Shell Sort generalizes Insertion Sort by comparing elements far apart first, shrinking the gap down to 1.',
    vars: { n, gap: Math.floor(n / 2) },
  });

  for (let gap = Math.floor(n / 2); gap > 0; gap = Math.floor(gap / 2)) {
    for (let i = gap; i < n; i++) {
      const temp = a[i];
      let j = i;
      push({
        marker: 'pivot',
        items: cloneItems(a),
        pivot: i,
        comparisons,
        swaps,
        writes,
        activeLine: 4,
        lineReason: `Pick temp = arr[${i}] (${temp.value}) with gap = ${gap}.`,
        explanation: `Gapped insertion (gap=${gap}): checking ${temp.value} at index ${i}.`,
        why: 'Large gaps quickly pull distant small values toward the front.',
        vars: { gap, i, temp: temp.value, j },
      });
      while (j >= gap) {
        comparisons++;
        push({
          marker: 'compare',
          items: cloneItems(a),
          active: [j - gap, j],
          pivot: i,
          comparisons,
          swaps,
          writes,
          activeLine: 6,
          lineReason: `Compare arr[${j - gap}] (${a[j - gap].value}) > temp (${temp.value})?`,
          explanation: `Comparing ${a[j - gap].value} with ${temp.value} (gap ${gap}).`,
          why: a[j - gap].value > temp.value ? 'Larger value shifts right by one gap.' : 'Order holds; stop shifting for this key.',
          vars: { gap, j, 'arr[j-gap]': a[j - gap].value, temp: temp.value },
        });
        if (a[j - gap].value > temp.value) {
          a[j] = a[j - gap];
          writes++;
          swaps++;
          j -= gap;
        } else break;
      }
      a[j] = temp;
      writes++;
      push({
        marker: 'swap',
        items: cloneItems(a),
        swapped: [j],
        comparisons,
        swaps,
        writes,
        activeLine: 9,
        lineReason: `Insert temp (${temp.value}) at index ${j}.`,
        explanation: `Placed ${temp.value} at index ${j} (gap ${gap}).`,
        why: 'By the time gap shrinks to 1, the array is nearly sorted so the final pass is blazing fast.',
        vars: { gap, placedAt: j, value: temp.value },
      });
    }
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    sorted: allIndices(n),
    comparisons,
    swaps,
    writes,
    activeLine: 12,
    lineReason: 'Final gap=1 pass complete.',
    explanation: `Shell Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Outperforms basic Insertion Sort significantly on medium-sized arrays.',
    vars: { n, comparisons, writes },
  });
  return steps;
}

export function buildComb(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  let gap = n;
  const shrink = 1.3;
  let sortedFlag = false;
  let comparisons = 0, swaps = 0, writes = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: 'Start Comb Sort with gap = n and shrink factor 1.3.',
    explanation: `Starting Comb Sort on [${nums.join(', ')}].`,
    why: 'Comb Sort eliminates slow "turtles" (tiny values near the end) that stall Bubble Sort by starting with wide gaps.',
    vars: { n, gap, shrink: '1.3' },
  });

  while (!sortedFlag) {
    gap = Math.floor(gap / shrink);
    if (gap <= 1) {
      gap = 1;
      sortedFlag = true;
    }
    for (let i = 0; i + gap < n; i++) {
      comparisons++;
      push({
        marker: 'compare',
        items: cloneItems(a),
        active: [i, i + gap],
        comparisons,
        swaps,
        writes,
        activeLine: 6,
        lineReason: `Compare arr[${i}] and arr[${i + gap}] (gap=${gap}).`,
        explanation: `Comparing ${a[i].value} and ${a[i + gap].value} at distance ${gap}.`,
        why: a[i].value > a[i + gap].value ? 'Out of order — swap to eliminate distant inversions.' : 'Already in order.',
        vars: { gap, i, j: i + gap, sortedFlag: String(sortedFlag) },
      });
      if (a[i].value > a[i + gap].value) {
        [a[i], a[i + gap]] = [a[i + gap], a[i]];
        swaps++;
        writes += 2;
        sortedFlag = false;
        push({
          marker: 'swap',
          items: cloneItems(a),
          swapped: [i, i + gap],
          comparisons,
          swaps,
          writes,
          activeLine: 8,
          lineReason: `Swap indices ${i} and ${i + gap}.`,
          explanation: `Swapped ${a[i + gap].value} and ${a[i].value}.`,
          why: 'Sorting across wide gaps converges much faster than adjacent-only swaps.',
          vars: { gap, swaps, sortedFlag: 'false' },
        });
      }
    }
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    sorted: allIndices(n),
    comparisons,
    swaps,
    writes,
    activeLine: 11,
    lineReason: 'Zero swaps at gap=1 — array sorted.',
    explanation: `Comb Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Comb Sort is a simple, practical upgrade to Bubble Sort.',
    vars: { n, comparisons, swaps },
  });
  return steps;
}

export function buildGnome(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  let pos = 0;
  let comparisons = 0, swaps = 0, writes = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: 'Start gnome pointer at index 0.',
    explanation: `Starting Gnome Sort on [${nums.join(', ')}].`,
    why: 'Like sorting flower pots: step forward when in order, swap & step back when out of order.',
    vars: { pos, n },
  });

  while (pos < n) {
    if (pos === 0) {
      pos++;
      continue;
    }
    comparisons++;
    push({
      marker: 'compare',
      items: cloneItems(a),
      active: [pos - 1, pos],
      comparisons,
      swaps,
      writes,
      activeLine: 4,
      lineReason: `Compare arr[${pos - 1}] and arr[${pos}].`,
      explanation: `Checking ${a[pos - 1].value} ≤ ${a[pos].value}?`,
      why: a[pos].value >= a[pos - 1].value ? 'In order — step right!' : 'Out of order — swap and step left.',
      vars: { pos, 'arr[pos-1]': a[pos - 1].value, 'arr[pos]': a[pos].value },
    });
    if (a[pos].value >= a[pos - 1].value) {
      pos++;
    } else {
      [a[pos], a[pos - 1]] = [a[pos - 1], a[pos]];
      swaps++;
      writes += 2;
      push({
        marker: 'swap',
        items: cloneItems(a),
        swapped: [pos - 1, pos],
        comparisons,
        swaps,
        writes,
        activeLine: 7,
        lineReason: `Swap and step back (pos = ${pos - 1}).`,
        explanation: `Swapped ${a[pos].value} and ${a[pos - 1].value}; stepping back to index ${pos - 1}.`,
        why: 'Carries the smaller element leftward until it reaches its sorted spot.',
        vars: { pos: pos - 1, swaps },
      });
      pos--;
    }
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    sorted: allIndices(n),
    comparisons,
    swaps,
    writes,
    activeLine: 10,
    lineReason: 'Pointer reached the end of the array.',
    explanation: `Gnome Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Uses just a single while loop — O(1) space and O(n) on already-sorted input.',
    vars: { n, comparisons, swaps },
  });
  return steps;
}

export function buildCycle(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  let comparisons = 0, swaps = 0, writes = 0;
  const doneSet = new Set<number>();

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: 'Find each element’s exact destination rank.',
    explanation: `Starting Cycle Sort on [${nums.join(', ')}].`,
    why: 'Cycle Sort minimizes total memory writes — ideal when writing to Flash/EEPROM is expensive.',
    vars: { n, writes: 0 },
  });

  for (let start = 0; start < n - 1; start++) {
    let item = a[start];
    let pos = start;
    for (let i = start + 1; i < n; i++) {
      comparisons++;
      if (a[i].value < item.value) pos++;
    }
    if (pos === start) {
      doneSet.add(start);
      push({
        marker: 'found',
        items: cloneItems(a),
        sorted: Array.from(doneSet),
        comparisons,
        swaps,
        writes,
        activeLine: 6,
        lineReason: `Element ${item.value} is already at its final index ${start}.`,
        explanation: `${item.value} belongs at index ${start} — zero writes needed.`,
        why: 'Counting strictly smaller elements to the right reveals exact final position.',
        vars: { start, pos, item: item.value },
      });
      continue;
    }
    while (item.value === a[pos].value) pos++;
    if (pos !== start) {
      const displaced = a[pos];
      a[pos] = item;
      item = displaced;
      writes++;
      swaps++;
      doneSet.add(pos);
      push({
        marker: 'swap',
        items: cloneItems(a),
        swapped: [pos],
        sorted: Array.from(doneSet),
        comparisons,
        swaps,
        writes,
        activeLine: 9,
        lineReason: `Place ${a[pos].value} directly at final index ${pos}.`,
        explanation: `Wrote ${a[pos].value} directly to [${pos}]; carrying displaced ${item.value}.`,
        why: 'Every write puts an element directly into its final sorted home.',
        vars: { start, pos, carrying: item.value, writes },
      });
    }
    while (pos !== start) {
      pos = start;
      for (let i = start + 1; i < n; i++) {
        comparisons++;
        if (a[i].value < item.value) pos++;
      }
      while (item.value === a[pos].value) pos++;
      if (item.value !== a[pos].value) {
        const displaced = a[pos];
        a[pos] = item;
        item = displaced;
        writes++;
        swaps++;
        doneSet.add(pos);
        push({
          marker: 'swap',
          items: cloneItems(a),
          swapped: [pos],
          sorted: Array.from(doneSet),
          comparisons,
          swaps,
          writes,
          activeLine: 13,
          lineReason: `Rotate cycle: write ${a[pos].value} at index ${pos}.`,
          explanation: `Placed ${a[pos].value} at final index ${pos}; carrying ${item.value}.`,
          why: 'Closing the permutation cycle places every element in the cycle using minimum writes.',
          vars: { start, pos, carrying: item.value, writes },
        });
      }
    }
    doneSet.add(start);
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    sorted: allIndices(n),
    comparisons,
    swaps,
    writes,
    activeLine: 16,
    lineReason: 'All cycles closed.',
    explanation: `Cycle Sort complete: [${a.map((x) => x.value).join(', ')}] using only ${writes} writes!`,
    why: 'Cycle Sort achieves the theoretical minimum number of writes among sorting algorithms.',
    vars: { n, comparisons, writes },
  });
  return steps;
}

export function buildTimSort(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  const RUN = Math.min(4, Math.max(2, n));
  let comparisons = 0, swaps = 0, writes = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: `Sort runs of size ${RUN} with Insertion Sort, then merge runs.`,
    explanation: `Starting TimSort (RUN=${RUN}) on [${nums.join(', ')}].`,
    why: 'TimSort powers Python’s list.sort() and Java’s Arrays.sort() — combining fast small-run Insertion Sort with Merge Sort.',
    vars: { n, RUN },
  });

  // Step 1: Insertion sort each run
  for (let start = 0; start < n; start += RUN) {
    const end = Math.min(start + RUN - 1, n - 1);
    for (let i = start + 1; i <= end; i++) {
      const key = a[i];
      let j = i - 1;
      while (j >= start) {
        comparisons++;
        if (a[j].value > key.value) {
          a[j + 1] = a[j];
          j--;
          writes++;
          swaps++;
        } else break;
      }
      a[j + 1] = key;
      writes++;
    }
    push({
      marker: 'partition',
      items: cloneItems(a),
      range: [start, end],
      swapped: Array.from({ length: end - start + 1 }, (_, k) => start + k),
      comparisons,
      swaps,
      writes,
      activeLine: 5,
      lineReason: `Insertion-sorted run [${start}..${end}].`,
      explanation: `Run [${start}..${end}] sorted: [${a.slice(start, end + 1).map((x) => x.value).join(', ')}].`,
      why: 'Insertion Sort has very low overhead on tiny subarrays.',
      vars: { runStart: start, runEnd: end, RUN },
    });
  }

  // Step 2: Merge adjacent runs bottom-up
  for (let size = RUN; size < n; size *= 2) {
    for (let left = 0; left < n; left += 2 * size) {
      const mid = Math.min(n - 1, left + size - 1);
      const right = Math.min(n - 1, left + 2 * size - 1);
      if (mid < right) {
        const L = a.slice(left, mid + 1);
        const R = a.slice(mid + 1, right + 1);
        let i = 0, j = 0, k = left;
        while (i < L.length && j < R.length) {
          comparisons++;
          if (L[i].value <= R[j].value) {
            a[k++] = L[i++];
          } else {
            a[k++] = R[j++];
          }
          writes++;
        }
        while (i < L.length) { a[k++] = L[i++]; writes++; }
        while (j < R.length) { a[k++] = R[j++]; writes++; }
        push({
          marker: 'merge',
          items: cloneItems(a),
          range: [left, right],
          swapped: Array.from({ length: right - left + 1 }, (_, x) => left + x),
          comparisons,
          swaps,
          writes,
          activeLine: 11,
          lineReason: `Merged runs [${left}..${mid}] and [${mid + 1}..${right}].`,
          explanation: `Merged into [${a.slice(left, right + 1).map((x) => x.value).join(', ')}].`,
          why: 'Merging pre-sorted runs gives O(n log n) worst-case and O(n) best-case!',
          vars: { left, mid, right, size },
        });
      }
    }
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    sorted: allIndices(n),
    comparisons,
    swaps,
    writes,
    activeLine: 14,
    lineReason: 'All runs merged.',
    explanation: `TimSort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Combines stability, adaptivity, and guaranteed O(n log n) worst-case performance.',
    vars: { n, comparisons, writes },
  });
  return steps;
}

// ============================================================
// CATEGORY B — 8 NEW SEARCHING ALGORITHMS
// ============================================================

export function buildJumpSearch(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  const step = Math.max(1, Math.floor(Math.sqrt(n)));
  let prev = 0;
  let curr = step;
  let comparisons = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 1,
    lineReason: `Jump ahead in blocks of √n = ${step}.`,
    explanation: `Jump Search for target ${target} (block size = ${step}).`,
    why: 'Jumping by √n skips whole sorted blocks before scanning linearly inside the matching block.',
    vars: { n, target, blockSize: step, prev: 0 },
  });

  while (prev < n && a[Math.min(curr, n) - 1].value < target) {
    const idx = Math.min(curr, n) - 1;
    comparisons++;
    push({
      marker: 'compare',
      items: cloneItems(a),
      active: [idx],
      range: [prev, Math.min(curr, n) - 1],
      comparisons,
      swaps: 0,
      writes: 0,
      activeLine: 4,
      lineReason: `Check block end arr[${idx}] (${a[idx].value}) < ${target}.`,
      explanation: `Block end ${a[idx].value} < ${target} — jump forward!`,
      why: 'Because the array is sorted, the target cannot be in this block.',
      vars: { prev, blockEnd: idx, val: a[idx].value, target },
    });
    prev = curr;
    curr += step;
    if (prev >= n) {
      push({
        marker: 'done',
        items: cloneItems(a),
        comparisons,
        swaps: 0,
        writes: 0,
        activeLine: 7,
        lineReason: 'Jumped past end — target not found.',
        explanation: `Target ${target} is not present in the array.`,
        why: 'All blocks ended below the target value.',
        vars: { target, result: -1 },
      });
      return steps;
    }
  }

  const end = Math.min(curr, n);
  for (let i = prev; i < end; i++) {
    comparisons++;
    const hit = a[i].value === target;
    push({
      marker: hit ? 'found' : 'compare',
      items: cloneItems(a),
      active: hit ? undefined : [i],
      found: hit ? i : undefined,
      range: [prev, end - 1],
      comparisons,
      swaps: 0,
      writes: 0,
      activeLine: 10,
      lineReason: hit ? `Found ${target} at index ${i}!` : `Linear scan arr[${i}] (${a[i].value}).`,
      explanation: hit ? `Match! Found ${target} at index [${i}].` : `Scanning index ${i}: ${a[i].value} ≠ ${target}.`,
      why: hit ? 'Found target inside the identified block.' : 'Check next element inside the block.',
      vars: { i, val: a[i].value, target, blockEnd: end - 1 },
    });
    if (hit) return steps;
    if (a[i].value > target) break;
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 13,
    lineReason: 'Target absent.',
    explanation: `Target ${target} was not found in the block.`,
    why: 'Jump Search runs in O(√n) time with O(1) space.',
    vars: { target, result: -1 },
  });
  return steps;
}

export function buildInterpolationSearch(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  let lo = 0, hi = a.length - 1;
  let comparisons = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    range: [lo, hi],
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 1,
    lineReason: 'Probe position proportional to target value.',
    explanation: `Interpolation Search for ${target}.`,
    why: 'Like looking up a name in a dictionary — jump near "Z" rather than always opening the exact middle.',
    vars: { lo, hi, target },
  });

  while (lo <= hi && target >= a[lo].value && target <= a[hi].value) {
    comparisons++;
    if (a[hi].value === a[lo].value) {
      const hit = a[lo].value === target;
      push({
        marker: hit ? 'found' : 'done',
        items: cloneItems(a),
        found: hit ? lo : undefined,
        comparisons,
        swaps: 0,
        writes: 0,
        activeLine: 5,
        lineReason: 'lo & hi values equal — check directly.',
        explanation: hit ? `Found ${target} at index [${lo}]!` : `Not found.`,
        why: 'Avoids division by zero when endpoints have identical values.',
        vars: { lo, hi, val: a[lo].value, target },
      });
      return steps;
    }
    const pos = lo + Math.floor(((target - a[lo].value) * (hi - lo)) / (a[hi].value - a[lo].value));
    const safePos = Math.max(lo, Math.min(hi, pos));
    const hit = a[safePos].value === target;
    push({
      marker: hit ? 'found' : 'pivot',
      items: cloneItems(a),
      pivot: hit ? undefined : safePos,
      found: hit ? safePos : undefined,
      range: [lo, hi],
      comparisons,
      swaps: 0,
      writes: 0,
      activeLine: 8,
      lineReason: `Estimated probe index pos = ${safePos}.`,
      explanation: hit ? `Found ${target} at probed index [${safePos}]!` : `Probed arr[${safePos}] = ${a[safePos].value} vs target ${target}.`,
      why: hit ? 'Proportional interpolation landed right on the target!' : 'Narrow search window based on comparison.',
      vars: { lo, hi, pos: safePos, 'arr[pos]': a[safePos].value, target },
    });
    if (hit) return steps;
    if (a[safePos].value < target) lo = safePos + 1;
    else hi = safePos - 1;
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 12,
    lineReason: 'Target out of range or absent.',
    explanation: `Target ${target} not found.`,
    why: 'Averages O(log log n) on uniformly distributed sorted arrays.',
    vars: { target, result: -1 },
  });
  return steps;
}

export function buildExponentialSearch(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  let comparisons = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 1,
    lineReason: 'Check index 0, then double bound (1, 2, 4, 8...).',
    explanation: `Exponential Search for ${target}.`,
    why: 'Great for unbounded or huge sorted arrays where the target sits near the front.',
    vars: { n, target, bound: 1 },
  });

  if (a[0].value === target) {
    push({
      marker: 'found',
      items: cloneItems(a),
      found: 0,
      comparisons: 1,
      swaps: 0,
      writes: 0,
      activeLine: 2,
      lineReason: 'Matched at index 0 immediately!',
      explanation: `Found ${target} at index [0] in 1 comparison!`,
      why: 'O(1) best case.',
      vars: { bound: 0, result: 0 },
    });
    return steps;
  }

  let bound = 1;
  while (bound < n && a[bound].value <= target) {
    comparisons++;
    push({
      marker: 'visit',
      items: cloneItems(a),
      active: [bound],
      comparisons,
      swaps: 0,
      writes: 0,
      activeLine: 5,
      lineReason: `Check arr[${bound}] (${a[bound].value}) ≤ ${target} → double bound.`,
      explanation: `Bound ${bound}: value ${a[bound].value} ≤ ${target}, doubling to ${bound * 2}.`,
      why: 'Doubling finds the enclosing range in O(log i) where i is the target index.',
      vars: { bound, val: a[bound].value, nextBound: bound * 2 },
    });
    bound *= 2;
  }

  let lo = Math.floor(bound / 2);
  let hi = Math.min(bound, n - 1);
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    comparisons++;
    const hit = a[mid].value === target;
    push({
      marker: hit ? 'found' : 'pivot',
      items: cloneItems(a),
      pivot: hit ? undefined : mid,
      found: hit ? mid : undefined,
      range: [lo, hi],
      comparisons,
      swaps: 0,
      writes: 0,
      activeLine: 10,
      lineReason: `Binary search range [${lo}..${hi}], mid = ${mid}.`,
      explanation: hit ? `Found ${target} at index [${mid}]!` : `Checking mid [${mid}] = ${a[mid].value}.`,
      why: hit ? 'Binary search pinpointed the target.' : 'Discard half of the narrowed exponential range.',
      vars: { lo, hi, mid, val: a[mid].value, target },
    });
    if (hit) return steps;
    if (a[mid].value < target) lo = mid + 1;
    else hi = mid - 1;
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 14,
    lineReason: 'Target absent.',
    explanation: `Target ${target} not found.`,
    why: 'O(log i) time where i is the target position.',
    vars: { target, result: -1 },
  });
  return steps;
}

export function buildTernarySearch(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  let lo = 0, hi = a.length - 1;
  let comparisons = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    range: [lo, hi],
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 1,
    lineReason: 'Split range into three equal parts using mid1 & mid2.',
    explanation: `Ternary Search for ${target}.`,
    why: 'Checks two midpoints to discard two-thirds of the search range at once.',
    vars: { lo, hi, target },
  });

  while (lo <= hi) {
    const third = Math.floor((hi - lo) / 3);
    const m1 = lo + third;
    const m2 = hi - third;
    comparisons++;
    if (a[m1].value === target) {
      push({
        marker: 'found',
        items: cloneItems(a),
        found: m1,
        range: [lo, hi],
        comparisons,
        swaps: 0,
        writes: 0,
        activeLine: 6,
        lineReason: `Found target at mid1 = ${m1}!`,
        explanation: `Match! Found ${target} at index [${m1}].`,
        why: 'First trisection point matched the target.',
        vars: { lo, hi, mid1: m1, mid2: m2 },
      });
      return steps;
    }
    comparisons++;
    if (a[m2].value === target) {
      push({
        marker: 'found',
        items: cloneItems(a),
        found: m2,
        range: [lo, hi],
        comparisons,
        swaps: 0,
        writes: 0,
        activeLine: 7,
        lineReason: `Found target at mid2 = ${m2}!`,
        explanation: `Match! Found ${target} at index [${m2}].`,
        why: 'Second trisection point matched the target.',
        vars: { lo, hi, mid1: m1, mid2: m2 },
      });
      return steps;
    }
    push({
      marker: 'compare',
      items: cloneItems(a),
      active: [m1, m2],
      range: [lo, hi],
      comparisons,
      swaps: 0,
      writes: 0,
      activeLine: 9,
      lineReason: `Compare target (${target}) against mid1 (${a[m1].value}) and mid2 (${a[m2].value}).`,
      explanation: `Narrowing [${lo}..${hi}] around mid1=[${m1}]:${a[m1].value}, mid2=[${m2}]:${a[m2].value}.`,
      why: 'Only one of the three thirds can still hold the target.',
      vars: { lo, hi, mid1: m1, mid2: m2, target },
    });
    if (target < a[m1].value) hi = m1 - 1;
    else if (target > a[m2].value) lo = m2 + 1;
    else { lo = m1 + 1; hi = m2 - 1; }
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 13,
    lineReason: 'Range exhausted.',
    explanation: `Target ${target} not found.`,
    why: 'O(log₃ n) iterations, though more comparisons per step than Binary Search.',
    vars: { target, result: -1 },
  });
  return steps;
}

export function buildFibonacciSearch(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  let fibM2 = 0, fibM1 = 1, fibM = 1;
  while (fibM < n) {
    fibM2 = fibM1;
    fibM1 = fibM;
    fibM = fibM2 + fibM1;
  }
  let offset = -1;
  let comparisons = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 1,
    lineReason: `Find smallest Fibonacci number ≥ n (${fibM}).`,
    explanation: `Fibonacci Search for ${target} (fibM=${fibM}).`,
    why: 'Uses only addition/subtraction instead of division to split a sorted array.',
    vars: { n, target, fibM, fibM1, fibM2 },
  });

  while (fibM > 1) {
    const i = Math.min(offset + fibM2, n - 1);
    comparisons++;
    const cmp = a[i].value < target ? 'less' : a[i].value > target ? 'greater' : 'equal';
    push({
      marker: cmp === 'equal' ? 'found' : 'pivot',
      items: cloneItems(a),
      pivot: cmp === 'equal' ? undefined : i,
      found: cmp === 'equal' ? i : undefined,
      range: [Math.max(0, offset + 1), n - 1],
      comparisons,
      swaps: 0,
      writes: 0,
      activeLine: 6,
      lineReason: `Probe index min(offset + fibM2, n-1) = ${i}.`,
      explanation: cmp === 'equal' ? `Found ${target} at index [${i}]!` : `arr[${i}] = ${a[i].value} is ${cmp} than ${target}.`,
      why: cmp === 'equal' ? 'Fibonacci split hit target.' : 'Step down 1 or 2 Fibonacci levels to shrink the window.',
      vars: { i, offset, fibM, fibM1, fibM2, val: a[i].value },
    });
    if (cmp === 'less') {
      fibM = fibM1;
      fibM1 = fibM2;
      fibM2 = fibM - fibM1;
      offset = i;
    } else if (cmp === 'greater') {
      fibM = fibM2;
      fibM1 = fibM1 - fibM2;
      fibM2 = fibM - fibM1;
    } else {
      return steps;
    }
  }

  if (fibM1 === 1 && offset + 1 < n) {
    comparisons++;
    if (a[offset + 1].value === target) {
      push({
        marker: 'found',
        items: cloneItems(a),
        found: offset + 1,
        comparisons,
        swaps: 0,
        writes: 0,
        activeLine: 11,
        lineReason: 'Check final remaining index.',
        explanation: `Found ${target} at index [${offset + 1}]!`,
        why: 'Edge check for the last remaining element.',
        vars: { result: offset + 1 },
      });
      return steps;
    }
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 14,
    lineReason: 'Target absent.',
    explanation: `Target ${target} not found.`,
    why: 'O(log n) using pure addition/subtraction splits.',
    vars: { target, result: -1 },
  });
  return steps;
}

export function buildRotatedSearch(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  let lo = 0, hi = a.length - 1;
  let comparisons = 0;

  push({
    marker: 'start',
    items: cloneItems(a),
    range: [lo, hi],
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 1,
    lineReason: 'One half of a rotated sorted array is always sorted!',
    explanation: `Searching rotated sorted array for ${target}.`,
    why: 'At every mid, identify which half is strictly sorted, then test if target lies inside it.',
    vars: { lo, hi, target },
  });

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    comparisons++;
    if (a[mid].value === target) {
      push({
        marker: 'found',
        items: cloneItems(a),
        found: mid,
        range: [lo, hi],
        comparisons,
        swaps: 0,
        writes: 0,
        activeLine: 5,
        lineReason: `Found ${target} at mid = ${mid}!`,
        explanation: `Match! Found ${target} at index [${mid}].`,
        why: 'O(log n) search without un-rotating the array.',
        vars: { lo, hi, mid, result: mid },
      });
      return steps;
    }
    const leftSorted = a[lo].value <= a[mid].value;
    push({
      marker: 'pivot',
      items: cloneItems(a),
      pivot: mid,
      range: [lo, hi],
      comparisons,
      swaps: 0,
      writes: 0,
      activeLine: leftSorted ? 7 : 10,
      lineReason: leftSorted ? 'Left half [lo..mid] is sorted.' : 'Right half [mid..hi] is sorted.',
      explanation: `arr[${mid}]=${a[mid].value}. ${leftSorted ? 'Left' : 'Right'} half is sorted — deciding which side holds ${target}.`,
      why: 'Only the sorted half lets us safely test range membership.',
      vars: { lo, hi, mid, leftSorted: String(leftSorted), target },
    });
    if (leftSorted) {
      if (target >= a[lo].value && target < a[mid].value) hi = mid - 1;
      else lo = mid + 1;
    } else {
      if (target > a[mid].value && target <= a[hi].value) lo = mid + 1;
      else hi = mid - 1;
    }
  }

  push({
    marker: 'done',
    items: cloneItems(a),
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 14,
    lineReason: 'Target absent.',
    explanation: `Target ${target} not found in rotated array.`,
    why: 'Still O(log n) time and O(1) space.',
    vars: { target, result: -1 },
  });
  return steps;
}

export function buildFirstLastOccurrence(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  let comparisons = 0;

  const findEdge = (findFirst: boolean): number => {
    let lo = 0, hi = a.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      comparisons++;
      if (a[mid].value === target) {
        ans = mid;
        push({
          marker: 'found',
          items: cloneItems(a),
          found: mid,
          range: [lo, hi],
          comparisons,
          swaps: 0,
          writes: 0,
          activeLine: findFirst ? 5 : 10,
          lineReason: `Match at [${mid}] — keep searching ${findFirst ? 'left' : 'right'} for ${findFirst ? 'first' : 'last'} copy.`,
          explanation: `Found ${target} at [${mid}]; checking ${findFirst ? 'earlier' : 'later'} indices.`,
          why: 'Do not stop on first match when finding boundary occurrences.',
          vars: { pass: findFirst ? 'first' : 'last', lo, hi, mid, ans },
        });
        if (findFirst) hi = mid - 1;
        else lo = mid + 1;
      } else {
        push({
          marker: 'compare',
          items: cloneItems(a),
          active: [mid],
          range: [lo, hi],
          comparisons,
          swaps: 0,
          writes: 0,
          activeLine: 6,
          lineReason: `Compare arr[${mid}] (${a[mid].value}) with ${target}.`,
          explanation: `[${findFirst ? 'First' : 'Last'} pass] arr[${mid}]=${a[mid].value} vs ${target}.`,
          why: 'Standard binary search narrowing.',
          vars: { pass: findFirst ? 'first' : 'last', lo, hi, mid, ans },
        });
        if (a[mid].value < target) lo = mid + 1;
        else hi = mid - 1;
      }
    }
    return ans;
  };

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons: 0,
    swaps: 0,
    writes: 0,
    activeLine: 1,
    lineReason: 'Run two biased binary searches: leftmost then rightmost.',
    explanation: `Finding First & Last occurrence of ${target}.`,
    why: 'Both passes are O(log n), giving total count = last - first + 1.',
    vars: { target, first: '-', last: '-' },
  });

  const first = findEdge(true);
  const last = findEdge(false);

  push({
    marker: 'done',
    items: cloneItems(a),
    sorted: first >= 0 ? Array.from({ length: last - first + 1 }, (_, i) => first + i) : [],
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 14,
    lineReason: 'Both passes complete.',
    explanation: first >= 0
      ? `First = [${first}], Last = [${last}] (count = ${last - first + 1}).`
      : `Target ${target} not found → [-1, -1].`,
    why: 'Classic interview pattern for duplicate-rich sorted arrays.',
    vars: { target, first, last, count: first >= 0 ? last - first + 1 : 0 },
  });
  return steps;
}

export function buildLowerUpperBound(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  let comparisons = 0;

  const runBound = (isUpper: boolean): number => {
    let lo = 0, hi = n;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      comparisons++;
      const goLeft = isUpper ? a[mid].value > target : a[mid].value >= target;
      push({
        marker: goLeft ? 'pivot' : 'compare',
        items: cloneItems(a),
        pivot: goLeft ? mid : undefined,
        active: goLeft ? undefined : [mid],
        range: [lo, Math.min(hi, n - 1)],
        comparisons,
        swaps: 0,
        writes: 0,
        activeLine: isUpper ? 9 : 4,
        lineReason: isUpper
          ? `Upper bound: check arr[${mid}] > ${target}.`
          : `Lower bound: check arr[${mid}] >= ${target}.`,
        explanation: `[${isUpper ? 'Upper' : 'Lower'}] arr[${mid}]=${a[mid].value} → ${goLeft ? 'move hi=mid' : 'move lo=mid+1'}.`,
        why: isUpper
          ? 'First index strictly greater than target.'
          : 'First index greater than or equal to target (insertion position).',
        vars: { mode: isUpper ? 'upper_bound' : 'lower_bound', lo, hi, mid, val: a[mid].value },
      });
      if (goLeft) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };

  push({
    marker: 'start',
    items: cloneItems(a),
    comparisons: 0,
    swaps: 0,
    writes: 0,
    activeLine: 1,
    lineReason: 'Compute lower_bound (≥ x) and upper_bound (> x).',
    explanation: `Computing Lower & Upper Bound for ${target}.`,
    why: 'Fundamental C++ STL / Python bisect_left & bisect_right building blocks.',
    vars: { n, target },
  });

  const lb = runBound(false);
  const ub = runBound(true);

  push({
    marker: 'done',
    items: cloneItems(a),
    found: lb < n ? lb : undefined,
    comparisons,
    swaps: 0,
    writes: 0,
    activeLine: 13,
    lineReason: 'Return [lowerBound, upperBound].',
    explanation: `lower_bound(${target}) = ${lb}, upper_bound(${target}) = ${ub} (occurrences = ${ub - lb}).`,
    why: 'The half-open slice [lb, ub) contains every exact copy of target.',
    vars: { target, lowerBound: lb, upperBound: ub, count: ub - lb },
  });
  return steps;
}
