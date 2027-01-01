import type { AlgoKey, ArrayItem, GraphPreset, MarkerKind, VariableChange, VizStep } from './types';
import {
  buildBucket,
  buildComb,
  buildCounting,
  buildCycle,
  buildExponentialSearch,
  buildFibonacciSearch,
  buildFirstLastOccurrence,
  buildGnome,
  buildInterpolationSearch,
  buildJumpSearch,
  buildLowerUpperBound,
  buildRadix,
  buildRotatedSearch,
  buildShell,
  buildTernarySearch,
  buildTimSort,
} from './phase2Engine';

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
    steps.push({
      ...s,
      stepIndex: steps.length,
      vars: diffVars(prevVars, strVars),
    });
    prevVars = strVars;
  };
  return { steps, push };
}

function buildBubble(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const sorted: number[] = [];
  let comparisons = 0, swaps = 0, writes = 0;
  push({
    marker: 'start',
    items: cloneItems(a),
    sorted: [],
    comparisons,
    swaps,
    writes,
    activeLine: 1,
    lineReason: 'Initialize outer loop and array.',
    explanation: `Starting Bubble Sort on [${nums.join(', ')}].`,
    why: 'We repeatedly compare neighboring elements so the largest unsorted value bubbles to the right each pass.',
    vars: { n: a.length, i: 0, j: '-', swapped: 'false' },
  });
  for (let i = 0; i < a.length; i++) {
    let swapped = false;
    for (let j = 0; j < a.length - i - 1; j++) {
      comparisons++;
      push({
        marker: 'compare',
        items: cloneItems(a),
        active: [j, j + 1],
        sorted: sorted.slice(),
        comparisons,
        swaps,
        writes,
        activeLine: 6,
        lineReason: `Check if arr[${j}] > arr[${j + 1}].`,
        explanation: `Comparing ${a[j].value} (index ${j}) with ${a[j + 1].value} (index ${j + 1}).`,
        why: a[j].value > a[j + 1].value ? `${a[j].value} is larger, so they are out of order and will swap next.` : 'They are already in ascending order, so no swap is needed.',
        vars: { n: a.length, i, j, 'arr[j]': a[j].value, 'arr[j+1]': a[j + 1].value, swapped: String(swapped) },
      });
      if (a[j].value > a[j + 1].value) {
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
        swaps++; writes += 2; swapped = true;
        push({
          marker: 'swap',
          items: cloneItems(a),
          swapped: [j, j + 1],
          sorted: sorted.slice(),
          comparisons,
          swaps,
          writes,
          activeLine: 7,
          lineReason: `Swap arr[${j}] and arr[${j + 1}].`,
          explanation: `Swapped ${a[j + 1].value} and ${a[j].value} so the larger value moves right.`,
          why: 'Moving larger values rightward gradually places the pass maximum at the end.',
          vars: { n: a.length, i, j, 'arr[j]': a[j].value, 'arr[j+1]': a[j + 1].value, swapped: 'true' },
        });
      }
    }
    sorted.push(a.length - i - 1);
    if (!swapped) {
      push({
        marker: 'done',
        items: cloneItems(a),
        sorted: a.map((_, k) => k),
        comparisons,
        swaps,
        writes,
        activeLine: 11,
        lineReason: 'Early exit: no swaps occurred in this pass.',
        explanation: `No swaps during pass ${i + 1} — array is already sorted!`,
        why: 'If an entire sweep makes zero swaps, every adjacent pair is already in order.',
        vars: { n: a.length, i, swapped: 'false' },
      });
      return steps;
    }
  }
  push({
    marker: 'done',
    items: cloneItems(a),
    sorted: a.map((_, k) => k),
    comparisons,
    swaps,
    writes,
    activeLine: 13,
    lineReason: 'Return fully sorted array.',
    explanation: `Bubble Sort finished: [${a.map((x) => x.value).join(', ')}].`,
    why: 'All elements are now in their final ascending positions.',
    vars: { n: a.length, comparisons, swaps },
  });
  return steps;
}

function buildCocktail(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const sortedSet = new Set<number>();
  let comparisons = 0, swaps = 0, writes = 0, start = 0, end = a.length - 1, swapped = true;
  push({
    marker: 'start', items: cloneItems(a), sorted: [], comparisons, swaps, writes, activeLine: 2,
    lineReason: 'Initialize start and end bounds.',
    explanation: `Starting Cocktail Shaker Sort on [${nums.join(', ')}].`,
    why: 'Sweeping both left-to-right and right-to-left places both max and min values per cycle.',
    vars: { start, end, swapped: 'true' },
  });
  while (swapped && start < end) {
    swapped = false;
    for (let i = start; i < end; i++) {
      comparisons++;
      if (a[i].value > a[i + 1].value) {
        [a[i], a[i + 1]] = [a[i + 1], a[i]]; swaps++; writes += 2; swapped = true;
        push({
          marker: 'swap', items: cloneItems(a), swapped: [i, i + 1], range: [start, end], sorted: [...sortedSet],
          comparisons, swaps, writes, activeLine: 6, lineReason: 'Forward pass swap.',
          explanation: `Forward sweep swapped ${a[i + 1].value} and ${a[i].value} at indices ${i}, ${i + 1}.`,
          why: 'Pushes the largest value in the active range to the right boundary.',
          vars: { start, end, i, dir: '→' },
        });
      }
    }
    sortedSet.add(end--);
    if (!swapped) break;
    swapped = false;
    for (let i = end; i > start; i--) {
      comparisons++;
      if (a[i - 1].value > a[i].value) {
        [a[i - 1], a[i]] = [a[i], a[i - 1]]; swaps++; writes += 2; swapped = true;
        push({
          marker: 'swap', items: cloneItems(a), swapped: [i - 1, i], range: [start, end], sorted: [...sortedSet],
          comparisons, swaps, writes, activeLine: 12, lineReason: 'Backward pass swap.',
          explanation: `Backward sweep swapped ${a[i].value} and ${a[i - 1].value} at indices ${i - 1}, ${i}.`,
          why: 'Pulls the smallest value ("turtle") quickly to the left boundary.',
          vars: { start, end, i, dir: '←' },
        });
      }
    }
    sortedSet.add(start++);
  }
  push({
    marker: 'done', items: cloneItems(a), sorted: a.map((_, k) => k), comparisons, swaps, writes, activeLine: 16,
    lineReason: 'Array is fully sorted.',
    explanation: `Cocktail Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Every pass converged without remaining inversions.',
    vars: { comparisons, swaps },
  });
  return steps;
}

function buildSelection(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const sorted: number[] = [];
  let comparisons = 0, swaps = 0, writes = 0;
  push({
    marker: 'start', items: cloneItems(a), sorted: [], comparisons, swaps, writes, activeLine: 2,
    lineReason: 'Begin scanning unsorted suffix for minimum.',
    explanation: `Starting Selection Sort on [${nums.join(', ')}].`,
    why: 'Selection Sort picks the global minimum from the remaining unsorted items on every pass.',
    vars: { n: a.length, i: 0, minIdx: 0 },
  });
  for (let i = 0; i < a.length - 1; i++) {
    let minIdx = i;
    for (let j = i + 1; j < a.length; j++) {
      comparisons++;
      const isNewMin = a[j].value < a[minIdx].value;
      push({
        marker: 'compare', items: cloneItems(a), active: [j], pivot: minIdx, sorted: sorted.slice(),
        comparisons, swaps, writes, activeLine: 6, lineReason: `Compare arr[${j}] with current min arr[${minIdx}].`,
        explanation: `Checking if ${a[j].value} < current minimum ${a[minIdx].value}.`,
        why: isNewMin ? `Found smaller value ${a[j].value}; updating minIdx to ${j}.` : `${a[minIdx].value} remains the smallest so far.`,
        vars: { i, j, minIdx, minVal: a[minIdx].value },
      });
      if (isNewMin) minIdx = j;
    }
    if (minIdx !== i) {
      [a[i], a[minIdx]] = [a[minIdx], a[i]]; swaps++; writes += 2;
      push({
        marker: 'swap', items: cloneItems(a), swapped: [i, minIdx], sorted: sorted.slice(),
        comparisons, swaps, writes, activeLine: 8, lineReason: `Place minimum at index ${i}.`,
        explanation: `Swapped minimum ${a[i].value} into position ${i}.`,
        why: 'Selection Sort performs at most one swap per pass, minimizing writes.',
        vars: { i, minIdx, placed: a[i].value },
      });
    }
    sorted.push(i);
  }
  push({
    marker: 'done', items: cloneItems(a), sorted: a.map((_, k) => k), comparisons, swaps, writes, activeLine: 10,
    lineReason: 'All positions finalized.',
    explanation: `Selection Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'The last element is automatically in place once n - 1 minimums are fixed.',
    vars: { comparisons, swaps },
  });
  return steps;
}

function buildInsertion(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  let comparisons = 0, swaps = 0, writes = 0;
  push({
    marker: 'start', items: cloneItems(a), sorted: a.length ? [0] : [], comparisons, swaps, writes, activeLine: 1,
    lineReason: 'Single element prefix [0] is trivially sorted.',
    explanation: `Starting Insertion Sort on [${nums.join(', ')}].`,
    why: 'We take each next card (key) and shift larger elements right to insert it cleanly.',
    vars: { n: a.length, i: 1 },
  });
  for (let i = 1; i < a.length; i++) {
    const keyItem = a[i];
    let j = i - 1;
    push({
      marker: 'pivot', items: cloneItems(a), pivot: i, sorted: Array.from({ length: i }, (_, k) => k),
      comparisons, swaps, writes, activeLine: 3, lineReason: `Pick key = arr[${i}] (${keyItem.value}).`,
      explanation: `Selecting key ${keyItem.value} at index ${i} to insert into sorted left side.`,
      why: 'Elements 0..i-1 are already sorted relative to each other.',
      vars: { i, j, key: keyItem.value },
    });
    while (j >= 0) {
      comparisons++;
      if (a[j].value > keyItem.value) {
        a[j + 1] = a[j]; swaps++; writes++;
        push({
          marker: 'swap', items: cloneItems(a), swapped: [j, j + 1], sorted: Array.from({ length: i }, (_, k) => k),
          comparisons, swaps, writes, activeLine: 6, lineReason: `Shift ${a[j].value} right.`,
          explanation: `${a[j].value} > ${keyItem.value}, shifting ${a[j].value} to index ${j + 1}.`,
          why: 'Makes room for the key to move left into sorted position.',
          vars: { i, j, key: keyItem.value },
        });
        j--;
      } else {
        break;
      }
    }
    a[j + 1] = keyItem; writes++;
    push({
      marker: 'merge', items: cloneItems(a), active: [j + 1], sorted: Array.from({ length: i + 1 }, (_, k) => k),
      comparisons, swaps, writes, activeLine: 9, lineReason: `Insert key ${keyItem.value} at index ${j + 1}.`,
      explanation: `Inserted ${keyItem.value} at index ${j + 1}. Prefix [0..${i}] is now sorted.`,
      why: 'Every item left of j+1 is <= key and everything between j+1 and i is > key.',
      vars: { i, insertAt: j + 1, key: keyItem.value },
    });
  }
  push({
    marker: 'done', items: cloneItems(a), sorted: a.map((_, k) => k), comparisons, swaps, writes, activeLine: 11,
    lineReason: 'Return sorted array.',
    explanation: `Insertion Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Prefix expanded to cover all n elements.',
    vars: { comparisons, swaps },
  });
  return steps;
}

function buildMerge(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  let comparisons = 0, swaps = 0, writes = 0;
  push({
    marker: 'start', items: cloneItems(a), sorted: [], comparisons, swaps, writes, activeLine: 11,
    lineReason: 'Start recursive divide-and-conquer.',
    explanation: `Starting Merge Sort on [${nums.join(', ')}].`,
    why: 'Splits array in half recursively down to size 1, then merges sorted halves.',
    vars: { n: a.length, l: 0, r: a.length - 1 },
  });
  const mergeSort = (l: number, r: number, depth: number) => {
    if (l >= r) return;
    const m = (l + r) >> 1;
    push({
      marker: 'partition', items: cloneItems(a), range: [l, r], pivot: m, comparisons, swaps, writes, activeLine: 13,
      lineReason: `Split [${l}..${r}] at mid=${m}.`,
      explanation: `Dividing range [${l}..${r}] into [${l}..${m}] and [${m + 1}..${r}].`,
      why: 'Smaller halves are easier to sort independently before merging.',
      vars: { l, m, r, depth },
    });
    mergeSort(l, m, depth + 1);
    mergeSort(m + 1, r, depth + 1);
    const left = a.slice(l, m + 1);
    const right = a.slice(m + 1, r + 1);
    let i = 0, j = 0, k = l;
    while (i < left.length && j < right.length) {
      comparisons++;
      if (left[i].value <= right[j].value) {
        a[k] = left[i++];
      } else {
        a[k] = right[j++]; swaps++;
      }
      writes++;
      push({
        marker: 'merge', items: cloneItems(a), active: [k], range: [l, r], comparisons, swaps, writes, activeLine: 6,
        lineReason: `Write next smallest merged item at index ${k}.`,
        explanation: `Merged value ${a[k].value} into index ${k} within [${l}..${r}].`,
        why: 'Always picking the smaller front element preserves sorted order and stability.',
        vars: { l, m, r, k, depth, wrote: a[k].value },
      });
      k++;
    }
    while (i < left.length) { a[k] = left[i++]; writes++; k++; }
    while (j < right.length) { a[k] = right[j++]; writes++; k++; }
    push({
      marker: 'merge', items: cloneItems(a), range: [l, r],
      sorted: l === 0 && r === a.length - 1 ? a.map((_, idx) => idx) : [],
      comparisons, swaps, writes, activeLine: 9, lineReason: `Range [${l}..${r}] merged.`,
      explanation: `Completed merge for [${l}..${r}]: [${a.slice(l, r + 1).map((x) => x.value).join(', ')}].`,
      why: 'Combining two sorted subarrays takes linear O(r - l + 1) work.',
      vars: { l, m, r, depth },
    });
  };
  mergeSort(0, a.length - 1, 0);
  push({
    marker: 'done', items: cloneItems(a), sorted: a.map((_, k) => k), comparisons, swaps, writes, activeLine: 17,
    lineReason: 'Return sorted array.',
    explanation: `Merge Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Guaranteed O(n log n) across best, average, and worst cases.',
    vars: { comparisons, writes },
  });
  return steps;
}

function buildQuick(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const fixed = new Set<number>();
  let comparisons = 0, swaps = 0, writes = 0;
  push({
    marker: 'start', items: cloneItems(a), sorted: [], comparisons, swaps, writes, activeLine: 14,
    lineReason: 'Begin recursive Quick Sort.',
    explanation: `Starting Quick Sort on [${nums.join(', ')}].`,
    why: 'Chooses a pivot, puts <= pivot on the left and > pivot on the right, then recurses.',
    vars: { n: a.length, lo: 0, hi: a.length - 1 },
  });
  const qs = (lo: number, hi: number, depth: number) => {
    if (lo > hi) return;
    if (lo === hi) { fixed.add(lo); return; }
    const pivotVal = a[hi].value;
    push({
      marker: 'pivot', items: cloneItems(a), pivot: hi, range: [lo, hi], sorted: [...fixed],
      comparisons, swaps, writes, activeLine: 2, lineReason: `Select pivot = arr[${hi}] (${pivotVal}).`,
      explanation: `Selected pivot ${pivotVal} at index ${hi} for subarray [${lo}..${hi}].`,
      why: 'Lomuto partition places pivot into its final sorted index in one pass.',
      vars: { lo, hi, pivot: pivotVal, i: lo, depth },
    });
    let i = lo;
    for (let j = lo; j < hi; j++) {
      comparisons++;
      if (a[j].value <= pivotVal) {
        if (i !== j) {
          [a[i], a[j]] = [a[j], a[i]]; swaps++; writes += 2;
          push({
            marker: 'swap', items: cloneItems(a), swapped: [i, j], pivot: hi, range: [lo, hi], sorted: [...fixed],
            comparisons, swaps, writes, activeLine: 6, lineReason: `${a[i].value} <= ${pivotVal}: swap i and j.`,
            explanation: `Moved ${a[i].value} left of partition boundary (swapped indices ${i} & ${j}).`,
            why: 'Keeps all elements <= pivot packed at [lo..i].',
            vars: { lo, hi, pivot: pivotVal, i, j, depth },
          });
        }
        i++;
      } else {
        push({
          marker: 'compare', items: cloneItems(a), active: [j], pivot: hi, range: [lo, hi], sorted: [...fixed],
          comparisons, swaps, writes, activeLine: 5, lineReason: `${a[j].value} > ${pivotVal}: leave on right.`,
          explanation: `${a[j].value} is greater than pivot ${pivotVal}; leaving it right of i=${i}.`,
          why: 'Values greater than pivot belong in the right partition.',
          vars: { lo, hi, pivot: pivotVal, i, j, depth },
        });
      }
    }
    if (i !== hi) { [a[i], a[hi]] = [a[hi], a[i]]; swaps++; writes += 2; }
    fixed.add(i);
    push({
      marker: 'partition', items: cloneItems(a), pivot: i, range: [lo, hi], sorted: [...fixed],
      comparisons, swaps, writes, activeLine: 10, lineReason: `Pivot ${pivotVal} locked at index ${i}.`,
      explanation: `Partition complete! Pivot ${pivotVal} is now permanently sorted at index ${i}.`,
      why: 'Left side holds <= pivot and right side holds > pivot.',
      vars: { lo, hi, p: i, pivot: pivotVal, depth },
    });
    qs(lo, i - 1, depth + 1);
    qs(i + 1, hi, depth + 1);
  };
  qs(0, a.length - 1, 0);
  push({
    marker: 'done', items: cloneItems(a), sorted: a.map((_, k) => k), comparisons, swaps, writes, activeLine: 19,
    lineReason: 'All partitions completed.',
    explanation: `Quick Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Average case O(n log n), worst case O(n²) on already-sorted input with last-element pivot.',
    vars: { comparisons, swaps },
  });
  return steps;
}

function buildHeap(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const n = a.length;
  const sorted: number[] = [];
  let comparisons = 0, swaps = 0, writes = 0;
  push({
    marker: 'start', items: cloneItems(a), sorted: [], comparisons, swaps, writes, activeLine: 12,
    lineReason: 'Build max-heap bottom-up.',
    explanation: `Starting Heap Sort on [${nums.join(', ')}].`,
    why: 'In a max-heap, the largest value is always at index 0.',
    vars: { n, phase: 'build-heap' },
  });
  const heapify = (size: number, i: number, phase: string) => {
    let lg = i;
    const l = 2 * i + 1, r = 2 * i + 2;
    if (l < size) { comparisons++; if (a[l].value > a[lg].value) lg = l; }
    if (r < size) { comparisons++; if (a[r].value > a[lg].value) lg = r; }
    if (lg !== i) {
      [a[i], a[lg]] = [a[lg], a[i]]; swaps++; writes += 2;
      push({
        marker: 'swap', items: cloneItems(a), swapped: [i, lg], range: [0, size - 1], sorted: sorted.slice(),
        comparisons, swaps, writes, activeLine: 6, lineReason: `Sift down index ${i} ↔ ${lg}.`,
        explanation: `Swapped parent/child at indices ${i} & ${lg} to restore max-heap property.`,
        why: 'Every parent in a max-heap must be >= both of its children.',
        vars: { heapSize: size, i, largest: lg, phase },
      });
      heapify(size, lg, phase);
    }
  };
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) heapify(n, i, 'build-heap');
  for (let end = n - 1; end > 0; end--) {
    [a[0], a[end]] = [a[end], a[0]]; swaps++; writes += 2;
    sorted.push(end);
    push({
      marker: 'swap', items: cloneItems(a), swapped: [0, end], pivot: end, sorted: sorted.slice(),
      comparisons, swaps, writes, activeLine: 15, lineReason: `Extract max ${a[end].value} to index ${end}.`,
      explanation: `Moved max root ${a[end].value} into its final sorted position ${end}.`,
      why: 'Heap size shrinks by 1 while sorted suffix grows.',
      vars: { heapSize: end, extracted: a[end].value, phase: 'extract' },
    });
    heapify(end, 0, 'extract');
  }
  push({
    marker: 'done', items: cloneItems(a), sorted: a.map((_, k) => k), comparisons, swaps, writes, activeLine: 18,
    lineReason: 'Return sorted array.',
    explanation: `Heap Sort complete: [${a.map((x) => x.value).join(', ')}].`,
    why: 'Guaranteed O(n log n) time with O(1) extra space.',
    vars: { comparisons, swaps },
  });
  return steps;
}

function buildLinear(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  let comparisons = 0;
  push({
    marker: 'start', items: cloneItems(a), sorted: [], comparisons, swaps: 0, writes: 0, activeLine: 1,
    lineReason: `Scan array sequentially for target=${target}.`,
    explanation: `Searching for ${target} using Linear Search.`,
    why: 'Linear Search works on unsorted arrays by inspecting elements one by one.',
    vars: { target, i: 0 },
  });
  for (let i = 0; i < a.length; i++) {
    comparisons++;
    const hit = a[i].value === target;
    push({
      marker: hit ? 'found' : 'compare', items: cloneItems(a), active: hit ? [] : [i], found: hit ? i : undefined,
      sorted: hit ? [i] : [], comparisons, swaps: 0, writes: 0, activeLine: 3,
      lineReason: hit ? `Match found at index ${i}!` : `arr[${i}] != ${target}, continue.`,
      explanation: hit ? `Found ${target} at index ${i}!` : `Checked index ${i} (${a[i].value}) ≠ ${target}.`,
      why: hit ? 'Target matches — return index immediately.' : 'Must keep scanning remaining elements.',
      vars: { target, i, 'arr[i]': a[i].value },
    });
    if (hit) return steps;
  }
  push({
    marker: 'done', items: cloneItems(a), sorted: [], comparisons, swaps: 0, writes: 0, activeLine: 5,
    lineReason: 'Loop ended — return -1.',
    explanation: `Target ${target} was not found after checking all ${a.length} element(s).`,
    why: 'Every element in the array was checked with no match.',
    vars: { target, result: -1 },
  });
  return steps;
}

function buildBinary(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const sortedNums = [...nums].sort((x, y) => x - y);
  const a = makeItems(sortedNums);
  let lo = 0, hi = a.length - 1, comparisons = 0;
  push({
    marker: 'start', items: cloneItems(a), range: [lo, hi], comparisons, swaps: 0, writes: 0, activeLine: 2,
    lineReason: 'Initialize lo and hi on sorted input.',
    explanation: `Binary Search for ${target} on sorted [${sortedNums.join(', ')}].`,
    why: 'Sorted order lets us discard half of the search space after every comparison.',
    vars: { lo, hi, target },
  });
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    comparisons++;
    const hit = a[mid].value === target;
    push({
      marker: hit ? 'found' : 'compare', items: cloneItems(a), range: [lo, hi], pivot: mid,
      found: hit ? mid : undefined, sorted: hit ? [mid] : [], comparisons, swaps: 0, writes: 0,
      activeLine: hit ? 5 : a[mid].value < target ? 6 : 7,
      lineReason: hit ? `arr[${mid}] == ${target}!` : a[mid].value < target ? `arr[mid] < ${target}: move lo right.` : `arr[mid] > ${target}: move hi left.`,
      explanation: hit ? `Found ${target} at index ${mid}!` : `Middle element arr[${mid}] = ${a[mid].value} vs target ${target}.`,
      why: hit ? 'Exact match located in O(log n) steps.' : a[mid].value < target ? 'Target cannot lie in [lo..mid]; discarding left half.' : 'Target cannot lie in [mid..hi]; discarding right half.',
      vars: { lo, hi, mid, 'arr[mid]': a[mid].value, target },
    });
    if (hit) return steps;
    if (a[mid].value < target) lo = mid + 1;
    else hi = mid - 1;
  }
  push({
    marker: 'done', items: cloneItems(a), comparisons, swaps: 0, writes: 0, activeLine: 9,
    lineReason: 'Search space empty — return -1.',
    explanation: `Target ${target} is not present in the array.`,
    why: 'lo exceeded hi, proving no remaining candidate can match.',
    vars: { lo, hi, result: -1 },
  });
  return steps;
}

function buildSliding(nums: number[], rawK: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  const k = Math.max(1, Math.min(a.length, rawK));
  let sum = 0, best = -Infinity, bestRange: [number, number] = [0, 0];
  push({
    marker: 'start', items: cloneItems(a), comparisons: 0, swaps: 0, writes: 0, activeLine: 2,
    lineReason: `Initialize window size k=${k}.`,
    explanation: `Finding maximum subarray sum of fixed size k=${k}.`,
    why: 'Sliding Window updates sum in O(1) per step instead of re-summing k elements.',
    vars: { k, sum: 0, best: '-∞' },
  });
  for (let r = 0; r < a.length; r++) {
    sum += a[r].value;
    if (r >= k) sum -= a[r - k].value;
    const winStart = Math.max(0, r - k + 1);
    if (r >= k - 1 && sum > best) { best = sum; bestRange = [winStart, r]; }
    push({
      marker: r >= k - 1 && sum === best ? 'found' : 'compare',
      items: cloneItems(a),
      range: [winStart, r],
      active: [r],
      sorted: r >= k - 1 ? Array.from({ length: bestRange[1] - bestRange[0] + 1 }, (_, i) => bestRange[0] + i) : [],
      comparisons: r + 1, swaps: 0, writes: 0, activeLine: r >= k ? 5 : 4,
      lineReason: `Slide window to [${winStart}..${r}].`,
      explanation: `Window [${winStart}..${r}] sum = ${sum} (best so far: ${best === -Infinity ? '—' : best}).`,
      why: r >= k ? `Added arr[${r}]=${a[r].value}, removed arr[${r - k}]=${a[r - k].value}.` : `Building initial window (${r + 1}/${k}).`,
      vars: { r, k, sum, best: best === -Infinity ? '-∞' : best },
    });
  }
  push({
    marker: 'done', items: cloneItems(a), range: bestRange,
    sorted: Array.from({ length: bestRange[1] - bestRange[0] + 1 }, (_, i) => bestRange[0] + i),
    comparisons: a.length, swaps: 0, writes: 0, activeLine: 8,
    lineReason: 'Return best window sum.',
    explanation: `Max window sum of size ${k} is ${best} at indices [${bestRange[0]}..${bestRange[1]}].`,
    why: 'Every contiguous window of size k was evaluated in O(n) total time.',
    vars: { best, window: `[${bestRange[0]}..${bestRange[1]}]` },
  });
  return steps;
}

function buildTwoPointer(nums: number[], target: number): VizStep[] {
  const { steps, push } = makeRecorder();
  const sortedNums = [...nums].sort((x, y) => x - y);
  const a = makeItems(sortedNums);
  let l = 0, r = a.length - 1, comparisons = 0;
  push({
    marker: 'start', items: cloneItems(a), range: [l, r], active: [l, r], comparisons, swaps: 0, writes: 0, activeLine: 2,
    lineReason: 'Place pointers at left=0 and right=n-1.',
    explanation: `Searching sorted [${sortedNums.join(', ')}] for two numbers summing to ${target}.`,
    why: 'Moving left right increases sum; moving right left decreases sum.',
    vars: { l, r, target },
  });
  while (l < r) {
    const sum = a[l].value + a[r].value;
    comparisons++;
    const hit = sum === target;
    push({
      marker: hit ? 'found' : 'compare', items: cloneItems(a), range: [l, r], active: [l, r],
      found: hit ? l : undefined, sorted: hit ? [l, r] : [], comparisons, swaps: 0, writes: 0,
      activeLine: hit ? 5 : sum < target ? 6 : 7,
      lineReason: hit ? `Pair sum == ${target}!` : sum < target ? 'Sum too small -> l++.' : 'Sum too large -> r--.',
      explanation: `arr[${l}] (${a[l].value}) + arr[${r}] (${a[r].value}) = ${sum} vs target ${target}.`,
      why: hit ? 'Found exact target pair!' : sum < target ? 'Need a larger value, advance left pointer.' : 'Need a smaller value, pull right pointer left.',
      vars: { l, r, sum, target },
    });
    if (hit) return steps;
    if (sum < target) l++; else r--;
  }
  push({
    marker: 'done', items: cloneItems(a), comparisons, swaps: 0, writes: 0, activeLine: 9,
    lineReason: 'Pointers crossed — no valid pair.',
    explanation: `No two elements sum to ${target}.`,
    why: 'All candidate sums were ruled out in O(n) steps.',
    vars: { l, r, result: '[-1, -1]' },
  });
  return steps;
}

function buildKadane(nums: number[]): VizStep[] {
  const { steps, push } = makeRecorder();
  const a = makeItems(nums);
  if (a.length === 0) return steps;
  let cur = a[0].value, best = a[0].value, curStart = 0, bestL = 0, bestR = 0;
  push({
    marker: 'start', items: cloneItems(a), active: [0], sorted: [0], comparisons: 0, swaps: 0, writes: 0, activeLine: 2,
    lineReason: 'Initialize cur and best to arr[0].',
    explanation: `Starting Kadane's algorithm with cur=${cur}, best=${best}.`,
    why: 'At every index we decide whether extending the previous subarray beats starting fresh.',
    vars: { i: 0, cur, best },
  });
  for (let i = 1; i < a.length; i++) {
    const restarted = a[i].value > cur + a[i].value;
    if (restarted) { cur = a[i].value; curStart = i; } else { cur += a[i].value; }
    if (cur > best) { best = cur; bestL = curStart; bestR = i; }
    push({
      marker: cur === best ? 'found' : 'compare', items: cloneItems(a),
      range: [curStart, i],
      sorted: Array.from({ length: bestR - bestL + 1 }, (_, k) => bestL + k),
      comparisons: i, swaps: 0, writes: 0, activeLine: 4,
      lineReason: restarted ? 'Restart subarray here.' : 'Extend current subarray.',
      explanation: `i=${i} (val=${a[i].value}): ${restarted ? 'started fresh' : 'extended'} -> cur=${cur}, best=${best}.`,
      why: restarted ? 'Previous running sum was negative and would lower our total.' : 'Previous running sum was positive and boosts our total.',
      vars: { i, 'arr[i]': a[i].value, cur, best, bestRange: `[${bestL}..${bestR}]` },
    });
  }
  push({
    marker: 'done', items: cloneItems(a), range: [bestL, bestR],
    sorted: Array.from({ length: bestR - bestL + 1 }, (_, k) => bestL + k),
    comparisons: Math.max(0, a.length - 1), swaps: 0, writes: 0, activeLine: 7,
    lineReason: 'Return best contiguous sum.',
    explanation: `Maximum subarray sum is ${best} over indices [${bestL}..${bestR}].`,
    why: 'Kadane finds the optimal subarray in a single O(n) pass with O(1) space.',
    vars: { best, bestRange: `[${bestL}..${bestR}]` },
  });
  return steps;
}

function buildAdj(preset: GraphPreset): Record<string, string[]> {
  const adj: Record<string, string[]> = {};
  for (const n of preset.nodes) adj[n.id] = [];
  for (const [u, v] of preset.edges) {
    adj[u].push(v);
    if (!preset.directed) adj[v].push(u);
  }
  return adj;
}

function buildBfs(preset: GraphPreset, startNode: string): VizStep[] {
  const { steps, push } = makeRecorder();
  const adj = buildAdj(preset);
  const start = adj[startNode] ? startNode : preset.nodes[0].id;
  const q: string[] = [start];
  const visited = new Set<string>([start]);
  const completed: string[] = [];
  const order: string[] = [];
  let visits = 0;

  push({
    marker: 'start', currentNode: null, visitedNodes: [...visited], frontierNodes: [...q], completedNodes: [],
    activeEdge: null, comparisons: 0, swaps: 0, writes: 0, activeLine: 2,
    lineReason: `Enqueue start node ${start}.`,
    explanation: `Initialized BFS Queue with [${start}].`,
    why: 'BFS uses a FIFO Queue so every node at distance d is visited before distance d+1.',
    vars: { queue: `[${q.join(', ')}]`, visited: order.join(', ') || '—' },
  });

  while (q.length > 0) {
    const u = q.shift()!;
    order.push(u); visits++;
    push({
      marker: 'visit', currentNode: u, visitedNodes: [...visited], frontierNodes: [...q], completedNodes: [...completed],
      activeEdge: null, comparisons: visits, swaps: 0, writes: 0, activeLine: 6,
      lineReason: `Dequeue ${u} and inspect neighbors.`,
      explanation: `Visiting ${u}. Visit order: ${order.join(' → ')}.`,
      why: 'Oldest discovered node leaves the front of the queue first.',
      vars: { current: u, queue: `[${q.join(', ')}]`, order: order.join('→') },
    });
    for (const v of adj[u] ?? []) {
      if (!visited.has(v)) {
        visited.add(v); q.push(v);
        push({
          marker: 'partition', currentNode: u, visitedNodes: [...visited], frontierNodes: [...q], completedNodes: [...completed],
          activeEdge: [u, v], comparisons: visits, swaps: 0, writes: 1, activeLine: 10,
          lineReason: `Discover unvisited neighbor ${v}.`,
          explanation: `Discovered ${v} via ${u} → ${v}; enqueued ${v}.`,
          why: 'Marking visited on enqueue prevents duplicate processing in cycles.',
          vars: { current: u, discovered: v, queue: `[${q.join(', ')}]`, order: order.join('→') },
        });
      }
    }
    completed.push(u);
  }
  push({
    marker: 'done', currentNode: null, visitedNodes: [...visited], frontierNodes: [], completedNodes: [...completed],
    activeEdge: null, comparisons: visits, swaps: 0, writes: 0, activeLine: 14,
    lineReason: 'Queue empty — BFS complete.',
    explanation: `BFS complete! Order: ${order.join(' → ')}.`,
    why: visited.size < preset.nodes.length ? `Note: ${preset.nodes.length - visited.size} node(s) unreachable from ${start}.` : 'All nodes in the graph were visited level-by-level.',
    vars: { order: order.join('→'), reachable: `${visited.size}/${preset.nodes.length}` },
  });
  return steps;
}

function buildDfs(preset: GraphPreset, startNode: string): VizStep[] {
  const { steps, push } = makeRecorder();
  const adj = buildAdj(preset);
  const start = adj[startNode] ? startNode : preset.nodes[0].id;
  const st: string[] = [start];
  const visited = new Set<string>();
  const completed: string[] = [];
  const order: string[] = [];
  let visits = 0;

  push({
    marker: 'start', currentNode: null, visitedNodes: [], frontierNodes: [...st], completedNodes: [],
    activeEdge: null, comparisons: 0, swaps: 0, writes: 0, activeLine: 2,
    lineReason: `Push start node ${start} onto Stack.`,
    explanation: `Initialized DFS Stack with [${start}].`,
    why: 'DFS uses a LIFO Stack to dive deeply down one branch before backtracking.',
    vars: { stack: `[${st.join(', ')}]`, order: '—' },
  });

  while (st.length > 0) {
    const u = st.pop()!;
    if (visited.has(u)) continue;
    visited.add(u); order.push(u); visits++;
    const nbrs = adj[u] ?? [];
    for (let i = nbrs.length - 1; i >= 0; i--) {
      if (!visited.has(nbrs[i])) st.push(nbrs[i]);
    }
    push({
      marker: 'visit', currentNode: u, visitedNodes: [...visited], frontierNodes: [...st], completedNodes: [...completed],
      activeEdge: null, comparisons: visits, swaps: 0, writes: 1, activeLine: 8,
      lineReason: `Pop ${u}, mark visited & push neighbors.`,
      explanation: `Visited ${u}. Pushed unvisited neighbors onto stack top.`,
      why: 'Pushing neighbors in reverse order visits the leftmost neighbor first.',
      vars: { current: u, stack: `[${st.join(', ')}]`, order: order.join('→') },
    });
    completed.push(u);
  }
  push({
    marker: 'done', currentNode: null, visitedNodes: [...visited], frontierNodes: [], completedNodes: [...completed],
    activeEdge: null, comparisons: visits, swaps: 0, writes: 0, activeLine: 15,
    lineReason: 'Stack empty — DFS complete.',
    explanation: `DFS complete! Order: ${order.join(' → ')}.`,
    why: visited.size < preset.nodes.length ? `Note: ${preset.nodes.length - visited.size} node(s) unreachable from ${start}.` : 'All reachable vertices explored depth-first.',
    vars: { order: order.join('→'), reachable: `${visited.size}/${preset.nodes.length}` },
  });
  return steps;
}

export function buildTrace(
  algo: AlgoKey,
  nums: number[],
  options: { target?: number; windowK?: number; graphPreset?: GraphPreset; startNode?: string }
): VizStep[] {
  const safeNums = nums.length > 0 ? nums : [38, 27, 43, 3, 9, 82, 10];
  if (algo === 'bubble') return buildBubble(safeNums);
  if (algo === 'cocktail') return buildCocktail(safeNums);
  if (algo === 'selection') return buildSelection(safeNums);
  if (algo === 'insertion') return buildInsertion(safeNums);
  if (algo === 'merge') return buildMerge(safeNums);
  if (algo === 'quick') return buildQuick(safeNums);
  if (algo === 'heap') return buildHeap(safeNums);
  if (algo === 'counting') return buildCounting(safeNums);
  if (algo === 'radix') return buildRadix(safeNums);
  if (algo === 'bucket') return buildBucket(safeNums);
  if (algo === 'shell') return buildShell(safeNums);
  if (algo === 'comb') return buildComb(safeNums);
  if (algo === 'gnome') return buildGnome(safeNums);
  if (algo === 'cycle') return buildCycle(safeNums);
  if (algo === 'timsort') return buildTimSort(safeNums);
  if (algo === 'linear') return buildLinear(safeNums, options.target ?? safeNums[0]);
  if (algo === 'binary') return buildBinary(safeNums, options.target ?? safeNums[0]);
  if (algo === 'jump') return buildJumpSearch(safeNums, options.target ?? safeNums[0]);
  if (algo === 'interpolation') return buildInterpolationSearch(safeNums, options.target ?? safeNums[0]);
  if (algo === 'exponential') return buildExponentialSearch(safeNums, options.target ?? safeNums[0]);
  if (algo === 'ternary') return buildTernarySearch(safeNums, options.target ?? safeNums[0]);
  if (algo === 'fibonacci') return buildFibonacciSearch(safeNums, options.target ?? safeNums[0]);
  if (algo === 'rotated') return buildRotatedSearch(safeNums, options.target ?? safeNums[0]);
  if (algo === 'firstlast') return buildFirstLastOccurrence(safeNums, options.target ?? safeNums[0]);
  if (algo === 'bounds') return buildLowerUpperBound(safeNums, options.target ?? safeNums[0]);
  if (algo === 'kadane') return buildKadane(safeNums);
  if (algo === 'sliding') return buildSliding(safeNums, options.windowK ?? 3);
  if (algo === 'twopointer') return buildTwoPointer(safeNums, options.target ?? 0);
  const preset = options.graphPreset!;
  return algo === 'bfs'
    ? buildBfs(preset, options.startNode ?? 'A')
    : buildDfs(preset, options.startNode ?? 'A');
}

export const MARKER_META: Record<MarkerKind, { label: string; color: string }> = {
  start: { label: 'Start', color: '#6366f1' },
  compare: { label: 'Compare', color: '#f59e0b' },
  swap: { label: 'Swap/Shift', color: '#f97316' },
  pivot: { label: 'Pivot/Key', color: '#a855f7' },
  partition: { label: 'Partition/Discover', color: '#06b6d4' },
  merge: { label: 'Merge/Insert', color: '#38bdf8' },
  visit: { label: 'Visit', color: '#06b6d4' },
  found: { label: 'Match/Best', color: '#22c55e' },
  done: { label: 'Complete', color: '#22c55e' },
};
