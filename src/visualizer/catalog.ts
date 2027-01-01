import type { AlgoKey, AlgoMeta, GraphPreset } from './types';
import { PHASE2_CATALOG } from './phase2Catalog';

export const GRAPH_PRESETS: GraphPreset[] = [
  {
    id: 'tree-dag',
    name: 'Branching Graph (Default)',
    directed: true,
    nodes: [
      { id: 'A', x: 260, y: 42 },
      { id: 'B', x: 135, y: 120 },
      { id: 'C', x: 385, y: 120 },
      { id: 'D', x: 65, y: 215 },
      { id: 'E', x: 205, y: 215 },
      { id: 'F', x: 325, y: 215 },
      { id: 'G', x: 455, y: 215 },
    ],
    edges: [
      ['A', 'B'],
      ['A', 'C'],
      ['B', 'D'],
      ['B', 'E'],
      ['C', 'F'],
      ['C', 'G'],
      ['E', 'F'],
    ],
  },
  {
    id: 'cyclic',
    name: 'Cyclic Network',
    directed: false,
    nodes: [
      { id: 'A', x: 140, y: 65 },
      { id: 'B', x: 360, y: 65 },
      { id: 'C', x: 420, y: 185 },
      { id: 'D', x: 260, y: 230 },
      { id: 'E', x: 100, y: 185 },
    ],
    edges: [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D'],
      ['D', 'E'],
      ['E', 'A'],
      ['A', 'D'],
    ],
  },
  {
    id: 'disconnected',
    name: 'Disconnected Islands',
    directed: false,
    nodes: [
      { id: 'A', x: 95, y: 80 },
      { id: 'B', x: 185, y: 150 },
      { id: 'C', x: 95, y: 210 },
      { id: 'D', x: 350, y: 95 },
      { id: 'E', x: 435, y: 190 },
    ],
    edges: [
      ['A', 'B'],
      ['B', 'C'],
      ['D', 'E'],
    ],
  },
];

export const ALGO_CATALOG: Record<AlgoKey, AlgoMeta> = {
  ...PHASE2_CATALOG,
  bubble: {
    key: 'bubble',
    name: 'Bubble Sort',
    shortName: 'Bubble',
    category: 'Sorting',
    difficulty: 'Beginner',
    aliases: ['exchange', 'adjacent swap'],
    timeBest: 'O(n)',
    timeAvg: 'O(n²)',
    timeWorst: 'O(n²)',
    space: 'O(1)',
    stable: 'Yes',
    desc: 'Repeatedly compares adjacent items and swaps them if out of order, bubbling the largest value to the end each pass.',
    analogy: 'Like air bubbles rising in water — larger numbers float step-by-step toward the right end of the list.',
    useCases: ['Teaching sorting fundamentals', 'Detecting already-sorted tiny lists in O(n)'],
    relatedProblemIds: [{ id: 'move-zeroes', note: 'In-place neighbor shifting technique' }],
    code: {
      javascript: `function bubbleSort(arr) {
  const n = arr.length;
  for (let i = 0; i < n; i++) {
    let swapped = false;
    for (let j = 0; j < n - i - 1; j++) {
      if (arr[j] > arr[j + 1]) {
        [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
        swapped = true;
      }
    }
    if (!swapped) break;
  }
  return arr;
}`,
      python: `def bubble_sort(arr):
    n = len(arr)
    for i in range(n):
        swapped = False
        for j in range(0, n - i - 1):
            if arr[j] > arr[j + 1]:
                arr[j], arr[j + 1] = arr[j + 1], arr[j]
                swapped = True
        if not swapped:
            break
    return arr`,
      java: `void bubbleSort(int[] arr) {
    int n = arr.length;
    for (int i = 0; i < n; i++) {
        boolean swapped = false;
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] > arr[j + 1]) {
                int tmp = arr[j]; arr[j] = arr[j + 1]; arr[j + 1] = tmp;
                swapped = true;
            }
        }
        if (!swapped) break;
    }
}`,
      cpp: `void bubbleSort(vector<int>& arr) {
    int n = arr.size();
    for (int i = 0; i < n; i++) {
        bool swapped = false;
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] > arr[j + 1]) {
                swap(arr[j], arr[j + 1]);
                swapped = true;
            }
        }
        if (!swapped) break;
    }
}`,
      c: `void bubbleSort(int arr[], int n) {
    for (int i = 0; i < n; i++) {
        int swapped = 0;
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] > arr[j + 1]) {
                int t = arr[j]; arr[j] = arr[j + 1]; arr[j + 1] = t;
                swapped = 1;
            }
        }
        if (!swapped) break;
    }
}`,
      pseudocode: `procedure bubbleSort(arr)
  for i = 0 to n - 1
    swapped = false
    for j = 0 to n - i - 2
      if arr[j] > arr[j + 1]
        swap(arr[j], arr[j + 1])
        swapped = true
    if not swapped then break
  return arr`,
    },
  },
  cocktail: {
    key: 'cocktail',
    name: 'Cocktail Shaker Sort',
    shortName: 'Cocktail',
    category: 'Sorting',
    difficulty: 'Beginner',
    aliases: ['bidirectional bubble', 'shaker'],
    timeBest: 'O(n)',
    timeAvg: 'O(n²)',
    timeWorst: 'O(n²)',
    space: 'O(1)',
    stable: 'Yes',
    desc: 'A bidirectional Bubble Sort sweeping left-to-right then right-to-left to move both large and small extremes quickly.',
    analogy: 'Shaking a box back and forth so heavy items settle right and light items settle left.',
    useCases: ['Small nearly-sorted arrays with outliers near the end ("turtles")'],
    relatedProblemIds: [{ id: 'move-zeroes', note: 'Dual-direction element placement' }],
    code: {
      javascript: `function cocktailSort(arr) {
  let start = 0, end = arr.length - 1, swapped = true;
  while (swapped && start < end) {
    swapped = false;
    for (let i = start; i < end; i++) {
      if (arr[i] > arr[i + 1]) { [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]]; swapped = true; }
    }
    end--;
    if (!swapped) break;
    swapped = false;
    for (let i = end; i > start; i--) {
      if (arr[i - 1] > arr[i]) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; swapped = true; }
    }
    start++;
  }
  return arr;
}`,
      python: `def cocktail_sort(arr):
    start, end, swapped = 0, len(arr) - 1, True
    while swapped and start < end:
        swapped = False
        for i in range(start, end):
            if arr[i] > arr[i + 1]:
                arr[i], arr[i + 1] = arr[i + 1], arr[i]; swapped = True
        end -= 1
        if not swapped: break
        swapped = False
        for i in range(end, start, -1):
            if arr[i - 1] > arr[i]:
                arr[i - 1], arr[i] = arr[i], arr[i - 1]; swapped = True
        start += 1
    return arr`,
      java: `void cocktailSort(int[] a) {
    int s = 0, e = a.length - 1; boolean sw = true;
    while (sw && s < e) {
        sw = false;
        for (int i = s; i < e; i++) if (a[i] > a[i + 1]) { int t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; sw = true; }
        e--; if (!sw) break; sw = false;
        for (int i = e; i > s; i--) if (a[i - 1] > a[i]) { int t = a[i - 1]; a[i - 1] = a[i]; a[i] = t; sw = true; }
        s++;
    }
}`,
      cpp: `void cocktailSort(vector<int>& a) {
    int s = 0, e = (int)a.size() - 1; bool sw = true;
    while (sw && s < e) {
        sw = false;
        for (int i = s; i < e; i++) if (a[i] > a[i + 1]) { swap(a[i], a[i + 1]); sw = true; }
        e--; if (!sw) break; sw = false;
        for (int i = e; i > s; i--) if (a[i - 1] > a[i]) { swap(a[i - 1], a[i]); sw = true; }
        s++;
    }
}`,
      c: `void cocktailSort(int a[], int n) {
    int s = 0, e = n - 1, sw = 1;
    while (sw && s < e) {
        sw = 0;
        for (int i = s; i < e; i++) if (a[i] > a[i+1]) { int t = a[i]; a[i] = a[i+1]; a[i+1] = t; sw = 1; }
        e--; if (!sw) break; sw = 0;
        for (int i = e; i > s; i--) if (a[i-1] > a[i]) { int t = a[i-1]; a[i-1] = a[i]; a[i] = t; sw = 1; }
        s++;
    }
}`,
      pseudocode: `procedure cocktailSort(arr)
  start = 0, end = n - 1, swapped = true
  while swapped and start < end
    sweep left->right swapping out-of-order pairs; end--
    if not swapped break
    sweep right->left swapping out-of-order pairs; start++`,
    },
  },
  selection: {
    key: 'selection',
    name: 'Selection Sort',
    shortName: 'Selection',
    category: 'Sorting',
    difficulty: 'Beginner',
    aliases: ['min select'],
    timeBest: 'O(n²)',
    timeAvg: 'O(n²)',
    timeWorst: 'O(n²)',
    space: 'O(1)',
    stable: 'No',
    desc: 'Repeatedly finds the minimum element in the unsorted region and swaps it into the front of that region.',
    analogy: 'Sorting playing cards by picking the smallest remaining card from the table each round.',
    useCases: ['Minimizing memory writes (at most n - 1 swaps total)'],
    relatedProblemIds: [{ id: 'kth-largest-element', note: 'Repeated extremum selection idea' }],
    code: {
      javascript: `function selectionSort(arr) {
  const n = arr.length;
  for (let i = 0; i < n - 1; i++) {
    let minIdx = i;
    for (let j = i + 1; j < n; j++) {
      if (arr[j] < arr[minIdx]) minIdx = j;
    }
    if (minIdx !== i) [arr[i], arr[minIdx]] = [arr[minIdx], arr[i]];
  }
  return arr;
}`,
      python: `def selection_sort(arr):
    n = len(arr)
    for i in range(n - 1):
        min_idx = i
        for j in range(i + 1, n):
            if arr[j] < arr[min_idx]:
                min_idx = j
        if min_idx != i:
            arr[i], arr[min_idx] = arr[min_idx], arr[i]
    return arr`,
      java: `void selectionSort(int[] arr) {
    for (int i = 0; i < arr.length - 1; i++) {
        int minIdx = i;
        for (int j = i + 1; j < arr.length; j++)
            if (arr[j] < arr[minIdx]) minIdx = j;
        if (minIdx != i) {
            int t = arr[i]; arr[i] = arr[minIdx]; arr[minIdx] = t;
        }
    }
}`,
      cpp: `void selectionSort(vector<int>& arr) {
    int n = arr.size();
    for (int i = 0; i < n - 1; i++) {
        int minIdx = i;
        for (int j = i + 1; j < n; j++)
            if (arr[j] < arr[minIdx]) minIdx = j;
        if (minIdx != i) swap(arr[i], arr[minIdx]);
    }
}`,
      c: `void selectionSort(int arr[], int n) {
    for (int i = 0; i < n - 1; i++) {
        int minIdx = i;
        for (int j = i + 1; j < n; j++)
            if (arr[j] < arr[minIdx]) minIdx = j;
        if (minIdx != i) {
            int t = arr[i]; arr[i] = arr[minIdx]; arr[minIdx] = t;
        }
    }
}`,
      pseudocode: `procedure selectionSort(arr)
  for i = 0 to n - 2
    minIdx = i
    for j = i + 1 to n - 1
      if arr[j] < arr[minIdx] then minIdx = j
    swap(arr[i], arr[minIdx])`,
    },
  },
  insertion: {
    key: 'insertion',
    name: 'Insertion Sort',
    shortName: 'Insertion',
    category: 'Sorting',
    difficulty: 'Beginner',
    aliases: ['shift sort', 'card sort'],
    timeBest: 'O(n)',
    timeAvg: 'O(n²)',
    timeWorst: 'O(n²)',
    space: 'O(1)',
    stable: 'Yes',
    desc: 'Builds the sorted prefix one element at a time by shifting larger items right and inserting the key in place.',
    analogy: 'Sorting cards in your hand — slide each new card left until it sits in its proper spot.',
    useCases: ['Nearly-sorted arrays', 'Hybrid base case inside Timsort / Introsort'],
    relatedProblemIds: [{ id: 'merge-intervals', note: 'Incremental sorted insertion mindset' }],
    code: {
      javascript: `function insertionSort(arr) {
  for (let i = 1; i < arr.length; i++) {
    const key = arr[i];
    let j = i - 1;
    while (j >= 0 && arr[j] > key) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = key;
  }
  return arr;
}`,
      python: `def insertion_sort(arr):
    for i in range(1, len(arr)):
        key = arr[i]
        j = i - 1
        while j >= 0 and arr[j] > key:
            arr[j + 1] = arr[j]
            j -= 1
        arr[j + 1] = key
    return arr`,
      java: `void insertionSort(int[] arr) {
    for (int i = 1; i < arr.length; i++) {
        int key = arr[i], j = i - 1;
        while (j >= 0 && arr[j] > key) {
            arr[j + 1] = arr[j];
            j--;
        }
        arr[j + 1] = key;
    }
}`,
      cpp: `void insertionSort(vector<int>& arr) {
    for (int i = 1; i < (int)arr.size(); i++) {
        int key = arr[i], j = i - 1;
        while (j >= 0 && arr[j] > key) {
            arr[j + 1] = arr[j];
            j--;
        }
        arr[j + 1] = key;
    }
}`,
      c: `void insertionSort(int arr[], int n) {
    for (int i = 1; i < n; i++) {
        int key = arr[i], j = i - 1;
        while (j >= 0 && arr[j] > key) {
            arr[j + 1] = arr[j];
            j--;
        }
        arr[j + 1] = key;
    }
}`,
      pseudocode: `procedure insertionSort(arr)
  for i = 1 to n - 1
    key = arr[i], j = i - 1
    while j >= 0 and arr[j] > key
      arr[j + 1] = arr[j]; j = j - 1
    arr[j + 1] = key`,
    },
  },
  merge: {
    key: 'merge',
    name: 'Merge Sort',
    shortName: 'Merge',
    category: 'Sorting',
    difficulty: 'Intermediate',
    aliases: ['divide and conquer', 'stable sort'],
    timeBest: 'O(n log n)',
    timeAvg: 'O(n log n)',
    timeWorst: 'O(n log n)',
    space: 'O(n)',
    stable: 'Yes',
    desc: 'Recursively splits the array in half until size 1, then merges sorted halves back together in guaranteed O(n log n).',
    analogy: 'Dividing a stack of exams between graders, then interleaving sorted piles into one final ranking.',
    useCases: ['Guaranteed O(n log n) worst-case', 'Stable sorting & linked list sorting', 'External disk sorting'],
    relatedProblemIds: [
      { id: 'merge-k-sorted', note: 'Generalized k-way merge' },
      { id: 'merge-two-sorted-lists', note: 'Core merge subroutine' },
    ],
    code: {
      javascript: `function merge(arr, l, m, r) {
  const left = arr.slice(l, m + 1);
  const right = arr.slice(m + 1, r + 1);
  let i = 0, j = 0, k = l;
  while (i < left.length && j < right.length) {
    arr[k++] = left[i] <= right[j] ? left[i++] : right[j++];
  }
  while (i < left.length) arr[k++] = left[i++];
  while (j < right.length) arr[k++] = right[j++];
}

function mergeSort(arr, l = 0, r = arr.length - 1) {
  if (l >= r) return arr;
  const m = (l + r) >> 1;
  mergeSort(arr, l, m);
  mergeSort(arr, m + 1, r);
  merge(arr, l, m, r);
  return arr;
}`,
      python: `def merge(arr, l, m, r):
    left, right = arr[l:m+1], arr[m+1:r+1]
    i = j = 0; k = l
    while i < len(left) and j < len(right):
        if left[i] <= right[j]: arr[k] = left[i]; i += 1
        else: arr[k] = right[j]; j += 1
        k += 1
    while i < len(left): arr[k] = left[i]; i += 1; k += 1
    while j < len(right): arr[k] = right[j]; j += 1; k += 1

def merge_sort(arr, l=0, r=None):
    if r is None: r = len(arr) - 1
    if l >= r: return arr
    m = (l + r) // 2
    merge_sort(arr, l, m)
    merge_sort(arr, m + 1, r)
    merge(arr, l, m, r)
    return arr`,
      java: `void merge(int[] a, int l, int m, int r) {
    int[] L = Arrays.copyOfRange(a, l, m + 1);
    int[] R = Arrays.copyOfRange(a, m + 1, r + 1);
    int i = 0, j = 0, k = l;
    while (i < L.length && j < R.length)
        a[k++] = (L[i] <= R[j]) ? L[i++] : R[j++];
    while (i < L.length) a[k++] = L[i++];
    while (j < R.length) a[k++] = R[j++];
}
void mergeSort(int[] a, int l, int r) {
    if (l >= r) return;
    int m = l + (r - l) / 2;
    mergeSort(a, l, m);
    mergeSort(a, m + 1, r);
    merge(a, l, m, r);
}`,
      cpp: `void mergeVec(vector<int>& a, int l, int m, int r) {
    vector<int> L(a.begin() + l, a.begin() + m + 1);
    vector<int> R(a.begin() + m + 1, a.begin() + r + 1);
    int i = 0, j = 0, k = l;
    while (i < (int)L.size() && j < (int)R.size())
        a[k++] = (L[i] <= R[j]) ? L[i++] : R[j++];
    while (i < (int)L.size()) a[k++] = L[i++];
    while (j < (int)R.size()) a[k++] = R[j++];
}
void mergeSort(vector<int>& a, int l, int r) {
    if (l >= r) return;
    int m = l + (r - l) / 2;
    mergeSort(a, l, m); mergeSort(a, m + 1, r);
    mergeVec(a, l, m, r);
}`,
      c: `void merge(int a[], int l, int m, int r) {
    int n1 = m - l + 1, n2 = r - m, L[n1], R[n2];
    for (int i = 0; i < n1; i++) L[i] = a[l + i];
    for (int j = 0; j < n2; j++) R[j] = a[m + 1 + j];
    int i = 0, j = 0, k = l;
    while (i < n1 && j < n2) a[k++] = (L[i] <= R[j]) ? L[i++] : R[j++];
    while (i < n1) a[k++] = L[i++];
    while (j < n2) a[k++] = R[j++];
}
void mergeSort(int a[], int l, int r) {
    if (l >= r) return;
    int m = l + (r - l) / 2;
    mergeSort(a, l, m); mergeSort(a, m + 1, r); merge(a, l, m, r);
}`,
      pseudocode: `procedure mergeSort(arr, l, r)
  if l >= r then return
  m = floor((l + r) / 2)
  mergeSort(arr, l, m)
  mergeSort(arr, m + 1, r)
  merge(arr, l, m, r)  // interleave sorted halves`,
    },
  },
  quick: {
    key: 'quick',
    name: 'Quick Sort',
    shortName: 'Quick',
    category: 'Sorting',
    difficulty: 'Intermediate',
    aliases: ['partition sort', 'quicksort', 'pivot'],
    timeBest: 'O(n log n)',
    timeAvg: 'O(n log n)',
    timeWorst: 'O(n²)',
    space: 'O(log n)',
    stable: 'No',
    desc: 'Partitions the array around a pivot so smaller items sit left and larger sit right, then recursively sorts each side.',
    analogy: 'Picking a line leader by height: everyone shorter steps left, everyone taller steps right.',
    useCases: ['Fast in-place general-purpose sorting', 'Cache-friendly systems libraries (with randomized/median pivot)'],
    relatedProblemIds: [{ id: 'kth-largest-element', note: 'Quickselect uses the exact same partition step!' }],
    code: {
      javascript: `function partition(arr, lo, hi) {
  const pivot = arr[hi];
  let i = lo;
  for (let j = lo; j < hi; j++) {
    if (arr[j] <= pivot) {
      [arr[i], arr[j]] = [arr[j], arr[i]];
      i++;
    }
  }
  [arr[i], arr[hi]] = [arr[hi], arr[i]];
  return i;
}

function quickSort(arr, lo = 0, hi = arr.length - 1) {
  if (lo >= hi) return arr;
  const p = partition(arr, lo, hi);
  quickSort(arr, lo, p - 1);
  quickSort(arr, p + 1, hi);
  return arr;
}`,
      python: `def partition(arr, lo, hi):
    pivot = arr[hi]
    i = lo
    for j in range(lo, hi):
        if arr[j] <= pivot:
            arr[i], arr[j] = arr[j], arr[i]
            i += 1
    arr[i], arr[hi] = arr[hi], arr[i]
    return i

def quick_sort(arr, lo=0, hi=None):
    if hi is None: hi = len(arr) - 1
    if lo >= hi: return arr
    p = partition(arr, lo, hi)
    quick_sort(arr, lo, p - 1)
    quick_sort(arr, p + 1, hi)
    return arr`,
      java: `int partition(int[] a, int lo, int hi) {
    int pivot = a[hi], i = lo;
    for (int j = lo; j < hi; j++) {
        if (a[j] <= pivot) {
            int t = a[i]; a[i] = a[j]; a[j] = t; i++;
        }
    }
    int t = a[i]; a[i] = a[hi]; a[hi] = t;
    return i;
}
void quickSort(int[] a, int lo, int hi) {
    if (lo >= hi) return;
    int p = partition(a, lo, hi);
    quickSort(a, lo, p - 1);
    quickSort(a, p + 1, hi);
}`,
      cpp: `int partition(vector<int>& a, int lo, int hi) {
    int pivot = a[hi], i = lo;
    for (int j = lo; j < hi; j++) {
        if (a[j] <= pivot) swap(a[i++], a[j]);
    }
    swap(a[i], a[hi]);
    return i;
}
void quickSort(vector<int>& a, int lo, int hi) {
    if (lo >= hi) return;
    int p = partition(a, lo, hi);
    quickSort(a, lo, p - 1);
    quickSort(a, p + 1, hi);
}`,
      c: `int partition(int a[], int lo, int hi) {
    int pivot = a[hi], i = lo;
    for (int j = lo; j < hi; j++) {
        if (a[j] <= pivot) { int t = a[i]; a[i] = a[j]; a[j] = t; i++; }
    }
    int t = a[i]; a[i] = a[hi]; a[hi] = t;
    return i;
}
void quickSort(int a[], int lo, int hi) {
    if (lo >= hi) return;
    int p = partition(a, lo, hi);
    quickSort(a, lo, p - 1); quickSort(a, p + 1, hi);
}`,
      pseudocode: `procedure partition(arr, lo, hi)
  pivot = arr[hi], i = lo
  for j = lo to hi - 1
    if arr[j] <= pivot then swap(arr[i], arr[j]); i++
  swap(arr[i], arr[hi])
  return i

procedure quickSort(arr, lo, hi)
  if lo < hi
    p = partition(arr, lo, hi)
    quickSort(arr, lo, p - 1)
    quickSort(arr, p + 1, hi)`,
    },
  },
  heap: {
    key: 'heap',
    name: 'Heap Sort',
    shortName: 'Heap',
    category: 'Sorting',
    difficulty: 'Advanced',
    aliases: ['max heap', 'priority queue'],
    timeBest: 'O(n log n)',
    timeAvg: 'O(n log n)',
    timeWorst: 'O(n log n)',
    space: 'O(1)',
    stable: 'No',
    desc: 'Transforms the array into an in-place max-heap, then repeatedly extracts the maximum root to the sorted suffix.',
    analogy: 'Always pulling the tallest person off the top of a tournament bracket and placing them at the end.',
    useCases: ['Strict O(1) extra space with guaranteed O(n log n)', 'Embedded / real-time systems'],
    relatedProblemIds: [
      { id: 'kth-largest-element', note: 'Heap top extraction' },
      { id: 'top-k-frequent', note: 'Min/Max heap filtering' },
    ],
    code: {
      javascript: `function heapify(arr, size, i) {
  let largest = i, l = 2 * i + 1, r = 2 * i + 2;
  if (l < size && arr[l] > arr[largest]) largest = l;
  if (r < size && arr[r] > arr[largest]) largest = r;
  if (largest !== i) {
    [arr[i], arr[largest]] = [arr[largest], arr[i]];
    heapify(arr, size, largest);
  }
}

function heapSort(arr) {
  const n = arr.length;
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) heapify(arr, n, i);
  for (let end = n - 1; end > 0; end--) {
    [arr[0], arr[end]] = [arr[end], arr[0]];
    heapify(arr, end, 0);
  }
  return arr;
}`,
      python: `def heapify(arr, size, i):
    largest, l, r = i, 2 * i + 1, 2 * i + 2
    if l < size and arr[l] > arr[largest]: largest = l
    if r < size and arr[r] > arr[largest]: largest = r
    if largest != i:
        arr[i], arr[largest] = arr[largest], arr[i]
        heapify(arr, size, largest)

def heap_sort(arr):
    n = len(arr)
    for i in range(n // 2 - 1, -1, -1): heapify(arr, n, i)
    for end in range(n - 1, 0, -1):
        arr[0], arr[end] = arr[end], arr[0]
        heapify(arr, end, 0)
    return arr`,
      java: `void heapify(int[] a, int n, int i) {
    int lg = i, l = 2*i + 1, r = 2*i + 2;
    if (l < n && a[l] > a[lg]) lg = l;
    if (r < n && a[r] > a[lg]) lg = r;
    if (lg != i) { int t = a[i]; a[i] = a[lg]; a[lg] = t; heapify(a, n, lg); }
}
void heapSort(int[] a) {
    for (int i = a.length / 2 - 1; i >= 0; i--) heapify(a, a.length, i);
    for (int end = a.length - 1; end > 0; end--) {
        int t = a[0]; a[0] = a[end]; a[end] = t; heapify(a, end, 0);
    }
}`,
      cpp: `void heapify(vector<int>& a, int n, int i) {
    int lg = i, l = 2*i + 1, r = 2*i + 2;
    if (l < n && a[l] > a[lg]) lg = l;
    if (r < n && a[r] > a[lg]) lg = r;
    if (lg != i) { swap(a[i], a[lg]); heapify(a, n, lg); }
}
void heapSort(vector<int>& a) {
    int n = a.size();
    for (int i = n / 2 - 1; i >= 0; i--) heapify(a, n, i);
    for (int e = n - 1; e > 0; e--) { swap(a[0], a[e]); heapify(a, e, 0); }
}`,
      c: `void heapify(int a[], int n, int i) {
    int lg = i, l = 2*i + 1, r = 2*i + 2;
    if (l < n && a[l] > a[lg]) lg = l;
    if (r < n && a[r] > a[lg]) lg = r;
    if (lg != i) { int t = a[i]; a[i] = a[lg]; a[lg] = t; heapify(a, n, lg); }
}
void heapSort(int a[], int n) {
    for (int i = n / 2 - 1; i >= 0; i--) heapify(a, n, i);
    for (int e = n - 1; e > 0; e--) { int t = a[0]; a[0] = a[e]; a[e] = t; heapify(a, e, 0); }
}`,
      pseudocode: `procedure heapSort(arr)
  buildMaxHeap(arr)
  for end = n - 1 down to 1
    swap(arr[0], arr[end])
    heapify(arr, end, 0)`,
    },
  },
  linear: {
    key: 'linear',
    name: 'Linear Search',
    shortName: 'Linear',
    category: 'Searching',
    difficulty: 'Beginner',
    aliases: ['sequential search', 'scan'],
    timeBest: 'O(1)',
    timeAvg: 'O(n)',
    timeWorst: 'O(n)',
    space: 'O(1)',
    stable: 'N/A',
    desc: 'Scans every element from index 0 to n - 1 until the target matches or the list ends.',
    analogy: 'Reading a grocery list top-to-bottom looking for milk.',
    useCases: ['Unsorted small arrays', 'Single-pass search without preprocessing'],
    relatedProblemIds: [{ id: 'first-unique-char', note: 'Linear scan pattern' }],
    needsTarget: true,
    code: {
      javascript: `function linearSearch(arr, target) {
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] === target) return i;
  }
  return -1;
}`,
      python: `def linear_search(arr, target):
    for i, val in enumerate(arr):
        if val == target:
            return i
    return -1`,
      java: `int linearSearch(int[] arr, int target) {
    for (int i = 0; i < arr.length; i++)
        if (arr[i] == target) return i;
    return -1;
}`,
      cpp: `int linearSearch(const vector<int>& arr, int target) {
    for (int i = 0; i < (int)arr.size(); i++)
        if (arr[i] == target) return i;
    return -1;
}`,
      c: `int linearSearch(int arr[], int n, int target) {
    for (int i = 0; i < n; i++)
        if (arr[i] == target) return i;
    return -1;
}`,
      pseudocode: `procedure linearSearch(arr, target)
  for i = 0 to n - 1
    if arr[i] == target then return i
  return -1`,
    },
  },
  binary: {
    key: 'binary',
    name: 'Binary Search',
    shortName: 'Binary',
    category: 'Searching',
    difficulty: 'Beginner',
    aliases: ['halving', 'log n search'],
    timeBest: 'O(1)',
    timeAvg: 'O(log n)',
    timeWorst: 'O(log n)',
    space: 'O(1)',
    stable: 'N/A',
    desc: 'Halves the search space each step on a sorted array by comparing the middle element with the target.',
    analogy: 'Opening a dictionary to the middle page and discarding the half that cannot contain your word.',
    useCases: ['Fast lookup in sorted data', 'Binary search on answer space (Koko Eating Bananas)'],
    relatedProblemIds: [
      { id: 'binary-search', note: 'Exact algorithm match' },
      { id: 'search-insert-position', note: 'Lower-bound variant' },
      { id: 'rotated-array-search', note: 'Rotated sorted array variant' },
    ],
    needsTarget: true,
    needsSortedNote: true,
    code: {
      javascript: `function binarySearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}`,
      python: `def binary_search(arr, target):
    lo, hi = 0, len(arr) - 1
    while lo <= hi:
        mid = lo + (hi - lo) // 2
        if arr[mid] == target:
            return mid
        if arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1`,
      java: `int binarySearch(int[] arr, int target) {
    int lo = 0, hi = arr.length - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (arr[mid] == target) return mid;
        if (arr[mid] < target) lo = mid + 1;
        else hi = mid - 1;
    }
    return -1;
}`,
      cpp: `int binarySearch(const vector<int>& arr, int target) {
    int lo = 0, hi = (int)arr.size() - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (arr[mid] == target) return mid;
        if (arr[mid] < target) lo = mid + 1;
        else hi = mid - 1;
    }
    return -1;
}`,
      c: `int binarySearch(int arr[], int n, int target) {
    int lo = 0, hi = n - 1;
    while (lo <= hi) {
        int mid = lo + (hi - lo) / 2;
        if (arr[mid] == target) return mid;
        if (arr[mid] < target) lo = mid + 1;
        else hi = mid - 1;
    }
    return -1;
}`,
      pseudocode: `procedure binarySearch(sortedArr, target)
  lo = 0, hi = n - 1
  while lo <= hi
    mid = lo + floor((hi - lo) / 2)
    if arr[mid] == target then return mid
    if arr[mid] < target then lo = mid + 1 else hi = mid - 1
  return -1`,
    },
  },
  sliding: {
    key: 'sliding',
    name: 'Sliding Window',
    shortName: 'Window',
    category: 'Array Techniques',
    difficulty: 'Intermediate',
    aliases: ['window sum', 'subarray window'],
    timeBest: 'O(n)',
    timeAvg: 'O(n)',
    timeWorst: 'O(n)',
    space: 'O(1)',
    stable: 'N/A',
    desc: 'Moves a fixed-size window across the array in O(n) by adding the incoming item and subtracting the outgoing item.',
    analogy: 'Sliding a magnifying glass of width k across a tape measure without re-reading every tick.',
    useCases: ['Moving averages', 'Maximum sum subarray of size k', 'Substring matching windows'],
    relatedProblemIds: [
      { id: 'max-average-subarray', note: 'Exact fixed-size window match' },
      { id: 'longest-unique-substring', note: 'Variable-size window' },
      { id: 'sliding-window-maximum', note: 'Monotonic deque window' },
    ],
    needsWindow: true,
    code: {
      javascript: `function maxWindowSum(arr, k) {
  let sum = 0, best = -Infinity;
  for (let r = 0; r < arr.length; r++) {
    sum += arr[r];
    if (r >= k) sum -= arr[r - k];
    if (r >= k - 1 && sum > best) best = sum;
  }
  return best;
}`,
      python: `def max_window_sum(arr, k):
    window_sum = sum(arr[:k])
    best = window_sum
    for r in range(k, len(arr)):
        window_sum += arr[r] - arr[r - k]
        best = max(best, window_sum)
    return best`,
      java: `int maxWindowSum(int[] arr, int k) {
    int sum = 0, best = Integer.MIN_VALUE;
    for (int r = 0; r < arr.length; r++) {
        sum += arr[r];
        if (r >= k) sum -= arr[r - k];
        if (r >= k - 1) best = Math.max(best, sum);
    }
    return best;
}`,
      cpp: `int maxWindowSum(const vector<int>& arr, int k) {
    int sum = 0, best = INT_MIN;
    for (int r = 0; r < (int)arr.size(); r++) {
        sum += arr[r];
        if (r >= k) sum -= arr[r - k];
        if (r >= k - 1) best = max(best, sum);
    }
    return best;
}`,
      c: `int maxWindowSum(int arr[], int n, int k) {
    int sum = 0, best = -2147483647;
    for (int r = 0; r < n; r++) {
        sum += arr[r];
        if (r >= k) sum -= arr[r - k];
        if (r >= k - 1 && sum > best) best = sum;
    }
    return best;
}`,
      pseudocode: `procedure maxWindowSum(arr, k)
  sum = 0, best = -inf
  for r = 0 to n - 1
    sum += arr[r]
    if r >= k then sum -= arr[r - k]
    if r >= k - 1 then best = max(best, sum)
  return best`,
    },
  },
  twopointer: {
    key: 'twopointer',
    name: 'Two Pointers',
    shortName: '2-Ptr',
    category: 'Array Techniques',
    difficulty: 'Beginner',
    aliases: ['pair sum', 'left right pointer'],
    timeBest: 'O(1)',
    timeAvg: 'O(n)',
    timeWorst: 'O(n)',
    space: 'O(1)',
    stable: 'N/A',
    desc: 'Moves Left and Right pointers inward on a sorted array to find two elements that sum to the target in O(n).',
    analogy: 'Starting one finger at each end of a sorted price list and stepping inward depending on whether the sum is too small or too large.',
    useCases: ['Pair sum on sorted arrays', 'Container With Most Water', '3Sum inner scan'],
    relatedProblemIds: [
      { id: 'two-sum', note: 'Unsorted variant (HashMap)' },
      { id: 'three-sum', note: 'Uses sorted two pointers' },
      { id: 'container-most-water', note: 'Inward greedy pointers' },
    ],
    needsTarget: true,
    needsSortedNote: true,
    code: {
      javascript: `function twoPointerSum(arr, target) {
  let l = 0, r = arr.length - 1;
  while (l < r) {
    const sum = arr[l] + arr[r];
    if (sum === target) return [l, r];
    if (sum < target) l++;
    else r--;
  }
  return [-1, -1];
}`,
      python: `def two_pointer_sum(arr, target):
    l, r = 0, len(arr) - 1
    while l < r:
        s = arr[l] + arr[r]
        if s == target: return [l, r]
        if s < target: l += 1
        else: r -= 1
    return [-1, -1]`,
      java: `int[] twoPointerSum(int[] arr, int target) {
    int l = 0, r = arr.length - 1;
    while (l < r) {
        int s = arr[l] + arr[r];
        if (s == target) return new int[]{l, r};
        if (s < target) l++; else r--;
    }
    return new int[]{-1, -1};
}`,
      cpp: `pair<int,int> twoPointerSum(const vector<int>& a, int target) {
    int l = 0, r = (int)a.size() - 1;
    while (l < r) {
        int s = a[l] + a[r];
        if (s == target) return {l, r};
        if (s < target) l++; else r--;
    }
    return {-1, -1};
}`,
      c: `void twoPointerSum(int a[], int n, int target, int out[2]) {
    int l = 0, r = n - 1; out[0] = out[1] = -1;
    while (l < r) {
        int s = a[l] + a[r];
        if (s == target) { out[0] = l; out[1] = r; return; }
        if (s < target) l++; else r--;
    }
}`,
      pseudocode: `procedure twoPointerSum(sortedArr, target)
  l = 0, r = n - 1
  while l < r
    sum = arr[l] + arr[r]
    if sum == target then return [l, r]
    if sum < target then l++ else r--
  return [-1, -1]`,
    },
  },
  kadane: {
    key: 'kadane',
    name: "Kadane's Maximum Subarray",
    shortName: 'Kadane',
    category: 'Array Techniques',
    difficulty: 'Intermediate',
    aliases: ['maximum subarray', 'max subarray', 'dp subarray'],
    timeBest: 'O(n)',
    timeAvg: 'O(n)',
    timeWorst: 'O(n)',
    space: 'O(1)',
    stable: 'N/A',
    desc: 'Finds the contiguous subarray with the largest sum in one linear pass by deciding whether to extend or restart.',
    analogy: 'Dropping a losing streak immediately and starting fresh whenever past gains drag your total negative.',
    useCases: ['Stock profit maximization', 'Financial peak-return windows', '1D Dynamic Programming'],
    relatedProblemIds: [
      { id: 'maximum-subarray', note: 'Exact algorithm match' },
      { id: 'max-product-subarray', note: 'Multiplicative DP variant' },
    ],
    code: {
      javascript: `function maxSubArray(arr) {
  let cur = arr[0], best = arr[0];
  for (let i = 1; i < arr.length; i++) {
    cur = Math.max(arr[i], cur + arr[i]);
    best = Math.max(best, cur);
  }
  return best;
}`,
      python: `def max_sub_array(arr):
    cur = best = arr[0]
    for x in arr[1:]:
        cur = max(x, cur + x)
        best = max(best, cur)
    return best`,
      java: `int maxSubArray(int[] arr) {
    int cur = arr[0], best = arr[0];
    for (int i = 1; i < arr.length; i++) {
        cur = Math.max(arr[i], cur + arr[i]);
        best = Math.max(best, cur);
    }
    return best;
}`,
      cpp: `int maxSubArray(const vector<int>& arr) {
    int cur = arr[0], best = arr[0];
    for (int i = 1; i < (int)arr.size(); i++) {
        cur = max(arr[i], cur + arr[i]);
        best = max(best, cur);
    }
    return best;
}`,
      c: `int maxSubArray(int arr[], int n) {
    int cur = arr[0], best = arr[0];
    for (int i = 1; i < n; i++) {
        cur = (cur + arr[i] > arr[i]) ? cur + arr[i] : arr[i];
        if (cur > best) best = cur;
    }
    return best;
}`,
      pseudocode: `procedure maxSubArray(arr)
  cur = arr[0], best = arr[0]
  for i = 1 to n - 1
    cur = max(arr[i], cur + arr[i])
    best = max(best, cur)
  return best`,
    },
  },
  bfs: {
    key: 'bfs',
    name: 'Breadth First Search',
    shortName: 'BFS',
    category: 'Graphs',
    difficulty: 'Intermediate',
    aliases: ['bfs', 'level order', 'shortest unweighted', 'queue traversal'],
    timeBest: 'O(V + E)',
    timeAvg: 'O(V + E)',
    timeWorst: 'O(V + E)',
    space: 'O(V)',
    stable: 'N/A',
    desc: 'Explores vertices layer-by-layer from a starting node using a FIFO Queue, guaranteeing shortest paths in unweighted graphs.',
    analogy: 'Ripples spreading outward in a pond — every ring at distance d is visited before distance d + 1.',
    useCases: ['Unweighted shortest path', 'Social network degrees of separation', 'Level-order tree traversal'],
    relatedProblemIds: [
      { id: 'number-of-islands', note: 'Grid BFS/DFS flood fill' },
      { id: 'level-order-traversal', note: 'Tree BFS with queue' },
      { id: 'course-schedule', note: 'Topological BFS (Kahn)' },
    ],
    isGraph: true,
    code: {
      javascript: `function bfs(adj, start) {
  const queue = [start];
  const visited = new Set([start]);
  const order = [];
  while (queue.length > 0) {
    const u = queue.shift();
    order.push(u);
    for (const v of adj[u] || []) {
      if (!visited.has(v)) {
        visited.add(v);
        queue.push(v);
      }
    }
  }
  return order;
}`,
      python: `from collections import deque
def bfs(adj, start):
    queue = deque([start])
    visited = {start}
    order = []
    while queue:
        u = queue.popleft()
        order.append(u)
        for v in adj.get(u, []):
            if v not in visited:
                visited.add(v)
                queue.append(v)
    return order`,
      java: `List<String> bfs(Map<String, List<String>> adj, String start) {
    Queue<String> q = new ArrayDeque<>();
    Set<String> vis = new HashSet<>();
    List<String> order = new ArrayList<>();
    q.offer(start); vis.add(start);
    while (!q.isEmpty()) {
        String u = q.poll(); order.add(u);
        for (String v : adj.getOrDefault(u, List.of()))
            if (vis.add(v)) q.offer(v);
    }
    return order;
}`,
      cpp: `vector<string> bfs(unordered_map<string, vector<string>>& adj, string start) {
    queue<string> q; unordered_set<string> vis; vector<string> order;
    q.push(start); vis.insert(start);
    while (!q.empty()) {
        string u = q.front(); q.pop(); order.push_back(u);
        for (auto& v : adj[u]) if (vis.insert(v).second) q.push(v);
    }
    return order;
}`,
      c: `// BFS uses a circular FIFO queue and visited[] array
void bfs(int start, int n) {
    int q[100], front = 0, back = 0;
    visited[start] = 1; q[back++] = start;
    while (front < back) {
        int u = q[front++];
        for (each neighbor v of u)
            if (!visited[v]) { visited[v] = 1; q[back++] = v; }
    }
}`,
      pseudocode: `procedure BFS(adj, start)
  queue = [start], visited = {start}
  while queue is not empty
    u = queue.dequeue()
    for each neighbor v in adj[u]
      if v not in visited
        visited.add(v); queue.enqueue(v)`,
    },
  },
  dfs: {
    key: 'dfs',
    name: 'Depth First Search',
    shortName: 'DFS',
    category: 'Graphs',
    difficulty: 'Intermediate',
    aliases: ['dfs', 'stack traversal', 'backtrack graph'],
    timeBest: 'O(V + E)',
    timeAvg: 'O(V + E)',
    timeWorst: 'O(V + E)',
    space: 'O(V)',
    stable: 'N/A',
    desc: 'Explores as deeply as possible along each branch before backtracking using a LIFO Stack (or recursion).',
    analogy: 'Exploring a maze by following one corridor to its dead end before stepping back to try the next turn.',
    useCases: ['Cycle detection', 'Connected components', 'Topological ordering & backtracking'],
    relatedProblemIds: [
      { id: 'number-of-islands', note: 'Connected components DFS' },
      { id: 'validate-bst', note: 'Recursive DFS tree check' },
      { id: 'max-depth-binary-tree', note: 'DFS height calculation' },
    ],
    isGraph: true,
    code: {
      javascript: `function dfs(adj, start) {
  const stack = [start];
  const visited = new Set();
  const order = [];
  while (stack.length > 0) {
    const u = stack.pop();
    if (visited.has(u)) continue;
    visited.add(u);
    order.push(u);
    const nbrs = adj[u] || [];
    for (let i = nbrs.length - 1; i >= 0; i--) {
      if (!visited.has(nbrs[i])) stack.push(nbrs[i]);
    }
  }
  return order;
}`,
      python: `def dfs(adj, start):
    stack, visited, order = [start], set(), []
    while stack:
        u = stack.pop()
        if u in visited:
            continue
        visited.add(u)
        order.append(u)
        for v in reversed(adj.get(u, [])):
            if v not in visited:
                stack.append(v)
    return order`,
      java: `List<String> dfs(Map<String, List<String>> adj, String start) {
    Deque<String> st = new ArrayDeque<>();
    Set<String> vis = new HashSet<>();
    List<String> order = new ArrayList<>();
    st.push(start);
    while (!st.isEmpty()) {
        String u = st.pop();
        if (!vis.add(u)) continue;
        order.add(u);
        List<String> nbrs = adj.getOrDefault(u, List.of());
        for (int i = nbrs.size() - 1; i >= 0; i--)
            if (!vis.contains(nbrs.get(i))) st.push(nbrs.get(i));
    }
    return order;
}`,
      cpp: `vector<string> dfs(unordered_map<string, vector<string>>& adj, string start) {
    stack<string> st; unordered_set<string> vis; vector<string> order;
    st.push(start);
    while (!st.empty()) {
        string u = st.top(); st.pop();
        if (!vis.insert(u).second) continue;
        order.push_back(u);
        auto& nbrs = adj[u];
        for (int i = (int)nbrs.size() - 1; i >= 0; i--)
            if (!vis.count(nbrs[i])) st.push(nbrs[i]);
    }
    return order;
}`,
      c: `// Iterative DFS using an explicit stack[] and visited[] array
void dfs(int start) {
    int st[100], top = 0; st[top++] = start;
    while (top > 0) {
        int u = st[--top];
        if (visited[u]) continue;
        visited[u] = 1;
        for (each neighbor v of u in reverse)
            if (!visited[v]) st[top++] = v;
    }
}`,
      pseudocode: `procedure DFS(adj, start)
  stack = [start], visited = {}
  while stack is not empty
    u = stack.pop()
    if u in visited then continue
    visited.add(u)
    for each neighbor v in reverse(adj[u])
      if v not in visited then stack.push(v)`,
    },
  },
};

export const ALGO_KEYS = Object.keys(ALGO_CATALOG) as AlgoKey[];
export const ALGO_CATEGORIES = ['Sorting', 'Searching', 'Array Techniques', 'Graphs'] as const;
