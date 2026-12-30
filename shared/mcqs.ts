export type McqTopic =
  | 'DSA'
  | 'DBMS & SQL'
  | 'Operating Systems'
  | 'Computer Networks'
  | 'OOP'
  | 'Java & Python';

export interface McqQuestion {
  id: string;
  topic: McqTopic;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export const MCQ_BANK: McqQuestion[] = [
  {
    id: 'dsa-1',
    topic: 'DSA',
    difficulty: 'Easy',
    question: 'What is the average time complexity of searching for a key in a well-sized HashMap?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 0,
    explanation: 'With a good hash function and low load factor, bucket lookup runs in constant O(1) expected time.',
  },
  {
    id: 'dsa-2',
    topic: 'DSA',
    difficulty: 'Medium',
    question: 'Which sorting algorithm guarantees O(n log n) worst-case time complexity AND is stable?',
    options: ['Quick Sort', 'Heap Sort', 'Merge Sort', 'Selection Sort'],
    correctIndex: 2,
    explanation: 'Merge Sort always runs in O(n log n) time and preserves the relative order of equal elements.',
  },
  {
    id: 'dsa-3',
    topic: 'DSA',
    difficulty: 'Medium',
    question: 'Which data structure is used internally to implement Breadth-First Search (BFS)?',
    options: ['Stack', 'Queue', 'Priority Queue', 'Disjoint Set Union'],
    correctIndex: 1,
    explanation: 'BFS visits vertices level by level, which requires FIFO ordering provided by a Queue.',
  },
  {
    id: 'dsa-4',
    topic: 'DSA',
    difficulty: 'Hard',
    question: "Dijkstra's shortest path algorithm fails to guarantee optimal answers when the graph contains:",
    options: ['Cycles', 'Disconnected nodes', 'Negative edge weights', 'Self-loops with weight 0'],
    correctIndex: 2,
    explanation: 'Dijkstra assumes path lengths never shrink once a node is settled; negative weights violate this greedy invariant (use Bellman-Ford instead).',
  },
  {
    id: 'dbms-1',
    topic: 'DBMS & SQL',
    difficulty: 'Easy',
    question: 'Which SQL clause filters grouped aggregate results (like COUNT(*) > 5)?',
    options: ['WHERE', 'HAVING', 'GROUP BY', 'ORDER BY'],
    correctIndex: 1,
    explanation: 'WHERE filters individual rows before grouping; HAVING filters groups after aggregation.',
  },
  {
    id: 'dbms-2',
    topic: 'DBMS & SQL',
    difficulty: 'Medium',
    question: 'What does the "I" in ACID database transactions stand for?',
    options: ['Indexing', 'Integrity', 'Isolation', 'Immutability'],
    correctIndex: 2,
    explanation: 'ACID stands for Atomicity, Consistency, Isolation, and Durability. Isolation ensures concurrent transactions do not interfere destructively.',
  },
  {
    id: 'dbms-3',
    topic: 'DBMS & SQL',
    difficulty: 'Medium',
    question: 'Which normal form eliminates transitive dependencies between non-prime attributes?',
    options: ['1NF', '2NF', '3NF', 'BCNF only'],
    correctIndex: 2,
    explanation: 'Third Normal Form (3NF) removes transitive dependencies so non-key columns depend only on candidate keys.',
  },
  {
    id: 'dbms-4',
    topic: 'DBMS & SQL',
    difficulty: 'Easy',
    question: 'What does a LEFT JOIN return when no matching row exists in the right table?',
    options: ['Drops the left row', 'Throws an error', 'Returns the left row with NULLs for right columns', 'Duplicates the previous row'],
    correctIndex: 2,
    explanation: 'LEFT JOIN preserves every row from the left table and fills unmatched right-table columns with NULL.',
  },
  {
    id: 'os-1',
    topic: 'Operating Systems',
    difficulty: 'Easy',
    question: 'Which of the following is shared among threads of the same process?',
    options: ['Call stack', 'CPU registers', 'Heap memory', 'Program counter'],
    correctIndex: 2,
    explanation: 'Threads share the process address space (heap, code, open files), while each thread has its own stack, registers, and program counter.',
  },
  {
    id: 'os-2',
    topic: 'Operating Systems',
    difficulty: 'Medium',
    question: 'Which condition is NOT one of the four Coffman conditions for deadlock?',
    options: ['Mutual exclusion', 'Hold and wait', 'Preemption', 'Circular wait'],
    correctIndex: 2,
    explanation: 'Deadlock requires NO preemption (resources cannot be forcibly taken away), not preemption.',
  },
  {
    id: 'os-3',
    topic: 'Operating Systems',
    difficulty: 'Medium',
    question: 'What causes thrashing in a virtual memory system?',
    options: ['Too many CPU cores', 'Excessive page faults when active working sets exceed RAM', 'Large disk cache', 'Fast SSD access'],
    correctIndex: 1,
    explanation: 'Thrashing occurs when the OS spends more time swapping pages between RAM and disk than executing actual instructions.',
  },
  {
    id: 'net-1',
    topic: 'Computer Networks',
    difficulty: 'Easy',
    question: 'Which protocol operates at the Transport layer and guarantees ordered, reliable delivery?',
    options: ['UDP', 'IP', 'TCP', 'DNS'],
    correctIndex: 2,
    explanation: 'TCP uses sequence numbers, acknowledgments, and retransmissions to guarantee reliable, ordered byte streams.',
  },
  {
    id: 'net-2',
    topic: 'Computer Networks',
    difficulty: 'Medium',
    question: 'Which HTTP status code indicates a request failed due to missing authentication credentials?',
    options: ['400 Bad Request', '401 Unauthorized', '403 Forbidden', '404 Not Found'],
    correctIndex: 1,
    explanation: '401 means authentication is missing or invalid; 403 means the client is known/authenticated but lacks permission.',
  },
  {
    id: 'net-3',
    topic: 'Computer Networks',
    difficulty: 'Medium',
    question: 'In a TCP 3-way handshake, what is the exact sequence of flags exchanged?',
    options: ['SYN → ACK → FIN', 'SYN → SYN-ACK → ACK', 'ACK → SYN → ACK', 'GET → 200 OK → FIN'],
    correctIndex: 1,
    explanation: 'The client sends SYN, the server replies SYN-ACK, and the client completes the connection with ACK.',
  },
  {
    id: 'oop-1',
    topic: 'OOP',
    difficulty: 'Easy',
    question: 'Method overriding in subclasses is an example of:',
    options: ['Compile-time polymorphism', 'Runtime polymorphism', 'Encapsulation', 'Composition'],
    correctIndex: 1,
    explanation: 'Method overriding resolves dynamically at runtime based on the actual object instance (dynamic dispatch).',
  },
  {
    id: 'oop-2',
    topic: 'OOP',
    difficulty: 'Medium',
    question: 'Which SOLID principle states that subclasses should be substitutable for their base classes without breaking behavior?',
    options: ['Single Responsibility', 'Open/Closed', 'Liskov Substitution', 'Dependency Inversion'],
    correctIndex: 2,
    explanation: 'Liskov Substitution Principle (LSP) ensures subtypes honor the contracts expected of their parent type.',
  },
  {
    id: 'lang-1',
    topic: 'Java & Python',
    difficulty: 'Easy',
    question: 'In Java, why is String immutable?',
    options: ['For string pool safety, thread safety, and reliable hashCode caching', 'Because arrays cannot be mutated', 'To prevent inheritance of main()', 'Because garbage collection skips Strings'],
    correctIndex: 0,
    explanation: 'Immutability allows safe String interning/pooling, sharing across threads without locks, and caching hashCode for HashMap keys.',
  },
  {
    id: 'lang-2',
    topic: 'Java & Python',
    difficulty: 'Medium',
    question: 'In Python, what happens when a function uses a mutable list as a default argument (`def f(x=[]):`)?',
    options: ['A new list is created on every call', 'A SyntaxError is raised', 'The same list object is shared across calls', 'The list becomes a tuple'],
    correctIndex: 2,
    explanation: 'Default argument values are evaluated once at function definition time, so always default to None and initialize inside the function.',
  },
];

export const MCQ_TOPICS: Array<McqTopic | 'All'> = [
  'All',
  'DSA',
  'DBMS & SQL',
  'Operating Systems',
  'Computer Networks',
  'OOP',
  'Java & Python',
];
