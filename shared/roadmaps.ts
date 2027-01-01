export type RoadmapItemKind = 'problem' | 'sql' | 'quiz' | 'visualizer' | 'ai-interview' | 'guide';

export interface RoadmapItem {
  id: string;
  label: string;
  kind: RoadmapItemKind;
  problemId?: string;
  revisionNote: string;
}

export interface RoadmapTrack {
  id: string;
  title: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced' | 'Placement';
  estWeeks: number;
  prerequisites: string[];
  summary: string;
  milestone: string;
  items: RoadmapItem[];
}

export const LEARNING_ROADMAPS: RoadmapTrack[] = [
  {
    id: 'beginner-dsa',
    title: 'Beginner DSA',
    level: 'Beginner',
    estWeeks: 3,
    prerequisites: ['Basic loops, functions & arrays in any language'],
    summary: 'Master foundational patterns: hashing, two pointers, stacks, binary search, and simple recursion.',
    milestone: 'Solve 10 Easy problems with < 25m average time and explain O(n) vs O(n²).',
    items: [
      { id: 'bd-1', label: 'Two Sum', kind: 'problem', problemId: 'two-sum', revisionNote: 'Day 1, 3, 7 — Hash map complement lookup' },
      { id: 'bd-2', label: 'Contains Duplicate', kind: 'problem', problemId: 'contains-duplicate', revisionNote: 'Set membership trade-offs' },
      { id: 'bd-3', label: 'Valid Anagram', kind: 'problem', problemId: 'valid-anagram', revisionNote: 'Frequency counting array vs map' },
      { id: 'bd-4', label: 'Valid Palindrome', kind: 'problem', problemId: 'valid-palindrome', revisionNote: 'Two pointers from both ends' },
      { id: 'bd-5', label: 'Move Zeroes', kind: 'problem', problemId: 'move-zeroes', revisionNote: 'In-place read/write pointer' },
      { id: 'bd-6', label: 'Best Time to Buy and Sell Stock', kind: 'problem', problemId: 'best-time-stock', revisionNote: 'Track running min price' },
      { id: 'bd-7', label: 'Valid Parentheses', kind: 'problem', problemId: 'valid-parentheses', revisionNote: 'Classic LIFO stack matching' },
      { id: 'bd-8', label: 'Binary Search', kind: 'problem', problemId: 'binary-search', revisionNote: 'Watch mid overflow & loop invariant' },
      { id: 'bd-9', label: 'Reverse Linked List', kind: 'problem', problemId: 'reverse-linked-list', revisionNote: 'Iterative 3-pointer rewiring' },
      { id: 'bd-10', label: 'Climbing Stairs', kind: 'problem', problemId: 'climbing-stairs', revisionNote: 'Intro to 1D DP / Fibonacci' },
      { id: 'bd-11', label: 'Visualize Core Sorting & Search', kind: 'visualizer', revisionNote: 'Step through Binary Search & Quick Sort' },
    ],
  },
  {
    id: 'intermediate-dsa',
    title: 'Intermediate DSA',
    level: 'Intermediate',
    estWeeks: 5,
    prerequisites: ['Beginner DSA', 'Time & space complexity basics'],
    summary: 'Level up with sliding windows, prefix sums, intervals, linked lists, trees, graphs, and 1D/2D DP.',
    milestone: 'Complete a timed 2-question Medium round in under 60 minutes.',
    items: [
      { id: 'id-1', label: 'Longest Substring Without Repeating Characters', kind: 'problem', problemId: 'longest-unique-substring', revisionNote: 'Variable sliding window + last-seen map' },
      { id: 'id-2', label: 'Group Anagrams', kind: 'problem', problemId: 'group-anagrams', revisionNote: 'Canonical key grouping' },
      { id: 'id-3', label: 'Product of Array Except Self', kind: 'problem', problemId: 'product-except-self', revisionNote: 'Prefix & suffix passes without division' },
      { id: 'id-4', label: '3Sum', kind: 'problem', problemId: 'three-sum', revisionNote: 'Sort + deduplicated two pointers' },
      { id: 'id-5', label: 'Container With Most Water', kind: 'problem', problemId: 'container-most-water', revisionNote: 'Greedy pointer shrinking' },
      { id: 'id-6', label: 'Subarray Sum Equals K', kind: 'problem', problemId: 'subarray-sum-k', revisionNote: 'Prefix sum frequency map' },
      { id: 'id-7', label: 'Merge Intervals', kind: 'problem', problemId: 'merge-intervals', revisionNote: 'Sort by start time, merge overlaps' },
      { id: 'id-8', label: 'Search in Rotated Sorted Array', kind: 'problem', problemId: 'rotated-array-search', revisionNote: 'Identify sorted half each step' },
      { id: 'id-9', label: 'Daily Temperatures', kind: 'problem', problemId: 'daily-temperatures', revisionNote: 'Monotonic decreasing stack' },
      { id: 'id-10', label: 'Number of Islands', kind: 'problem', problemId: 'number-of-islands', revisionNote: 'Grid DFS/BFS flood fill' },
      { id: 'id-11', label: 'Validate Binary Search Tree', kind: 'problem', problemId: 'validate-bst', revisionNote: 'Range bounds (min, max) recursion' },
      { id: 'id-12', label: 'Coin Change', kind: 'problem', problemId: 'coin-change', revisionNote: 'Unbounded knapsack bottom-up DP' },
    ],
  },
  {
    id: 'advanced-dsa',
    title: 'Advanced DSA',
    level: 'Advanced',
    estWeeks: 5,
    prerequisites: ['Intermediate DSA', 'Recursion, trees & DP fluency'],
    summary: 'Tackle Hard interview patterns: heaps, topological sort, backtracking, monotonic stacks, and 2D DP.',
    milestone: 'Solve 3 Hard problems cleanly with complexity proof & edge-case tests.',
    items: [
      { id: 'ad-1', label: 'Merge K Sorted Arrays', kind: 'problem', problemId: 'merge-k-sorted', revisionNote: 'Min-heap / divide-and-conquer k-way merge' },
      { id: 'ad-2', label: 'Trapping Rain Water', kind: 'problem', problemId: 'trapping-rain-water', revisionNote: 'O(1) space two-pointer max bounds' },
      { id: 'ad-3', label: 'Minimum Window Substring', kind: 'problem', problemId: 'min-window-substring', revisionNote: 'Shrink-while-valid sliding window' },
      { id: 'ad-4', label: 'Edit Distance (Levenshtein)', kind: 'problem', problemId: 'edit-distance', revisionNote: 'Classic 2D DP table transitions' },
      { id: 'ad-5', label: 'Course Schedule', kind: 'problem', problemId: 'course-schedule', revisionNote: 'Kahn topological sort / cycle detection' },
      { id: 'ad-6', label: 'Longest Increasing Subsequence', kind: 'problem', problemId: 'longest-increasing-subsequence', revisionNote: 'DP vs patience sorting binary search' },
      { id: 'ad-7', label: 'Decode Ways', kind: 'problem', problemId: 'decode-ways', revisionNote: '1-digit & 2-digit DP transitions' },
      { id: 'ad-8', label: 'Combination Sum (Count Ways)', kind: 'problem', problemId: 'combination-sum', revisionNote: 'Backtracking with pruning' },
      { id: 'ad-9', label: 'Design LRU Cache', kind: 'problem', problemId: 'lru-cache', revisionNote: 'HashMap + Doubly Linked List O(1)' },
    ],
  },
  {
    id: 'java-placement',
    title: 'Java Placement Preparation',
    level: 'Placement',
    estWeeks: 4,
    prerequisites: ['Core Java syntax & OOP basics'],
    summary: 'Core placement problems suited for Java Collections (HashMap, ArrayDeque, PriorityQueue), strings, and OOP.',
    milestone: 'Revise Collections Framework, equals/hashCode contract & solve core DSA.',
    items: [
      { id: 'jv-1', label: 'Two Sum (HashMap)', kind: 'problem', problemId: 'two-sum', revisionNote: 'Practice Map.containsKey & get' },
      { id: 'jv-2', label: 'Valid Parentheses (ArrayDeque)', kind: 'problem', problemId: 'valid-parentheses', revisionNote: 'Prefer ArrayDeque over legacy Stack' },
      { id: 'jv-3', label: 'Top K Frequent Elements (PriorityQueue)', kind: 'problem', problemId: 'top-k-frequent', revisionNote: 'Custom Comparator min-heap' },
      { id: 'jv-4', label: 'Kth Largest Element in an Array', kind: 'problem', problemId: 'kth-largest-element', revisionNote: 'Size-k heap vs quickselect' },
      { id: 'jv-5', label: 'Longest Common Prefix', kind: 'problem', problemId: 'longest-common-prefix', revisionNote: 'StringBuilder & prefix shrinking' },
      { id: 'jv-6', label: 'Merge Two Sorted Lists', kind: 'problem', problemId: 'merge-two-sorted-lists', revisionNote: 'Dummy head node pattern' },
      { id: 'jv-7', label: 'Non-overlapping Intervals', kind: 'problem', problemId: 'non-overlapping-intervals', revisionNote: 'Arrays.sort lambda comparator' },
      { id: 'jv-8', label: 'Review Java & CS MCQs', kind: 'quiz', revisionNote: 'Test OOP, exceptions & memory concepts' },
    ],
  },
  {
    id: 'python-placement',
    title: 'Python Placement Preparation',
    level: 'Placement',
    estWeeks: 4,
    prerequisites: ['Python lists, dicts, sets & slicing'],
    summary: 'Build speed using Pythonic idioms (Counter, deque, heapq, comprehensions) with live Pyodide grading.',
    milestone: 'Pass 8 core problems using Python 3 with automated test verification.',
    items: [
      { id: 'py-1', label: 'Group Anagrams (defaultdict)', kind: 'problem', problemId: 'group-anagrams', revisionNote: 'Tuple counts as hashable dict keys' },
      { id: 'py-2', label: 'Longest Substring Without Repeating Characters', kind: 'problem', problemId: 'longest-unique-substring', revisionNote: 'O(n) sliding window dict' },
      { id: 'py-3', label: 'Binary Tree Level Order Traversal (deque)', kind: 'problem', problemId: 'level-order-traversal', revisionNote: 'collections.deque BFS' },
      { id: 'py-4', label: 'Subsets (Power Set)', kind: 'problem', problemId: 'subsets-power-set', revisionNote: 'Backtracking copy/slice safety' },
      { id: 'py-5', label: 'Generate Parentheses', kind: 'problem', problemId: 'generate-parentheses', revisionNote: 'Recursive state pruning' },
      { id: 'py-6', label: 'Spiral Matrix', kind: 'problem', problemId: 'spiral-matrix', revisionNote: 'Boundary pointers top/bottom/left/right' },
      { id: 'py-7', label: 'Rotate Image (90° Clockwise)', kind: 'problem', problemId: 'rotate-matrix', revisionNote: 'Transpose + reverse rows' },
      { id: 'py-8', label: 'House Robber', kind: 'problem', problemId: 'house-robber', revisionNote: 'Rolling two-variable DP' },
    ],
  },
  {
    id: 'js-interview',
    title: 'JavaScript Interview Preparation',
    level: 'Placement',
    estWeeks: 4,
    prerequisites: ['ES6+, closures, Map/Set & async basics'],
    summary: 'Master JS algorithmic fluency, clean array/string manipulation, and live frontend/backend mock interviews.',
    milestone: 'Achieve 100% pass rate on JS DSA core + complete 1 AI mock interview.',
    items: [
      { id: 'js-1', label: 'Two Sum (Map)', kind: 'problem', problemId: 'two-sum', revisionNote: 'Prefer Map over plain object keys' },
      { id: 'js-2', label: 'Roman to Integer', kind: 'problem', problemId: 'roman-to-integer', revisionNote: 'Single pass lookahead comparison' },
      { id: 'js-3', label: 'Maximum Subarray (Kadane)', kind: 'problem', problemId: 'maximum-subarray', revisionNote: 'Reset running sum when negative' },
      { id: 'js-4', label: 'Longest Palindromic Substring', kind: 'problem', problemId: 'longest-palindromic-substring', revisionNote: 'Expand around center' },
      { id: 'js-5', label: 'Jump Game', kind: 'problem', problemId: 'jump-game', revisionNote: 'Greedy farthest reachable index' },
      { id: 'js-6', label: 'Unique Paths', kind: 'problem', problemId: 'unique-paths', revisionNote: '1D space-optimized DP grid' },
      { id: 'js-7', label: 'Maximum Product Subarray', kind: 'problem', problemId: 'max-product-subarray', revisionNote: 'Track both min & max products' },
      { id: 'js-8', label: 'Mock Technical Interview with AI', kind: 'ai-interview', revisionNote: 'Explain trade-offs aloud clearly' },
    ],
  },
  {
    id: 'sql-dbms',
    title: 'SQL and DBMS',
    level: 'Placement',
    estWeeks: 2,
    prerequisites: ['Basic relational table concepts'],
    summary: 'Hands-on JOINs, GROUP BY, HAVING, subqueries, window queries, normalization, and ACID transactions.',
    milestone: 'Pass all 8 in-browser SQLite lab challenges + DBMS MCQs.',
    items: [
      { id: 'sq-1', label: 'Complete SQL Lab Challenges (20 Queries)', kind: 'sql', revisionNote: 'Focus on LEFT JOIN, GROUP BY, subqueries & window functions' },
      { id: 'sq-2', label: 'Normalization (1NF, 2NF, 3NF, BCNF)', kind: 'guide', revisionNote: 'Identify partial & transitive dependencies' },
      { id: 'sq-3', label: 'ACID Properties & Isolation Levels', kind: 'guide', revisionNote: 'Dirty, non-repeatable & phantom reads' },
      { id: 'sq-4', label: 'Indexing (B-Tree vs Hash) & Query Plans', kind: 'guide', revisionNote: 'Composite index leftmost-prefix rule' },
      { id: 'sq-5', label: 'SQL & DBMS Quiz Practice', kind: 'quiz', revisionNote: 'Aim for >= 85% accuracy' },
    ],
  },
  {
    id: 'operating-systems',
    title: 'Operating Systems',
    level: 'Placement',
    estWeeks: 2,
    prerequisites: ['Basic computer architecture'],
    summary: 'High-yield OS interview concepts: scheduling, deadlocks, synchronization, virtual memory, and paging.',
    milestone: 'Score >= 85% on OS placement quiz questions without hints.',
    items: [
      { id: 'os-1', label: 'Processes vs Threads & Context Switching', kind: 'guide', revisionNote: 'Shared heap vs private stack & registers' },
      { id: 'os-2', label: 'CPU Scheduling Algorithms', kind: 'guide', revisionNote: 'FCFS, SJF, Round Robin, starvation & aging' },
      { id: 'os-3', label: 'Mutex, Semaphores & Producer-Consumer', kind: 'guide', revisionNote: 'Race conditions & critical sections' },
      { id: 'os-4', label: 'Deadlocks & Banker Algorithm', kind: 'guide', revisionNote: '4 Coffman conditions & prevention' },
      { id: 'os-5', label: 'Virtual Memory, Paging & Thrashing', kind: 'guide', revisionNote: 'TLB hit ratio & page replacement (LRU)' },
      { id: 'os-6', label: 'OS Quiz Verification', kind: 'quiz', revisionNote: 'Review every incorrect answer' },
    ],
  },
  {
    id: 'computer-networks',
    title: 'Computer Networks',
    level: 'Placement',
    estWeeks: 2,
    prerequisites: ['Basic client-server concepts'],
    summary: 'OSI/TCP-IP stack, TCP handshake, HTTP/HTTPS/TLS, DNS resolution, subnetting, and WebSockets.',
    milestone: 'Explain end-to-end "What happens when you type a URL" fluently.',
    items: [
      { id: 'cn-1', label: 'OSI vs TCP/IP Layers', kind: 'guide', revisionNote: 'Know protocols & units at each layer' },
      { id: 'cn-2', label: 'TCP 3-Way Handshake vs UDP', kind: 'guide', revisionNote: 'Flow control, congestion & reliability' },
      { id: 'cn-3', label: 'HTTP/1.1, HTTP/2, HTTPS & TLS Handshake', kind: 'guide', revisionNote: 'Statelessness, cookies, CORS & caching' },
      { id: 'cn-4', label: 'DNS Resolution & CDN Basics', kind: 'guide', revisionNote: 'Recursive vs iterative lookup & TTL' },
      { id: 'cn-5', label: 'Computer Networks Quiz Practice', kind: 'quiz', revisionNote: 'Test status codes, ports & subnet basics' },
    ],
  },
  {
    id: 'system-design',
    title: 'System Design',
    level: 'Advanced',
    estWeeks: 3,
    prerequisites: ['Intermediate DSA', 'SQL & Networking basics'],
    summary: 'Scalability fundamentals, caching, queues, rate limiting, and classic coding-design questions.',
    milestone: 'Design LRU Cache cleanly in code and walk through one AI architecture mock.',
    items: [
      { id: 'sd-1', label: 'Design LRU Cache (Code Implementation)', kind: 'problem', problemId: 'lru-cache', revisionNote: 'O(1) get & put with eviction' },
      { id: 'sd-2', label: 'Load Balancing & Horizontal Scaling', kind: 'guide', revisionNote: 'L4 vs L7, health checks, sticky sessions' },
      { id: 'sd-3', label: 'Caching Strategies (Write-Through vs Aside)', kind: 'guide', revisionNote: 'Cache invalidation, TTL & stampede' },
      { id: 'sd-4', label: 'Sharding, Replication & CAP Theorem', kind: 'guide', revisionNote: 'Consistent hashing & leader-follower lag' },
      { id: 'sd-5', label: 'Practice Architecture Discussion with AI', kind: 'ai-interview', revisionNote: 'State requirements, estimates & bottlenecks' },
    ],
  },
  {
    id: 'aptitude-prep',
    title: 'Aptitude Preparation',
    level: 'Beginner',
    estWeeks: 2,
    prerequisites: ['High-school algebra & probability'],
    summary: 'Quantitative aptitude, logical reasoning, puzzles, and bit/math coding warmups for screening tests.',
    milestone: 'Complete timed Quiz sessions consistently under target time.',
    items: [
      { id: 'ap-1', label: 'Missing Number (Math / XOR)', kind: 'problem', problemId: 'missing-number', revisionNote: 'Gauss sum formula vs XOR cancellation' },
      { id: 'ap-2', label: 'Single Number (Bit Manipulation)', kind: 'problem', problemId: 'single-number', revisionNote: 'a ^ a = 0, a ^ 0 = a' },
      { id: 'ap-3', label: 'Majority Element (Boyer-Moore)', kind: 'problem', problemId: 'majority-element', revisionNote: 'O(n) time, O(1) space voting' },
      { id: 'ap-4', label: 'Timed CS & Aptitude MCQ Quiz', kind: 'quiz', revisionNote: 'Practice pacing & eliminate wrong choices' },
    ],
  },
];
