/**
 * Phase 2 Core Algorithm Metadata & 6-Language Code Definitions:
 * - 8 Sorting Algorithms (Counting, Radix, Bucket, Shell, Comb, Gnome, Cycle, TimSort)
 * - 8 Searching Algorithms (Jump, Interpolation, Exponential, Ternary, Fibonacci,
 *   Rotated Sorted Array, First & Last Occurrence, Lower & Upper Bound)
 */

import type { AlgoMeta } from './types';

export type Phase2AlgoKey =
  | 'counting'
  | 'radix'
  | 'bucket'
  | 'shell'
  | 'comb'
  | 'gnome'
  | 'cycle'
  | 'timsort'
  | 'jump'
  | 'interpolation'
  | 'exponential'
  | 'ternary'
  | 'fibonacci'
  | 'rotated'
  | 'firstlast'
  | 'bounds';

export const PHASE2_CATALOG: Record<Phase2AlgoKey, AlgoMeta> = {
  counting: {
    key: 'counting',
    name: 'Counting Sort',
    shortName: 'Counting',
    category: 'Sorting',
    difficulty: 'Intermediate',
    aliases: ['frequency sort', 'non-comparison'],
    timeBest: 'O(n + k)',
    timeAvg: 'O(n + k)',
    timeWorst: 'O(n + k)',
    space: 'O(k)',
    stable: 'Yes',
    desc: 'Tallies the frequency of each integer value (shifted by min) and writes them out in sorted order without comparing elements.',
    analogy: 'Sorting numbered ballots into labeled boxes, then reading the boxes from lowest label to highest.',
    useCases: ['Compact integer ranges', 'Subroutine inside LSD Radix Sort'],
    relatedProblemIds: [{ id: 'top-k-frequent', note: 'Frequency counting pattern' }],
    code: {
      javascript: `function countingSort(arr) {
  const min = Math.min(...arr), max = Math.max(...arr);
  const count = new Array(max - min + 1).fill(0);
  for (const x of arr) count[x - min]++;
  let idx = 0;
  for (let i = 0; i < count.length; i++)
    while (count[i]-- > 0) arr[idx++] = i + min;
  return arr;
}`,
      python: `def counting_sort(arr):
    lo, hi = min(arr), max(arr)
    count = [0] * (hi - lo + 1)
    for x in arr:
        count[x - lo] += 1
    out = []
    for i, c in enumerate(count):
        out.extend([i + lo] * c)
    return out`,
      java: `int[] countingSort(int[] arr) {
    int min = Arrays.stream(arr).min().getAsInt();
    int max = Arrays.stream(arr).max().getAsInt();
    int[] count = new int[max - min + 1];
    for (int x : arr) count[x - min]++;
    int idx = 0;
    for (int i = 0; i < count.length; i++)
        while (count[i]-- > 0) arr[idx++] = i + min;
    return arr;
}`,
      cpp: `vector<int> countingSort(vector<int> a) {
    int lo = *min_element(a.begin(), a.end());
    int hi = *max_element(a.begin(), a.end());
    vector<int> cnt(hi - lo + 1, 0);
    for (int x : a) cnt[x - lo]++;
    int idx = 0;
    for (int i = 0; i < cnt.size(); i++)
        while (cnt[i]--) a[idx++] = i + lo;
    return a;
}`,
      c: `void countingSort(int a[], int n, int lo, int hi) {
    int range = hi - lo + 1;
    int cnt[range];
    for (int i = 0; i < range; i++) cnt[i] = 0;
    for (int i = 0; i < n; i++) cnt[a[i] - lo]++;
    int idx = 0;
    for (int i = 0; i < range; i++)
        while (cnt[i]-- > 0) a[idx++] = i + lo;
}`,
      pseudocode: `procedure CountingSort(arr)
  lo = min(arr), hi = max(arr)
  count = array of (hi - lo + 1) zeros
  for x in arr: count[x - lo] += 1
  write i + lo back count[i] times`,
    },
  },
  radix: {
    key: 'radix',
    name: 'Radix Sort',
    shortName: 'Radix',
    category: 'Sorting',
    difficulty: 'Intermediate',
    aliases: ['LSD', 'digit sort'],
    timeBest: 'O(d·(n+b))',
    timeAvg: 'O(d·(n+b))',
    timeWorst: 'O(d·(n+b))',
    space: 'O(n + b)',
    stable: 'Yes',
    desc: 'Stably groups integers digit by digit from units place up to the most significant digit.',
    analogy: 'Sorting mail first by street number, then city, then ZIP code without scrambling earlier ties.',
    useCases: ['Large arrays of fixed-width integers', 'Linear-time string/ID sorting'],
    relatedProblemIds: [{ id: 'top-k-frequent', note: 'Linear bucketing strategy' }],
    code: {
      javascript: `function radixSort(arr) {
  const offset = Math.min(0, ...arr);
  const maxVal = Math.max(...arr.map(x => x - offset));
  for (let exp = 1; Math.floor(maxVal / exp) > 0; exp *= 10) {
    const buckets = Array.from({ length: 10 }, () => []);
    for (const x of arr)
      buckets[Math.floor((x - offset) / exp) % 10].push(x);
    arr = buckets.flat();
  }
  return arr;
}`,
      python: `def radix_sort(arr):
    offset = min(0, min(arr))
    max_val = max(x - offset for x in arr)
    exp = 1
    while max_val // exp > 0:
        buckets = [[] for _ in range(10)]
        for x in arr:
            buckets[((x - offset) // exp) % 10].append(x)
        arr = [x for b in buckets for x in b]
        exp *= 10
    return arr`,
      java: `void radixSort(int[] arr) {
    int max = Arrays.stream(arr).max().getAsInt();
    for (int exp = 1; max / exp > 0; exp *= 10) {
        int[] out = new int[arr.length], cnt = new int[10];
        for (int x : arr) cnt[(x / exp) % 10]++;
        for (int i = 1; i < 10; i++) cnt[i] += cnt[i - 1];
        for (int i = arr.length - 1; i >= 0; i--)
            out[--cnt[(arr[i] / exp) % 10]] = arr[i];
        System.arraycopy(out, 0, arr, 0, arr.length);
    }
}`,
      cpp: `void radixSort(vector<int>& a) {
    int mx = *max_element(a.begin(), a.end());
    for (int exp = 1; mx / exp > 0; exp *= 10) {
        vector<int> out(a.size()), cnt(10, 0);
        for (int x : a) cnt[(x / exp) % 10]++;
        for (int i = 1; i < 10; i++) cnt[i] += cnt[i - 1];
        for (int i = (int)a.size() - 1; i >= 0; i--)
            out[--cnt[(a[i] / exp) % 10]] = a[i];
        a = out;
    }
}`,
      c: `// Repeat stable counting sort for exp = 1, 10, 100, ...
void radixSort(int a[], int n) {
    int mx = a[0];
    for (int i = 1; i < n; i++) if (a[i] > mx) mx = a[i];
    for (int exp = 1; mx / exp > 0; exp *= 10)
        countingPassByDigit(a, n, exp);
}`,
      pseudocode: `procedure RadixSort(arr)
  for exp = 1, 10, 100 while max / exp > 0
    buckets = 10 empty lists
    for x in arr: buckets[(x / exp) % 10].append(x)
    arr = concatenate(buckets[0..9])`,
    },
  },
  bucket: {
    key: 'bucket',
    name: 'Bucket Sort',
    shortName: 'Bucket',
    category: 'Sorting',
    difficulty: 'Intermediate',
    aliases: ['bin sort'],
    timeBest: 'O(n + k)',
    timeAvg: 'O(n + k)',
    timeWorst: 'O(n²)',
    space: 'O(n + k)',
    stable: 'Yes',
    desc: 'Scatters values into equal-width range buckets, sorts each bucket locally, and concatenates the buckets in order.',
    analogy: 'Dividing exam papers into score bands (0–20, 21–40, ...) before sorting each small stack.',
    useCases: ['Uniformly distributed floats or decimals', 'Parallelizable external sorting'],
    relatedProblemIds: [{ id: 'top-k-frequent', note: 'Bucket-by-frequency pattern' }],
    code: {
      javascript: `function bucketSort(arr, k = 5) {
  const min = Math.min(...arr), max = Math.max(...arr);
  const span = max - min || 1;
  const buckets = Array.from({ length: k }, () => []);
  for (const x of arr) {
    const idx = Math.min(k - 1, Math.floor(((x - min) / span) * k));
    buckets[idx].push(x);
  }
  return buckets.flatMap(b => b.sort((a, b) => a - b));
}`,
      python: `def bucket_sort(arr, k=5):
    lo, hi = min(arr), max(arr)
    span = (hi - lo) or 1
    buckets = [[] for _ in range(k)]
    for x in arr:
        idx = min(k - 1, int(((x - lo) / span) * k))
        buckets[idx].append(x)
    out = []
    for b in buckets:
        out.extend(sorted(b))
    return out`,
      java: `List<Double> bucketSort(double[] arr, int k) {
    double lo = Arrays.stream(arr).min().getAsDouble();
    double hi = Arrays.stream(arr).max().getAsDouble();
    double span = (hi - lo) == 0 ? 1 : (hi - lo);
    List<List<Double>> buckets = new ArrayList<>();
    for (int i = 0; i < k; i++) buckets.add(new ArrayList<>());
    for (double x : arr)
        buckets.get(Math.min(k - 1, (int)(((x - lo) / span) * k))).add(x);
    List<Double> out = new ArrayList<>();
    for (List<Double> b : buckets) { Collections.sort(b); out.addAll(b); }
    return out;
}`,
      cpp: `vector<double> bucketSort(vector<double> a, int k = 5) {
    auto [mn, mx] = minmax_element(a.begin(), a.end());
    double span = (*mx - *mn) ? (*mx - *mn) : 1.0;
    vector<vector<double>> B(k);
    for (double x : a) B[min(k - 1, (int)(((x - *mn) / span) * k))].push_back(x);
    vector<double> out;
    for (auto& b : B) { sort(b.begin(), b.end()); out.insert(out.end(), b.begin(), b.end()); }
    return out;
}`,
      c: `// Distribute values into k range buckets, insertion-sort each, concatenate
void bucketSort(double a[], int n, int k) {
    distributeIntoBuckets(a, n, k);
    for (int b = 0; b < k; b++) sortBucket(b);
    concatenateBuckets(a);
}`,
      pseudocode: `procedure BucketSort(arr, k)
  create k empty buckets
  for x in arr: put x in bucket floor((x-min)/span * k)
  sort each bucket locally
  return concatenation of all buckets`,
    },
  },
  shell: {
    key: 'shell',
    name: 'Shell Sort',
    shortName: 'Shell',
    category: 'Sorting',
    difficulty: 'Intermediate',
    aliases: ['diminishing increment'],
    timeBest: 'O(n log n)',
    timeAvg: 'O(n^1.3)',
    timeWorst: 'O(n²)',
    space: 'O(1)',
    stable: 'No',
    desc: 'Improves Insertion Sort by first sorting elements far apart using a shrinking gap sequence down to gap = 1.',
    analogy: 'Roughly organizing books across shelves first, then doing a quick neighbor tidy-up.',
    useCases: ['Embedded C libraries with O(1) memory', 'Medium-sized arrays needing simple fast sorting'],
    relatedProblemIds: [{ id: 'move-zeroes', note: 'In-place gap/shift placement' }],
    code: {
      javascript: `function shellSort(arr) {
  const n = arr.length;
  for (let gap = Math.floor(n / 2); gap > 0; gap = Math.floor(gap / 2)) {
    for (let i = gap; i < n; i++) {
      const temp = arr[i];
      let j = i;
      while (j >= gap && arr[j - gap] > temp) {
        arr[j] = arr[j - gap];
        j -= gap;
      }
      arr[j] = temp;
    }
  }
  return arr;
}`,
      python: `def shell_sort(arr):
    n = len(arr)
    gap = n // 2
    while gap > 0:
        for i in range(gap, n):
            temp, j = arr[i], i
            while j >= gap and arr[j - gap] > temp:
                arr[j] = arr[j - gap]
                j -= gap
            arr[j] = temp
        gap //= 2
    return arr`,
      java: `void shellSort(int[] a) {
    for (int gap = a.length / 2; gap > 0; gap /= 2)
        for (int i = gap; i < a.length; i++) {
            int temp = a[i], j = i;
            while (j >= gap && a[j - gap] > temp) {
                a[j] = a[j - gap];
                j -= gap;
            }
            a[j] = temp;
        }
}`,
      cpp: `void shellSort(vector<int>& a) {
    int n = a.size();
    for (int gap = n / 2; gap > 0; gap /= 2)
        for (int i = gap; i < n; i++) {
            int temp = a[i], j = i;
            while (j >= gap && a[j - gap] > temp) {
                a[j] = a[j - gap];
                j -= gap;
            }
            a[j] = temp;
        }
}`,
      c: `void shellSort(int a[], int n) {
    for (int gap = n / 2; gap > 0; gap /= 2)
        for (int i = gap; i < n; i++) {
            int temp = a[i], j = i;
            while (j >= gap && a[j - gap] > temp) {
                a[j] = a[j - gap];
                j -= gap;
            }
            a[j] = temp;
        }
}`,
      pseudocode: `procedure ShellSort(arr)
  gap = n / 2
  while gap > 0
    gapped insertion sort with step gap
    gap = floor(gap / 2)`,
    },
  },
  comb: {
    key: 'comb',
    name: 'Comb Sort',
    shortName: 'Comb',
    category: 'Sorting',
    difficulty: 'Intermediate',
    aliases: ['gap bubble sort'],
    timeBest: 'O(n log n)',
    timeAvg: 'O(n²/2^p)',
    timeWorst: 'O(n²)',
    space: 'O(1)',
    stable: 'No',
    desc: 'Upgrades Bubble Sort by comparing elements separated by a gap that shrinks by 1.3 each pass until gap = 1.',
    analogy: 'Combing tangled hair first with wide teeth before finishing with fine teeth.',
    useCases: ['Teaching why "turtles" slow down Bubble Sort', 'Low-code-size in-place sorting'],
    relatedProblemIds: [{ id: 'move-zeroes', note: 'In-place swapping' }],
    code: {
      javascript: `function combSort(arr) {
  let gap = arr.length, sorted = false;
  while (!sorted) {
    gap = Math.max(1, Math.floor(gap / 1.3));
    sorted = gap === 1;
    for (let i = 0; i + gap < arr.length; i++) {
      if (arr[i] > arr[i + gap]) {
        [arr[i], arr[i + gap]] = [arr[i + gap], arr[i]];
        sorted = false;
      }
    }
  }
  return arr;
}`,
      python: `def comb_sort(arr):
    gap, sorted_ = len(arr), False
    while not sorted_:
        gap = max(1, int(gap / 1.3))
        sorted_ = (gap == 1)
        for i in range(len(arr) - gap):
            if arr[i] > arr[i + gap]:
                arr[i], arr[i + gap] = arr[i + gap], arr[i]
                sorted_ = False
    return arr`,
      java: `void combSort(int[] a) {
    int gap = a.length; boolean sorted = false;
    while (!sorted) {
        gap = Math.max(1, (int)(gap / 1.3));
        sorted = (gap == 1);
        for (int i = 0; i + gap < a.length; i++)
            if (a[i] > a[i + gap]) {
                int t = a[i]; a[i] = a[i + gap]; a[i + gap] = t;
                sorted = false;
            }
    }
}`,
      cpp: `void combSort(vector<int>& a) {
    int gap = a.size(); bool sorted = false;
    while (!sorted) {
        gap = max(1, int(gap / 1.3));
        sorted = (gap == 1);
        for (int i = 0; i + gap < (int)a.size(); i++)
            if (a[i] > a[i + gap]) { swap(a[i], a[i + gap]); sorted = false; }
    }
}`,
      c: `void combSort(int a[], int n) {
    int gap = n, sorted = 0;
    while (!sorted) {
        gap = (int)(gap / 1.3); if (gap < 1) gap = 1;
        sorted = (gap == 1);
        for (int i = 0; i + gap < n; i++)
            if (a[i] > a[i + gap]) { int t = a[i]; a[i] = a[i+gap]; a[i+gap] = t; sorted = 0; }
    }
}`,
      pseudocode: `procedure CombSort(arr)
  gap = n, sorted = false
  while not sorted
    gap = max(1, floor(gap / 1.3))
    sorted = (gap == 1)
    swap any arr[i] > arr[i + gap]`,
    },
  },
  gnome: {
    key: 'gnome',
    name: 'Gnome Sort',
    shortName: 'Gnome',
    category: 'Sorting',
    difficulty: 'Beginner',
    aliases: ['stupid sort', 'single loop'],
    timeBest: 'O(n)',
    timeAvg: 'O(n²)',
    timeWorst: 'O(n²)',
    space: 'O(1)',
    stable: 'Yes',
    desc: 'Moves forward when neighboring elements are ordered; otherwise swaps them and steps backward.',
    analogy: 'A garden gnome sorting flower pots one step at a time, stepping back whenever a pot is out of place.',
    useCases: ['Teaching loop invariants in one while loop', 'Nearly sorted tiny arrays'],
    relatedProblemIds: [{ id: 'move-zeroes', note: 'Simple neighbor swap invariant' }],
    code: {
      javascript: `function gnomeSort(arr) {
  let pos = 0;
  while (pos < arr.length) {
    if (pos === 0 || arr[pos] >= arr[pos - 1]) pos++;
    else {
      [arr[pos], arr[pos - 1]] = [arr[pos - 1], arr[pos]];
      pos--;
    }
  }
  return arr;
}`,
      python: `def gnome_sort(arr):
    pos = 0
    while pos < len(arr):
        if pos == 0 or arr[pos] >= arr[pos - 1]:
            pos += 1
        else:
            arr[pos], arr[pos - 1] = arr[pos - 1], arr[pos]
            pos -= 1
    return arr`,
      java: `void gnomeSort(int[] a) {
    int pos = 0;
    while (pos < a.length) {
        if (pos == 0 || a[pos] >= a[pos - 1]) pos++;
        else { int t = a[pos]; a[pos] = a[pos - 1]; a[pos - 1] = t; pos--; }
    }
}`,
      cpp: `void gnomeSort(vector<int>& a) {
    int pos = 0;
    while (pos < (int)a.size()) {
        if (pos == 0 || a[pos] >= a[pos - 1]) pos++;
        else { swap(a[pos], a[pos - 1]); pos--; }
    }
}`,
      c: `void gnomeSort(int a[], int n) {
    int pos = 0;
    while (pos < n) {
        if (pos == 0 || a[pos] >= a[pos - 1]) pos++;
        else { int t = a[pos]; a[pos] = a[pos - 1]; a[pos - 1] = t; pos--; }
    }
}`,
      pseudocode: `procedure GnomeSort(arr)
  pos = 0
  while pos < n
    if pos == 0 or arr[pos] >= arr[pos-1]: pos += 1
    else: swap(arr[pos], arr[pos-1]); pos -= 1`,
    },
  },
  cycle: {
    key: 'cycle',
    name: 'Cycle Sort',
    shortName: 'Cycle',
    category: 'Sorting',
    difficulty: 'Advanced',
    aliases: ['minimum writes', 'permutation cycle'],
    timeBest: 'O(n²)',
    timeAvg: 'O(n²)',
    timeWorst: 'O(n²)',
    space: 'O(1)',
    stable: 'No',
    desc: 'Decomposes the array into permutation cycles so every element is written directly to its final index with minimum memory writes.',
    analogy: 'Musical chairs where each person walks straight to their assigned final seat and hands off whoever sat there.',
    useCases: ['Minimizing Flash/EEPROM wear', 'Interview questions about minimum swaps/writes'],
    relatedProblemIds: [{ id: 'kth-largest-element', note: 'Rank-counting mindset' }],
    code: {
      javascript: `function cycleSort(arr) {
  for (let start = 0; start < arr.length - 1; start++) {
    let item = arr[start], pos = start;
    for (let i = start + 1; i < arr.length; i++)
      if (arr[i] < item) pos++;
    if (pos === start) continue;
    while (item === arr[pos]) pos++;
    [item, arr[pos]] = [arr[pos], item];
    while (pos !== start) {
      pos = start;
      for (let i = start + 1; i < arr.length; i++)
        if (arr[i] < item) pos++;
      while (item === arr[pos]) pos++;
      [item, arr[pos]] = [arr[pos], item];
    }
  }
  return arr;
}`,
      python: `def cycle_sort(arr):
    n = len(arr)
    for start in range(n - 1):
        item, pos = arr[start], start
        for i in range(start + 1, n):
            if arr[i] < item: pos += 1
        if pos == start: continue
        while item == arr[pos]: pos += 1
        arr[pos], item = item, arr[pos]
        while pos != start:
            pos = start
            for i in range(start + 1, n):
                if arr[i] < item: pos += 1
            while item == arr[pos]: pos += 1
            arr[pos], item = item, arr[pos]
    return arr`,
      java: `void cycleSort(int[] a) {
    int n = a.length;
    for (int start = 0; start < n - 1; start++) {
        int item = a[start], pos = start;
        for (int i = start + 1; i < n; i++) if (a[i] < item) pos++;
        if (pos == start) continue;
        while (item == a[pos]) pos++;
        int t = item; item = a[pos]; a[pos] = t;
        while (pos != start) {
            pos = start;
            for (int i = start + 1; i < n; i++) if (a[i] < item) pos++;
            while (item == a[pos]) pos++;
            t = item; item = a[pos]; a[pos] = t;
        }
    }
}`,
      cpp: `void cycleSort(vector<int>& a) {
    int n = a.size();
    for (int start = 0; start < n - 1; start++) {
        int item = a[start], pos = start;
        for (int i = start + 1; i < n; i++) if (a[i] < item) pos++;
        if (pos == start) continue;
        while (item == a[pos]) pos++;
        swap(item, a[pos]);
        while (pos != start) {
            pos = start;
            for (int i = start + 1; i < n; i++) if (a[i] < item) pos++;
            while (item == a[pos]) pos++;
            swap(item, a[pos]);
        }
    }
}`,
      c: `void cycleSort(int a[], int n) {
    for (int start = 0; start < n - 1; start++) {
        int item = a[start], pos = start;
        for (int i = start + 1; i < n; i++) if (a[i] < item) pos++;
        if (pos == start) continue;
        while (item == a[pos]) pos++;
        int t = item; item = a[pos]; a[pos] = t;
        while (pos != start) {
            pos = start;
            for (int i = start + 1; i < n; i++) if (a[i] < item) pos++;
            while (item == a[pos]) pos++;
            t = item; item = a[pos]; a[pos] = t;
        }
    }
}`,
      pseudocode: `procedure CycleSort(arr)
  for start = 0 .. n-2
    count smaller elements to find final pos
    rotate cycle until item returns to start`,
    },
  },
  timsort: {
    key: 'timsort',
    name: 'TimSort',
    shortName: 'TimSort',
    category: 'Sorting',
    difficulty: 'Advanced',
    aliases: ['hybrid', 'python sort', 'java sort'],
    timeBest: 'O(n)',
    timeAvg: 'O(n log n)',
    timeWorst: 'O(n log n)',
    space: 'O(n)',
    stable: 'Yes',
    desc: 'Hybrid stable sort combining Insertion Sort for small runs with bottom-up Merge Sort — used by Python and Java.',
    analogy: 'Quickly hand-sorting small stacks of cards, then zipping sorted stacks together cleanly.',
    useCases: ['Real-world production sorting (Python, Java, Android)', 'Exploiting partially ordered data'],
    relatedProblemIds: [
      { id: 'merge-two-sorted-lists', note: 'Core run-merging step' },
      { id: 'merge-k-sorted', note: 'Multi-run merging' },
    ],
    code: {
      javascript: `function timSort(arr, RUN = 4) {
  const n = arr.length;
  for (let s = 0; s < n; s += RUN)
    insertionSortRange(arr, s, Math.min(s + RUN - 1, n - 1));
  for (let size = RUN; size < n; size *= 2)
    for (let left = 0; left < n; left += 2 * size) {
      const mid = Math.min(n - 1, left + size - 1);
      const right = Math.min(n - 1, left + 2 * size - 1);
      if (mid < right) merge(arr, left, mid, right);
    }
  return arr;
}`,
      python: `def tim_sort(arr, RUN=4):
    n = len(arr)
    for s in range(0, n, RUN):
        insertion_sort_range(arr, s, min(s + RUN - 1, n - 1))
    size = RUN
    while size < n:
        for left in range(0, n, 2 * size):
            mid = min(n - 1, left + size - 1)
            right = min(n - 1, left + 2 * size - 1)
            if mid < right:
                merge(arr, left, mid, right)
        size *= 2
    return arr`,
      java: `void timSort(int[] a, int RUN) {
    int n = a.length;
    for (int s = 0; s < n; s += RUN)
        insertionSort(a, s, Math.min(s + RUN - 1, n - 1));
    for (int size = RUN; size < n; size *= 2)
        for (int left = 0; left < n; left += 2 * size) {
            int mid = Math.min(n - 1, left + size - 1);
            int right = Math.min(n - 1, left + 2 * size - 1);
            if (mid < right) merge(a, left, mid, right);
        }
}`,
      cpp: `void timSort(vector<int>& a, int RUN = 4) {
    int n = a.size();
    for (int s = 0; s < n; s += RUN)
        insertionSort(a, s, min(s + RUN - 1, n - 1));
    for (int size = RUN; size < n; size *= 2)
        for (int l = 0; l < n; l += 2 * size) {
            int m = min(n - 1, l + size - 1), r = min(n - 1, l + 2 * size - 1);
            if (m < r) inplace_merge(a.begin() + l, a.begin() + m + 1, a.begin() + r + 1);
        }
}`,
      c: `void timSort(int a[], int n, int RUN) {
    for (int s = 0; s < n; s += RUN)
        insertionSort(a, s, s + RUN - 1 < n - 1 ? s + RUN - 1 : n - 1);
    for (int size = RUN; size < n; size *= 2)
        for (int l = 0; l < n; l += 2 * size) mergeRuns(a, l, size, n);
}`,
      pseudocode: `procedure TimSort(arr, RUN)
  for each chunk of size RUN: InsertionSort(chunk)
  for size = RUN, 2*RUN, ... < n
    merge adjacent sorted runs`,
    },
  },

  // ============================================================
  // CATEGORY B — 8 NEW SEARCHING ALGORITHMS
  // ============================================================
  jump: {
    key: 'jump',
    name: 'Jump Search',
    shortName: 'Jump',
    category: 'Searching',
    difficulty: 'Beginner',
    aliases: ['block search', 'sqrt search'],
    timeBest: 'O(1)',
    timeAvg: 'O(√n)',
    timeWorst: 'O(√n)',
    space: 'O(1)',
    stable: 'N/A',
    needsTarget: true,
    needsSortedNote: true,
    desc: 'Jumps forward in √n blocks on a sorted array, then scans linearly inside the single block that can hold the target.',
    analogy: 'Flipping ahead 10 pages at a time in a book until you pass the chapter, then flipping back page by page.',
    useCases: ['Systems where jumping backward is costly', 'Middle ground between Linear and Binary Search'],
    relatedProblemIds: [{ id: 'binary-search', note: 'Sorted search family' }],
    code: {
      javascript: `function jumpSearch(arr, target) {
  const n = arr.length, step = Math.floor(Math.sqrt(n));
  let prev = 0, curr = step;
  while (prev < n && arr[Math.min(curr, n) - 1] < target) {
    prev = curr; curr += step;
  }
  for (let i = prev; i < Math.min(curr, n); i++)
    if (arr[i] === target) return i;
  return -1;
}`,
      python: `import math
def jump_search(arr, target):
    n = len(arr)
    step = max(1, int(math.sqrt(n)))
    prev, curr = 0, step
    while prev < n and arr[min(curr, n) - 1] < target:
        prev, curr = curr, curr + step
    for i in range(prev, min(curr, n)):
        if arr[i] == target: return i
    return -1`,
      java: `int jumpSearch(int[] a, int target) {
    int n = a.length, step = (int)Math.sqrt(n), prev = 0, curr = step;
    while (prev < n && a[Math.min(curr, n) - 1] < target) { prev = curr; curr += step; }
    for (int i = prev; i < Math.min(curr, n); i++) if (a[i] == target) return i;
    return -1;
}`,
      cpp: `int jumpSearch(const vector<int>& a, int target) {
    int n = a.size(), step = sqrt(n), prev = 0, curr = step;
    while (prev < n && a[min(curr, n) - 1] < target) { prev = curr; curr += step; }
    for (int i = prev; i < min(curr, n); i++) if (a[i] == target) return i;
    return -1;
}`,
      c: `int jumpSearch(int a[], int n, int target) {
    int step = (int)sqrt(n), prev = 0, curr = step;
    while (prev < n && a[(curr < n ? curr : n) - 1] < target) { prev = curr; curr += step; }
    for (int i = prev; i < (curr < n ? curr : n); i++) if (a[i] == target) return i;
    return -1;
}`,
      pseudocode: `procedure JumpSearch(arr, target)
  step = floor(sqrt(n)), prev = 0
  while arr[min(prev+step, n)-1] < target: prev += step
  linear scan [prev .. min(prev+step, n)-1]`,
    },
  },
  interpolation: {
    key: 'interpolation',
    name: 'Interpolation Search',
    shortName: 'Interpolate',
    category: 'Searching',
    difficulty: 'Intermediate',
    aliases: ['proportional probe'],
    timeBest: 'O(1)',
    timeAvg: 'O(log log n)',
    timeWorst: 'O(n)',
    space: 'O(1)',
    stable: 'N/A',
    needsTarget: true,
    needsSortedNote: true,
    desc: 'Estimates the target position proportionally between lo and hi values — blazing fast on uniformly distributed sorted data.',
    analogy: 'Opening a phone book near the back for "Z" instead of always checking the exact middle.',
    useCases: ['Uniformly distributed sorted numeric datasets'],
    relatedProblemIds: [{ id: 'binary-search', note: 'Proportional midpoint upgrade' }],
    code: {
      javascript: `function interpolationSearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi && target >= arr[lo] && target <= arr[hi]) {
    if (arr[hi] === arr[lo]) return arr[lo] === target ? lo : -1;
    const pos = lo + Math.floor(((target - arr[lo]) * (hi - lo)) / (arr[hi] - arr[lo]));
    if (arr[pos] === target) return pos;
    if (arr[pos] < target) lo = pos + 1;
    else hi = pos - 1;
  }
  return -1;
}`,
      python: `def interpolation_search(arr, target):
    lo, hi = 0, len(arr) - 1
    while lo <= hi and arr[lo] <= target <= arr[hi]:
        if arr[hi] == arr[lo]:
            return lo if arr[lo] == target else -1
        pos = lo + ((target - arr[lo]) * (hi - lo)) // (arr[hi] - arr[lo])
        if arr[pos] == target: return pos
        if arr[pos] < target: lo = pos + 1
        else: hi = pos - 1
    return -1`,
      java: `int interpolationSearch(int[] a, int target) {
    int lo = 0, hi = a.length - 1;
    while (lo <= hi && target >= a[lo] && target <= a[hi]) {
        if (a[hi] == a[lo]) return a[lo] == target ? lo : -1;
        int pos = lo + (int)((long)(target - a[lo]) * (hi - lo) / (a[hi] - a[lo]));
        if (a[pos] == target) return pos;
        if (a[pos] < target) lo = pos + 1; else hi = pos - 1;
    }
    return -1;
}`,
      cpp: `int interpolationSearch(const vector<int>& a, int target) {
    int lo = 0, hi = a.size() - 1;
    while (lo <= hi && target >= a[lo] && target <= a[hi]) {
        if (a[hi] == a[lo]) return a[lo] == target ? lo : -1;
        int pos = lo + (long long)(target - a[lo]) * (hi - lo) / (a[hi] - a[lo]);
        if (a[pos] == target) return pos;
        if (a[pos] < target) lo = pos + 1; else hi = pos - 1;
    }
    return -1;
}`,
      c: `int interpolationSearch(int a[], int n, int target) {
    int lo = 0, hi = n - 1;
    while (lo <= hi && target >= a[lo] && target <= a[hi]) {
        if (a[hi] == a[lo]) return a[lo] == target ? lo : -1;
        int pos = lo + ((target - a[lo]) * (hi - lo)) / (a[hi] - a[lo]);
        if (a[pos] == target) return pos;
        if (a[pos] < target) lo = pos + 1; else hi = pos - 1;
    }
    return -1;
}`,
      pseudocode: `procedure InterpolationSearch(arr, target)
  while lo <= hi and arr[lo] <= target <= arr[hi]
    pos = lo + (target - arr[lo]) * (hi - lo) / (arr[hi] - arr[lo])
    adjust lo or hi around pos`,
    },
  },
  exponential: {
    key: 'exponential',
    name: 'Exponential Search',
    shortName: 'Exponential',
    category: 'Searching',
    difficulty: 'Intermediate',
    aliases: ['galloping search', 'doubling search'],
    timeBest: 'O(1)',
    timeAvg: 'O(log i)',
    timeWorst: 'O(log n)',
    space: 'O(1)',
    stable: 'N/A',
    needsTarget: true,
    needsSortedNote: true,
    desc: 'Doubles the bound (1, 2, 4, 8...) until passing the target, then runs Binary Search inside the narrowed slice.',
    analogy: 'Taking bigger and bigger leaps until you overshoot, then halving back to the exact step.',
    useCases: ['Unbounded/infinite sorted streams', 'Targets near the beginning of huge sorted arrays'],
    relatedProblemIds: [{ id: 'binary-search', note: 'Follow-up binary search phase' }],
    code: {
      javascript: `function exponentialSearch(arr, target) {
  if (arr[0] === target) return 0;
  let bound = 1;
  while (bound < arr.length && arr[bound] <= target) bound *= 2;
  return binarySearch(arr, target, bound >> 1, Math.min(bound, arr.length - 1));
}`,
      python: `def exponential_search(arr, target):
    if arr[0] == target: return 0
    bound = 1
    while bound < len(arr) and arr[bound] <= target:
        bound *= 2
    return binary_search(arr, target, bound // 2, min(bound, len(arr) - 1))`,
      java: `int exponentialSearch(int[] a, int target) {
    if (a[0] == target) return 0;
    int bound = 1;
    while (bound < a.length && a[bound] <= target) bound *= 2;
    return binarySearch(a, target, bound / 2, Math.min(bound, a.length - 1));
}`,
      cpp: `int exponentialSearch(const vector<int>& a, int target) {
    if (a[0] == target) return 0;
    int bound = 1;
    while (bound < (int)a.size() && a[bound] <= target) bound *= 2;
    return binarySearch(a, target, bound / 2, min(bound, (int)a.size() - 1));
}`,
      c: `int exponentialSearch(int a[], int n, int target) {
    if (a[0] == target) return 0;
    int bound = 1;
    while (bound < n && a[bound] <= target) bound *= 2;
    return binarySearch(a, target, bound / 2, bound < n ? bound : n - 1);
}`,
      pseudocode: `procedure ExponentialSearch(arr, target)
  bound = 1
  while bound < n and arr[bound] <= target: bound *= 2
  return BinarySearch(arr, target, bound/2, min(bound, n-1))`,
    },
  },
  ternary: {
    key: 'ternary',
    name: 'Ternary Search',
    shortName: 'Ternary',
    category: 'Searching',
    difficulty: 'Intermediate',
    aliases: ['trisection search'],
    timeBest: 'O(1)',
    timeAvg: 'O(log₃ n)',
    timeWorst: 'O(log₃ n)',
    space: 'O(1)',
    stable: 'N/A',
    needsTarget: true,
    needsSortedNote: true,
    desc: 'Splits a sorted range into three thirds using mid1 and mid2, eliminating two-thirds of the search space each iteration.',
    analogy: 'Checking two bookmarks dividing a chapter into thirds instead of just the middle page.',
    useCases: ['Finding the peak/minimum of unimodal functions', 'Comparing log₂ vs log₃ comparisons'],
    relatedProblemIds: [{ id: 'binary-search', note: '2-way vs 3-way divide & conquer' }],
    code: {
      javascript: `function ternarySearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const m1 = lo + Math.floor((hi - lo) / 3);
    const m2 = hi - Math.floor((hi - lo) / 3);
    if (arr[m1] === target) return m1;
    if (arr[m2] === target) return m2;
    if (target < arr[m1]) hi = m1 - 1;
    else if (target > arr[m2]) lo = m2 + 1;
    else { lo = m1 + 1; hi = m2 - 1; }
  }
  return -1;
}`,
      python: `def ternary_search(arr, target):
    lo, hi = 0, len(arr) - 1
    while lo <= hi:
        m1 = lo + (hi - lo) // 3
        m2 = hi - (hi - lo) // 3
        if arr[m1] == target: return m1
        if arr[m2] == target: return m2
        if target < arr[m1]: hi = m1 - 1
        elif target > arr[m2]: lo = m2 + 1
        else: lo, hi = m1 + 1, m2 - 1
    return -1`,
      java: `int ternarySearch(int[] a, int target) {
    int lo = 0, hi = a.length - 1;
    while (lo <= hi) {
        int m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (a[m1] == target) return m1;
        if (a[m2] == target) return m2;
        if (target < a[m1]) hi = m1 - 1;
        else if (target > a[m2]) lo = m2 + 1;
        else { lo = m1 + 1; hi = m2 - 1; }
    }
    return -1;
}`,
      cpp: `int ternarySearch(const vector<int>& a, int target) {
    int lo = 0, hi = a.size() - 1;
    while (lo <= hi) {
        int m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (a[m1] == target) return m1;
        if (a[m2] == target) return m2;
        if (target < a[m1]) hi = m1 - 1;
        else if (target > a[m2]) lo = m2 + 1;
        else { lo = m1 + 1; hi = m2 - 1; }
    }
    return -1;
}`,
      c: `int ternarySearch(int a[], int n, int target) {
    int lo = 0, hi = n - 1;
    while (lo <= hi) {
        int m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (a[m1] == target) return m1;
        if (a[m2] == target) return m2;
        if (target < a[m1]) hi = m1 - 1;
        else if (target > a[m2]) lo = m2 + 1;
        else { lo = m1 + 1; hi = m2 - 1; }
    }
    return -1;
}`,
      pseudocode: `procedure TernarySearch(arr, target)
  while lo <= hi
    m1 = lo + (hi-lo)/3, m2 = hi - (hi-lo)/3
    narrow to left, middle, or right third`,
    },
  },
  fibonacci: {
    key: 'fibonacci',
    name: 'Fibonacci Search',
    shortName: 'Fibonacci',
    category: 'Searching',
    difficulty: 'Intermediate',
    aliases: ['fib search', 'golden ratio search'],
    timeBest: 'O(1)',
    timeAvg: 'O(log n)',
    timeWorst: 'O(log n)',
    space: 'O(1)',
    stable: 'N/A',
    needsTarget: true,
    needsSortedNote: true,
    desc: 'Splits a sorted array at Fibonacci-number offsets, using only addition and subtraction instead of division.',
    analogy: 'Dividing a scroll along golden-ratio folds without ever needing a ruler to halve it.',
    useCases: ['Architectures where division/bit-shift is expensive', 'Cache-friendly unequal splits'],
    relatedProblemIds: [{ id: 'binary-search', note: 'Comparison-based O(log n) search' }],
    code: {
      javascript: `function fibonacciSearch(arr, target) {
  let f2 = 0, f1 = 1, f = 1;
  while (f < arr.length) { f2 = f1; f1 = f; f = f1 + f2; }
  let offset = -1;
  while (f > 1) {
    const i = Math.min(offset + f2, arr.length - 1);
    if (arr[i] < target) { f = f1; f1 = f2; f2 = f - f1; offset = i; }
    else if (arr[i] > target) { f = f2; f1 = f1 - f2; f2 = f - f1; }
    else return i;
  }
  return f1 && arr[offset + 1] === target ? offset + 1 : -1;
}`,
      python: `def fibonacci_search(arr, target):
    n = len(arr)
    f2, f1, f = 0, 1, 1
    while f < n:
        f2, f1, f = f1, f, f + f1
    offset = -1
    while f > 1:
        i = min(offset + f2, n - 1)
        if arr[i] < target:
            f, f1, f2, offset = f1, f2, f1 - f2, i
        elif arr[i] > target:
            f, f1, f2 = f2, f1 - f2, f2 - (f1 - f2)
        else: return i
    return offset + 1 if f1 and offset + 1 < n and arr[offset + 1] == target else -1`,
      java: `int fibonacciSearch(int[] a, int target) {
    int n = a.length, f2 = 0, f1 = 1, f = 1, offset = -1;
    while (f < n) { f2 = f1; f1 = f; f = f1 + f2; }
    while (f > 1) {
        int i = Math.min(offset + f2, n - 1);
        if (a[i] < target) { f = f1; f1 = f2; f2 = f - f1; offset = i; }
        else if (a[i] > target) { f = f2; f1 -= f2; f2 = f - f1; }
        else return i;
    }
    return (f1 == 1 && offset + 1 < n && a[offset + 1] == target) ? offset + 1 : -1;
}`,
      cpp: `int fibonacciSearch(const vector<int>& a, int target) {
    int n = a.size(), f2 = 0, f1 = 1, f = 1, offset = -1;
    while (f < n) { f2 = f1; f1 = f; f = f1 + f2; }
    while (f > 1) {
        int i = min(offset + f2, n - 1);
        if (a[i] < target) { f = f1; f1 = f2; f2 = f - f1; offset = i; }
        else if (a[i] > target) { f = f2; f1 -= f2; f2 = f - f1; }
        else return i;
    }
    return (f1 && offset + 1 < n && a[offset + 1] == target) ? offset + 1 : -1;
}`,
      c: `int fibonacciSearch(int a[], int n, int target) {
    int f2 = 0, f1 = 1, f = 1, offset = -1;
    while (f < n) { f2 = f1; f1 = f; f = f1 + f2; }
    while (f > 1) {
        int i = (offset + f2 < n - 1) ? offset + f2 : n - 1;
        if (a[i] < target) { f = f1; f1 = f2; f2 = f - f1; offset = i; }
        else if (a[i] > target) { f = f2; f1 -= f2; f2 = f - f1; }
        else return i;
    }
    return (f1 && offset + 1 < n && a[offset + 1] == target) ? offset + 1 : -1;
}`,
      pseudocode: `procedure FibonacciSearch(arr, target)
  find smallest Fibonacci f >= n
  probe i = min(offset + f2, n - 1)
  step down Fibonacci levels until found`,
    },
  },
  rotated: {
    key: 'rotated',
    name: 'Search in Rotated Sorted Array',
    shortName: 'Rotated Search',
    category: 'Searching',
    difficulty: 'Intermediate',
    aliases: ['pivot search', 'leetcode 33'],
    timeBest: 'O(1)',
    timeAvg: 'O(log n)',
    timeWorst: 'O(log n)',
    space: 'O(1)',
    stable: 'N/A',
    needsTarget: true,
    desc: 'Finds a target in a sorted array rotated at an unknown pivot by checking which half is still sorted at every midpoint.',
    analogy: 'A clock face whose numbers wrap around — one side of your chosen split is always in smooth ascending order.',
    useCases: ['Classic FAANG binary search interview problem', 'Circular sorted log buffers'],
    relatedProblemIds: [{ id: 'rotated-array-search', note: 'Exact interview problem match' }],
    code: {
      javascript: `function searchRotated(nums, target) {
  let lo = 0, hi = nums.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (nums[mid] === target) return mid;
    if (nums[lo] <= nums[mid]) {
      if (target >= nums[lo] && target < nums[mid]) hi = mid - 1;
      else lo = mid + 1;
    } else {
      if (target > nums[mid] && target <= nums[hi]) lo = mid + 1;
      else hi = mid - 1;
    }
  }
  return -1;
}`,
      python: `def search_rotated(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if nums[mid] == target: return mid
        if nums[lo] <= nums[mid]:
            if nums[lo] <= target < nums[mid]: hi = mid - 1
            else: lo = mid + 1
        else:
            if nums[mid] < target <= nums[hi]: lo = mid + 1
            else: hi = mid - 1
    return -1`,
      java: `int searchRotated(int[] a, int target) {
    int lo = 0, hi = a.length - 1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == target) return mid;
        if (a[lo] <= a[mid]) {
            if (target >= a[lo] && target < a[mid]) hi = mid - 1; else lo = mid + 1;
        } else {
            if (target > a[mid] && target <= a[hi]) lo = mid + 1; else hi = mid - 1;
        }
    }
    return -1;
}`,
      cpp: `int searchRotated(const vector<int>& a, int target) {
    int lo = 0, hi = a.size() - 1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == target) return mid;
        if (a[lo] <= a[mid]) {
            if (target >= a[lo] && target < a[mid]) hi = mid - 1; else lo = mid + 1;
        } else {
            if (target > a[mid] && target <= a[hi]) lo = mid + 1; else hi = mid - 1;
        }
    }
    return -1;
}`,
      c: `int searchRotated(int a[], int n, int target) {
    int lo = 0, hi = n - 1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == target) return mid;
        if (a[lo] <= a[mid]) {
            if (target >= a[lo] && target < a[mid]) hi = mid - 1; else lo = mid + 1;
        } else {
            if (target > a[mid] && target <= a[hi]) lo = mid + 1; else hi = mid - 1;
        }
    }
    return -1;
}`,
      pseudocode: `procedure SearchRotated(nums, target)
  while lo <= hi
    if nums[mid] == target: return mid
    check which half is sorted and narrow`,
    },
  },
  firstlast: {
    key: 'firstlast',
    name: 'First & Last Occurrence',
    shortName: 'First & Last',
    category: 'Searching',
    difficulty: 'Beginner',
    aliases: ['range search', 'duplicate bounds', 'leetcode 34'],
    timeBest: 'O(log n)',
    timeAvg: 'O(log n)',
    timeWorst: 'O(log n)',
    space: 'O(1)',
    stable: 'N/A',
    needsTarget: true,
    needsSortedNote: true,
    desc: 'Runs two biased binary searches to locate the leftmost and rightmost copies of a target in a duplicate-rich sorted array.',
    analogy: 'Finding the very first and very last page number where a word appears in a sorted index.',
    useCases: ['Counting occurrences in O(log n)', 'Finding exact duplicate range'],
    relatedProblemIds: [{ id: 'search-insert-position', note: 'Boundary binary search pattern' }],
    code: {
      javascript: `function searchRange(nums, target) {
  const find = (first) => {
    let lo = 0, hi = nums.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (nums[mid] === target) { ans = mid; first ? hi = mid - 1 : lo = mid + 1; }
      else if (nums[mid] < target) lo = mid + 1;
      else hi = mid - 1;
    }
    return ans;
  };
  return [find(true), find(false)];
}`,
      python: `def search_range(nums, target):
    def find(first):
        lo, hi, ans = 0, len(nums) - 1, -1
        while lo <= hi:
            mid = (lo + hi) // 2
            if nums[mid] == target:
                ans = mid
                if first: hi = mid - 1
                else: lo = mid + 1
            elif nums[mid] < target: lo = mid + 1
            else: hi = mid - 1
        return ans
    return [find(True), find(False)]`,
      java: `int findEdge(int[] a, int target, boolean first) {
    int lo = 0, hi = a.length - 1, ans = -1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == target) { ans = mid; if (first) hi = mid - 1; else lo = mid + 1; }
        else if (a[mid] < target) lo = mid + 1; else hi = mid - 1;
    }
    return ans;
}`,
      cpp: `pair<int,int> searchRange(const vector<int>& a, int t) {
    auto lb = lower_bound(a.begin(), a.end(), t);
    if (lb == a.end() || *lb != t) return {-1, -1};
    auto ub = upper_bound(a.begin(), a.end(), t);
    return {int(lb - a.begin()), int(ub - a.begin()) - 1};
}`,
      c: `int findEdge(int a[], int n, int target, int first) {
    int lo = 0, hi = n - 1, ans = -1;
    while (lo <= hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] == target) { ans = mid; if (first) hi = mid - 1; else lo = mid + 1; }
        else if (a[mid] < target) lo = mid + 1; else hi = mid - 1;
    }
    return ans;
}`,
      pseudocode: `procedure SearchRange(arr, target)
  first = BiasedBinarySearch(left)
  last = BiasedBinarySearch(right)
  return [first, last]`,
    },
  },
  bounds: {
    key: 'bounds',
    name: 'Lower Bound & Upper Bound',
    shortName: 'Lower/Upper',
    category: 'Searching',
    difficulty: 'Beginner',
    aliases: ['bisect_left', 'bisect_right', 'insertion point'],
    timeBest: 'O(log n)',
    timeAvg: 'O(log n)',
    timeWorst: 'O(log n)',
    space: 'O(1)',
    stable: 'N/A',
    needsTarget: true,
    needsSortedNote: true,
    desc: 'Finds the first index ≥ target (lower_bound) and first index > target (upper_bound) — the foundation of binary search templates.',
    analogy: 'Finding where a new book slips in at the left edge or right edge of identical titles.',
    useCases: ['C++ std::lower_bound / std::upper_bound', 'Python bisect_left / bisect_right'],
    relatedProblemIds: [{ id: 'search-insert-position', note: 'Exact lower_bound problem' }],
    code: {
      javascript: `function lowerBound(arr, target) {
  let lo = 0, hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] >= target) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
function upperBound(arr, target) {
  let lo = 0, hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] > target) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}`,
      python: `def lower_bound(arr, target):
    lo, hi = 0, len(arr)
    while lo < hi:
        mid = (lo + hi) // 2
        if arr[mid] >= target: hi = mid
        else: lo = mid + 1
    return lo

def upper_bound(arr, target):
    lo, hi = 0, len(arr)
    while lo < hi:
        mid = (lo + hi) // 2
        if arr[mid] > target: hi = mid
        else: lo = mid + 1
    return lo`,
      java: `int lowerBound(int[] a, int target) {
    int lo = 0, hi = a.length;
    while (lo < hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] >= target) hi = mid; else lo = mid + 1;
    }
    return lo;
}`,
      cpp: `// Built right into <algorithm>:
int lb = lower_bound(a.begin(), a.end(), target) - a.begin();
int ub = upper_bound(a.begin(), a.end(), target) - a.begin();`,
      c: `int lowerBound(int a[], int n, int target) {
    int lo = 0, hi = n;
    while (lo < hi) {
        int mid = (lo + hi) / 2;
        if (a[mid] >= target) hi = mid; else lo = mid + 1;
    }
    return lo;
}`,
      pseudocode: `procedure LowerBound(arr, target)
  lo = 0, hi = n
  while lo < hi
    mid = floor((lo + hi) / 2)
    if arr[mid] >= target: hi = mid else lo = mid + 1
  return lo`,
    },
  },
};
