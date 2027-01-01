import { ADVANCED_PROBLEMS } from './advancedProblems.js';
import { EXTRA_PROBLEMS } from './extraProblems.js';
import { MORE_PROBLEMS } from './moreProblems.js';
import { PHASE4_PROBLEMS } from './phase4Problems.js';
import { PHASE10_PROBLEMS } from './phase10Problems.js';
import type { Problem } from './types';

const CORE_PROBLEMS: Problem[] = [
  {
    id: 'two-sum',
    title: 'Two Sum',
    difficulty: 'Easy',
    category: 'Arrays & Hash Map',
    timeLimitMin: 30,
    prompt:
      'Given an array of integers nums and an integer target, return the indices of the two numbers such that they add up to target. You may assume that each input has exactly one solution, and you may not use the same element twice.',
    examples: [
      {
        input: 'nums = [2, 7, 11, 15], target = 9',
        output: '[0, 1]',
        explanation: 'nums[0] + nums[1] == 2 + 7 == 9.',
      },
      {
        input: 'nums = [3, 2, 4], target = 6',
        output: '[1, 2]',
      },
    ],
    constraints: [
      '2 <= nums.length <= 10^4',
      '-10^9 <= nums[i], target <= 10^9',
      'Exactly one valid answer exists.',
    ],
    hints: [
      'Can you avoid the O(n^2) nested loop by remembering previously seen numbers?',
      'For each number x, check whether (target - x) is already in a hash map.',
    ],
    entryFunction: 'twoSum',
    testCases: [
      { label: 'Basic pair', args: [[2, 7, 11, 15], 9], expected: [0, 1], compareMode: 'unordered_array' },
      { label: 'Middle pair', args: [[3, 2, 4], 6], expected: [1, 2], compareMode: 'unordered_array' },
      { label: 'Duplicates', args: [[3, 3], 6], expected: [0, 1], compareMode: 'unordered_array' },
      { label: 'Negatives', args: [[-1, -2, -3, -4, -5], -8], expected: [2, 4], compareMode: 'unordered_array' },
    ],
    starterCode: {
      javascript: `function twoSum(nums, target) {
  // Write your solution here (aim for O(n) time)
  
}

// Quick test cases (press Run Code to execute live!)
console.log("Test 1:", twoSum([2, 7, 11, 15], 9), "| expected: [0, 1]");
console.log("Test 2:", twoSum([3, 2, 4], 6), "| expected: [1, 2]");
`,
      java: `import java.util.*;

class Solution {
    public int[] twoSum(int[] nums, int target) {
        // Write your solution here (aim for O(n) time)
        return new int[0];
    }

    public static void main(String[] args) {
        Solution s = new Solution();
        System.out.println(Arrays.toString(s.twoSum(new int[]{2, 7, 11, 15}, 9)));
    }
}
`,
      python: `def two_sum(nums: list[int], target: int) -> list[int]:
    # Write your solution here (aim for O(n) time)
    return []


if __name__ == "__main__":
    print(two_sum([2, 7, 11, 15], 9))
    print(two_sum([3, 2, 4], 6))
`,
    },
    referenceSolution: {
      javascript: `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i++) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}
console.log("Test 1:", twoSum([2, 7, 11, 15], 9));
console.log("Test 2:", twoSum([3, 2, 4], 6));`,
      java: `public int[] twoSum(int[] nums, int target) {
    Map<Integer, Integer> seen = new HashMap<>();
    for (int i = 0; i < nums.length; i++) {
        int need = target - nums[i];
        if (seen.containsKey(need)) return new int[]{ seen.get(need), i };
        seen.put(nums[i], i);
    }
    return new int[0];
}`,
      python: `def two_sum(nums: list[int], target: int) -> list[int]:
    seen: dict[int, int] = {}
    for i, num in enumerate(nums):
        need = target - num
        if need in seen:
            return [seen[need], i]
        seen[num] = i
    return []`,
    },
  },
  {
    id: 'longest-unique-substring',
    title: 'Longest Substring Without Repeating Characters',
    difficulty: 'Medium',
    category: 'Sliding Window',
    timeLimitMin: 45,
    prompt:
      'Given a string s, find the length of the longest substring without duplicate characters. Explain both time and space complexity after coding your solution.',
    examples: [
      {
        input: 's = "abcabcbb"',
        output: '3',
        explanation: 'The answer is "abc", with length 3.',
      },
      {
        input: 's = "bbbbb"',
        output: '1',
      },
      {
        input: 's = "pwwkew"',
        output: '3',
        explanation: '"wke" is a substring of length 3 (not "pwke", which is a subsequence).',
      },
    ],
    constraints: [
      '0 <= s.length <= 5 * 10^4',
      's consists of English letters, digits, symbols, and spaces.',
    ],
    hints: [
      'Maintain a sliding window [left, right] with unique characters.',
      'Storing the last seen index lets you jump left directly past duplicates in O(1).',
    ],
    entryFunction: 'lengthOfLongestSubstring',
    testCases: [
      { label: 'Repeating pattern', args: ['abcabcbb'], expected: 3 },
      { label: 'All identical', args: ['bbbbb'], expected: 1 },
      { label: 'Overlap window', args: ['pwwkew'], expected: 3 },
      { label: 'Empty string', args: [''], expected: 0 },
      { label: 'Tricky jump-back', args: ['abba'], expected: 2 },
    ],
    starterCode: {
      javascript: `function lengthOfLongestSubstring(s) {
  // Write your sliding-window solution here
  
  return 0;
}

console.log("Test 1:", lengthOfLongestSubstring("abcabcbb"), "| expected: 3");
console.log("Test 2:", lengthOfLongestSubstring("pwwkew"), "| expected: 3");
console.log("Test 3:", lengthOfLongestSubstring(""), "| expected: 0");
`,
      java: `import java.util.*;

class Solution {
    public int lengthOfLongestSubstring(String s) {
        // Write your sliding-window solution here
        return 0;
    }

    public static void main(String[] args) {
        Solution sol = new Solution();
        System.out.println(sol.lengthOfLongestSubstring("abcabcbb"));
        System.out.println(sol.lengthOfLongestSubstring("pwwkew"));
    }
}
`,
      python: `def length_of_longest_substring(s: str) -> int:
    # Write your sliding-window solution here
    return 0


print(length_of_longest_substring("abcabcbb"))
print(length_of_longest_substring("pwwkew"))
`,
    },
    referenceSolution: {
      javascript: `function lengthOfLongestSubstring(s) {
  const lastSeen = new Map();
  let left = 0, best = 0;
  for (let right = 0; right < s.length; right++) {
    const ch = s[right];
    if (lastSeen.has(ch) && lastSeen.get(ch) >= left) {
      left = lastSeen.get(ch) + 1;
    }
    lastSeen.set(ch, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}`,
      java: `public int lengthOfLongestSubstring(String s) {
    Map<Character, Integer> lastSeen = new HashMap<>();
    int left = 0, best = 0;
    for (int right = 0; right < s.length(); right++) {
        char c = s.charAt(right);
        if (lastSeen.containsKey(c) && lastSeen.get(c) >= left) {
            left = lastSeen.get(c) + 1;
        }
        lastSeen.put(c, right);
        best = Math.max(best, right - left + 1);
    }
    return best;
}`,
      python: `def length_of_longest_substring(s: str) -> int:
    last_seen: dict[str, int] = {}
    left = best = 0
    for right, ch in enumerate(s):
        if ch in last_seen and last_seen[ch] >= left:
            left = last_seen[ch] + 1
        last_seen[ch] = right
        best = max(best, right - left + 1)
    return best`,
    },
  },
  {
    id: 'valid-parentheses',
    title: 'Valid Parentheses',
    difficulty: 'Easy',
    category: 'Stack',
    timeLimitMin: 30,
    prompt:
      "Given a string s containing only '(', ')', '{', '}', '[', and ']', determine if the input string is valid. An input string is valid if open brackets are closed by the same type and in the correct order.",
    examples: [
      { input: 's = "()[]{}"', output: 'true' },
      { input: 's = "(]"', output: 'false' },
      { input: 's = "{[]}"', output: 'true' },
    ],
    constraints: ['1 <= s.length <= 10^4', 's consists only of bracket characters.'],
    hints: [
      'A stack mirrors LIFO nesting naturally.',
      'Push expected closing brackets or map each closing bracket to its opening pair.',
    ],
    entryFunction: 'isValid',
    testCases: [
      { label: 'Sequential pairs', args: ['()[]{}'], expected: true },
      { label: 'Nested pairs', args: ['{[]}'], expected: true },
      { label: 'Mismatched pair', args: ['(]'], expected: false },
      { label: 'Wrong order', args: ['([)]'], expected: false },
      { label: 'Single open', args: ['('], expected: false },
    ],
    starterCode: {
      javascript: `function isValid(s) {
  // Write your stack solution here
  
  return false;
}

console.log("Test 1:", isValid("()[]{}"), "| expected: true");
console.log("Test 2:", isValid("{[]}"), "| expected: true");
console.log("Test 3:", isValid("(]"), "| expected: false");
`,
      java: `import java.util.*;

class Solution {
    public boolean isValid(String s) {
        Deque<Character> stack = new ArrayDeque<>();
        // Write your stack validation here
        return stack.isEmpty();
    }

    public static void main(String[] args) {
        Solution sol = new Solution();
        System.out.println(sol.isValid("()[]{}"));
        System.out.println(sol.isValid("(]"));
    }
}
`,
      python: `def is_valid(s: str) -> bool:
    stack: list[str] = []
    # Write your stack validation here
    return len(stack) == 0


print(is_valid("()[]{}"))
print(is_valid("(]"))
`,
    },
    referenceSolution: {
      javascript: `function isValid(s) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const ch of s) {
    if (ch in pairs) {
      if (stack.pop() !== pairs[ch]) return false;
    } else stack.push(ch);
  }
  return stack.length === 0;
}`,
      java: `public boolean isValid(String s) {
    Deque<Character> stack = new ArrayDeque<>();
    for (char c : s.toCharArray()) {
        if (c == '(') stack.push(')');
        else if (c == '[') stack.push(']');
        else if (c == '{') stack.push('}');
        else if (stack.isEmpty() || stack.pop() != c) return false;
    }
    return stack.isEmpty();
}`,
      python: `def is_valid(s: str) -> bool:
    pairs = {")": "(", "]": "[", "}": "{"}
    stack: list[str] = []
    for ch in s:
        if ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
        else:
            stack.append(ch)
    return not stack`,
    },
  },
  {
    id: 'lru-cache',
    title: 'Design LRU Cache',
    difficulty: 'Medium',
    category: 'System Design & Data Structures',
    timeLimitMin: 45,
    prompt:
      'Design a data structure that follows the Least Recently Used (LRU) cache constraint. Implement get(key) and put(key, value) so both run in O(1) average time complexity.',
    examples: [
      {
        input: 'capacity=2; put(1,1), put(2,2), get(1), put(3,3), get(2)',
        output: '1, -1',
        explanation: 'Key 2 is evicted when key 3 is inserted because key 1 was accessed more recently.',
      },
    ],
    constraints: [
      '1 <= capacity <= 3000',
      '0 <= key <= 10^4, 0 <= value <= 10^5',
      'Up to 2 * 10^5 calls to get and put.',
    ],
    hints: [
      'Combine a hash map for O(1) lookup with a doubly linked list for O(1) eviction/promotion.',
      'JavaScript Map preserves insertion order; Java has LinkedHashMap; Python has OrderedDict.',
    ],
    entryFunction: 'LRUCache',
    testCases: [
      {
        label: 'Evict oldest (cap 2)',
        args: [2, [['put', 1, 1], ['put', 2, 2], ['get', 1], ['put', 3, 3], ['get', 2], ['get', 3]]],
        expected: [null, null, 1, null, -1, 3],
      },
      {
        label: 'Update refreshes recency',
        args: [2, [['put', 1, 1], ['put', 2, 2], ['put', 1, 10], ['put', 3, 3], ['get', 1], ['get', 2]]],
        expected: [null, null, null, null, 10, -1],
      },
      {
        label: 'Capacity 1 eviction',
        args: [1, [['put', 5, 9], ['get', 5], ['put', 6, 4], ['get', 5], ['get', 6]]],
        expected: [null, 9, null, -1, 4],
      },
    ],
    starterCode: {
      javascript: `class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    // Initialize your cache storage
  }

  get(key) {
    return -1;
  }

  put(key, value) {
    
  }
}

const cache = new LRUCache(2);
cache.put(1, 1);
cache.put(2, 2);
console.log("get(1):", cache.get(1), "| expected: 1");
cache.put(3, 3);
console.log("get(2):", cache.get(2), "| expected: -1");
`,
      java: `import java.util.*;

class LRUCache {
    public LRUCache(int capacity) {
        // Initialize O(1) cache structure
    }

    public int get(int key) {
        return -1;
    }

    public void put(int key, int value) {
        
    }
}
`,
      python: `class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity

    def get(self, key: int) -> int:
        return -1

    def put(self, key: int, value: int) -> None:
        pass
`,
    },
    referenceSolution: {
      javascript: `class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.map = new Map();
  }
  get(key) {
    if (!this.map.has(key)) return -1;
    const val = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }
  put(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) {
      this.map.delete(this.map.keys().next().value);
    }
  }
}`,
      java: `class LRUCache extends LinkedHashMap<Integer, Integer> {
    private final int capacity;
    public LRUCache(int capacity) {
        super(capacity, 0.75f, true);
        this.capacity = capacity;
    }
    public int get(int key) { return super.getOrDefault(key, -1); }
    protected boolean removeEldestEntry(Map.Entry<Integer, Integer> eldest) {
        return size() > capacity;
    }
}`,
      python: `from collections import OrderedDict
class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.cache = OrderedDict()
    def get(self, key: int) -> int:
        if key not in self.cache: return -1
        self.cache.move_to_end(key)
        return self.cache[key]
    def put(self, key: int, value: int) -> None:
        if key in self.cache: self.cache.move_to_end(key)
        self.cache[key] = value
        if len(self.cache) > self.capacity:
            self.cache.popitem(last=False)`,
    },
  },
  {
    id: 'number-of-islands',
    title: 'Number of Islands',
    difficulty: 'Medium',
    category: 'Graphs (DFS / BFS)',
    timeLimitMin: 45,
    prompt:
      "Given an m x n 2D binary grid representing a map of '1's (land) and '0's (water), return the number of islands. An island is surrounded by water and formed by connecting adjacent lands horizontally or vertically.",
    examples: [
      {
        input: 'grid = [["1","1","0"],["1","0","0"],["0","0","1"]]',
        output: '2',
      },
    ],
    constraints: ['1 <= m, n <= 300', "grid[i][j] is '0' or '1'."],
    hints: [
      'Iterate every cell; when you hit unvisited land, increment count and flood-fill its neighbors.',
      'Compare recursive DFS stack depth vs iterative BFS queue on worst-case all-land grids.',
    ],
    entryFunction: 'numIslands',
    testCases: [
      {
        label: 'Two islands',
        args: [[['1', '1', '0', '0'], ['1', '0', '0', '1'], ['0', '0', '1', '1']]],
        expected: 2,
      },
      {
        label: 'Three diagonal',
        args: [[['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']]],
        expected: 3,
      },
      {
        label: 'All water',
        args: [[['0', '0'], ['0', '0']]],
        expected: 0,
      },
      {
        label: 'Single island',
        args: [[['1', '1'], ['1', '1']]],
        expected: 1,
      },
    ],
    starterCode: {
      javascript: `function numIslands(grid) {
  // Implement DFS or BFS flood-fill
  return 0;
}

console.log(
  "Test 1:",
  numIslands([
    ["1", "1", "0", "0"],
    ["1", "0", "0", "1"],
    ["0", "0", "1", "1"],
  ]),
  "| expected: 2"
);
`,
      java: `class Solution {
    public int numIslands(char[][] grid) {
        // Iterate grid and DFS/BFS each unvisited '1'
        return 0;
    }
}
`,
      python: `def num_islands(grid: list[list[str]]) -> int:
    # DFS or BFS to mark connected land cells
    return 0
`,
    },
    referenceSolution: {
      javascript: `function numIslands(grid) {
  if (!grid.length) return 0;
  const rows = grid.length, cols = grid[0].length;
  let count = 0;
  const dfs = (r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols || grid[r][c] !== "1") return;
    grid[r][c] = "0";
    dfs(r + 1, c); dfs(r - 1, c); dfs(r, c + 1); dfs(r, c - 1);
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (grid[r][c] === "1") { count++; dfs(r, c); }
  return count;
}`,
      java: `public int numIslands(char[][] grid) {
    int count = 0;
    for (int r = 0; r < grid.length; r++)
        for (int c = 0; c < grid[0].length; c++)
            if (grid[r][c] == '1') { count++; dfs(grid, r, c); }
    return count;
}
void dfs(char[][] g, int r, int c) {
    if (r < 0 || c < 0 || r >= g.length || c >= g[0].length || g[r][c] != '1') return;
    g[r][c] = '0';
    dfs(g, r + 1, c); dfs(g, r - 1, c); dfs(g, r, c + 1); dfs(g, r, c - 1);
}`,
      python: `def num_islands(grid: list[list[str]]) -> int:
    if not grid: return 0
    rows, cols, count = len(grid), len(grid[0]), 0
    def dfs(r, c):
        if r < 0 or c < 0 or r >= rows or c >= cols or grid[r][c] != "1": return
        grid[r][c] = "0"
        dfs(r+1, c); dfs(r-1, c); dfs(r, c+1); dfs(r, c-1)
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "1":
                count += 1
                dfs(r, c)
    return count`,
    },
  },
  {
    id: 'merge-k-sorted',
    title: 'Merge K Sorted Arrays',
    difficulty: 'Hard',
    category: 'Heap / Divide & Conquer',
    timeLimitMin: 50,
    prompt:
      'You are given k sorted arrays of integers. Merge all of them into a single sorted array and return it. Discuss how your solution scales when k is large compared to the total number of elements N.',
    examples: [
      {
        input: 'lists = [[1, 4, 5], [1, 3, 4], [2, 6]]',
        output: '[1, 1, 2, 3, 4, 4, 5, 6]',
      },
    ],
    constraints: ['0 <= k <= 10^4', 'Total elements N <= 10^5'],
    hints: [
      'A min-heap storing (value, listIdx, elemIdx) yields O(N log k).',
      'Divide-and-conquer pairwise merging also runs in O(N log k) with O(1) extra heap structure.',
    ],
    entryFunction: 'mergeKArrays',
    testCases: [
      {
        label: 'Three sorted arrays',
        args: [[[1, 4, 5], [1, 3, 4], [2, 6]]],
        expected: [1, 1, 2, 3, 4, 4, 5, 6],
      },
      {
        label: 'Contains empty list',
        args: [[[], [2, 5], [1]]],
        expected: [1, 2, 5],
      },
      {
        label: 'Empty input',
        args: [[]],
        expected: [],
      },
    ],
    starterCode: {
      javascript: `function mergeKArrays(lists) {
  // Aim for O(N log k) time
  return [];
}

console.log(
  "Test 1:",
  mergeKArrays([[1, 4, 5], [1, 3, 4], [2, 6]]),
  "| expected: [1,1,2,3,4,4,5,6]"
);
`,
      java: `import java.util.*;

class Solution {
    public List<Integer> mergeKArrays(int[][] lists) {
        // Use PriorityQueue<int[]> for O(N log k)
        return new ArrayList<>();
    }
}
`,
      python: `import heapq

def merge_k_arrays(lists: list[list[int]]) -> list[int]:
    # Push (val, list_idx, elem_idx) onto min-heap
    return []
`,
    },
    referenceSolution: {
      javascript: `function mergeKArrays(lists) {
  if (!lists.length) return [];
  const mergeTwo = (a, b) => {
    const out = []; let i = 0, j = 0;
    while (i < a.length && j < b.length)
      out.push(a[i] <= b[j] ? a[i++] : b[j++]);
    return out.concat(a.slice(i), b.slice(j));
  };
  let cur = lists;
  while (cur.length > 1) {
    const next = [];
    for (let i = 0; i < cur.length; i += 2)
      next.push(i + 1 < cur.length ? mergeTwo(cur[i], cur[i + 1]) : cur[i]);
    cur = next;
  }
  return cur[0];
}`,
      java: `public List<Integer> mergeKArrays(int[][] lists) {
    PriorityQueue<int[]> pq = new PriorityQueue<>(Comparator.comparingInt(a -> a[0]));
    for (int i = 0; i < lists.length; i++)
        if (lists[i].length > 0) pq.offer(new int[]{ lists[i][0], i, 0 });
    List<Integer> res = new ArrayList<>();
    while (!pq.isEmpty()) {
        int[] cur = pq.poll();
        res.add(cur[0]);
        if (cur[2] + 1 < lists[cur[1]].length)
            pq.offer(new int[]{ lists[cur[1]][cur[2] + 1], cur[1], cur[2] + 1 });
    }
    return res;
}`,
      python: `def merge_k_arrays(lists: list[list[int]]) -> list[int]:
    pq = []
    for i, arr in enumerate(lists):
        if arr: heapq.heappush(pq, (arr[0], i, 0))
    out = []
    while pq:
        val, li, ei = heapq.heappop(pq)
        out.append(val)
        if ei + 1 < len(lists[li]):
            heapq.heappush(pq, (lists[li][ei + 1], li, ei + 1))
    return out`,
    },
  },
];

export const PROBLEM_BANK: Problem[] = [
  ...CORE_PROBLEMS,
  ...EXTRA_PROBLEMS,
  ...MORE_PROBLEMS,
  ...ADVANCED_PROBLEMS,
  ...PHASE4_PROBLEMS,
  ...PHASE10_PROBLEMS,
];

export function findProblem(id: string): Problem {
  return PROBLEM_BANK.find((p) => p.id === id) ?? PROBLEM_BANK[0];
}
