import type { AnswerPayload } from '@avesya/shared';

export interface LocalKnowledgeEntry {
  topic: string;
  keywords: string[];
  simple: string;
  detailed: string;
  example: string;
  steps: string;
}

export const LOCAL_KNOWLEDGE_BASE: LocalKnowledgeEntry[] = [
  {
    topic: 'Artificial Intelligence',
    keywords: ['artificial intelligence', 'ai'],
    simple:
      'Artificial intelligence (AI) is the simulation of human-like intelligence in software and machines—such as understanding language, recognizing patterns, and making decisions.',
    detailed:
      'Artificial intelligence encompasses computer systems designed to perform tasks that normally require human cognition, including speech recognition, natural language understanding, computer vision, planning, and decision-making. Modern AI combines rule-based reasoning, search algorithms, and statistical machine learning.',
    example:
      'A desktop voice agent like LUNIP using local speech recognition and intent routing, or a spam filter classifying emails, are practical examples of AI.',
    steps:
      '1. Collect or capture input (text, audio, or sensor data).\n2. Extract features or patterns.\n3. Apply a model or rule engine to infer meaning.\n4. Produce an answer or safe action.',
  },
  {
    topic: 'Machine Learning',
    keywords: ['machine learning', 'ml'],
    simple:
      'Machine learning (ML) is a branch of AI where computers learn patterns directly from data instead of following only hand-written rules.',
    detailed:
      'In machine learning, algorithms improve their predictions or classifications as they are trained on examples. Common paradigms include supervised learning (labeled examples), unsupervised learning (finding structure in unlabeled data), and reinforcement learning (learning from rewards).',
    example:
      'Training a speech recognition model on thousands of hours of spoken audio so it can transcribe new sentences accurately is an example of machine learning.',
    steps:
      '1. Gather and clean training data.\n2. Choose a model architecture.\n3. Train the model to minimize prediction error.\n4. Evaluate on unseen test data before deploying.',
  },
  {
    topic: 'Algorithms',
    keywords: ['algorithm', 'algorithms'],
    simple:
      'An algorithm is a clear, step-by-step set of instructions for solving a problem or completing a task.',
    detailed:
      'In computer science, an algorithm defines a finite, unambiguous sequence of operations that transforms inputs into desired outputs. Algorithms are evaluated by correctness, time complexity (speed), and memory usage.',
    example:
      'Binary search finds an item in a sorted list by repeatedly cutting the search range in half.',
    steps:
      '1. Define the inputs and expected output.\n2. Break the problem into finite deterministic steps.\n3. Handle edge cases.\n4. Verify correctness and efficiency.',
  },
  {
    topic: 'Recursion',
    keywords: ['recursion', 'recursive'],
    simple:
      'Recursion is a programming technique where a function solves a problem by calling itself on smaller subproblems until it reaches a base case.',
    detailed:
      'Every valid recursive function requires two parts: a base case that stops the recursion, and a recursive step that moves closer to the base case. It is widely used for tree traversal, folder scanning, and divide-and-conquer algorithms.',
    example:
      'Scanning a Start Menu folder and all its nested subfolders for .lnk shortcuts is naturally expressed with recursion.',
    steps:
      '1. Define the stopping condition (base case).\n2. Process the current level.\n3. Call the same function on the smaller sub-input.',
  },
  {
    topic: 'Operating System',
    keywords: ['operating system', 'os'],
    simple:
      'An operating system (OS) is the core software that manages computer hardware, memory, processes, files, and user interfaces.',
    detailed:
      'The operating system acts as the bridge between applications and physical hardware (CPU, RAM, disk, audio, network). Examples include Windows 11, Linux, and macOS.',
    example:
      'When LUNIP launches an application or checks battery status, it communicates through Windows operating system APIs.',
    steps:
      '1. Boot hardware and initialize the kernel.\n2. Manage CPU scheduling and memory.\n3. Provide file systems and device drivers.\n4. Run user applications safely.',
  },
  {
    topic: 'SQLite',
    keywords: ['sqlite', 'database'],
    simple:
      'SQLite is a lightweight, serverless, file-based SQL database engine embedded directly inside applications.',
    detailed:
      'Unlike client-server databases, SQLite stores the entire database in a single local file with ACID transactions and zero external setup, making it ideal for offline-first desktop applications.',
    example:
      'LUNIP uses SQLite locally to store discovered applications, workflows, permissions, and activity logs.',
    steps:
      '1. Open or create the local .db file.\n2. Run schema migrations.\n3. Query and persist structured records with SQL.',
  },
  {
    topic: 'Neural Network',
    keywords: ['neural network', 'neural networks', 'deep learning'],
    simple:
      'A neural network is a machine learning model inspired by connected neurons that learns layered representations from data.',
    detailed:
      'An artificial neural network consists of an input layer, one or more hidden layers of weighted nodes with activation functions, and an output layer. During training, backpropagation adjusts weights to minimize prediction error.',
    example:
      'Convolutional neural networks (CNNs) recognize objects in images, while transformer neural networks power modern speech and language models.',
    steps:
      '1. Pass input features into the input layer.\n2. Compute weighted sums and nonlinear activations across hidden layers.\n3. Compute loss against the target.\n4. Update weights using backpropagation and gradient descent.',
  },
  {
    topic: 'API',
    keywords: ['api', 'rest api', 'application programming interface'],
    simple:
      'An API (Application Programming Interface) is a defined contract that lets two software components communicate and exchange data.',
    detailed:
      'APIs expose functions, endpoints, or protocols so one program can request services from another without knowing its internal implementation. Web APIs commonly use HTTP and JSON, while desktop apps use OS APIs or IPC.',
    example:
      'LUNIP uses Tauri IPC commands to connect its React UI to the Rust backend, and Open-Meteo REST APIs to fetch live weather.',
    steps:
      '1. Client sends a structured request (endpoint + parameters).\n2. Server or backend validates the request.\n3. Backend executes the operation and returns a structured response (e.g., JSON).',
  },
  {
    topic: 'Python Decorators',
    keywords: ['python decorator', 'python decorators', 'decorator'],
    simple:
      'A Python decorator is a function that wraps another function or class to extend its behavior without modifying its source code.',
    detailed:
      'In Python, functions are first-class objects. A decorator takes a function as an argument, defines an inner wrapper function that runs extra logic before or after calling the original function, and returns the wrapper using the @decorator syntax.',
    example:
      'def log_call(fn):\n    def wrapper(*args, **kwargs):\n        print("Calling", fn.__name__)\n        return fn(*args, **kwargs)\n    return wrapper\n\n@log_call\ndef greet():\n    print("Hello!")',
    steps:
      '1. Define an outer decorator function accepting `fn`.\n2. Define an inner `wrapper(*args, **kwargs)` function.\n3. Run pre/post logic and return `fn(*args, **kwargs)`.\n4. Apply `@decorator_name` above the target function.',
  },
  {
    topic: 'Stack and Queue',
    keywords: ['stack and queue', 'stack', 'queue'],
    simple:
      'A stack follows LIFO (Last-In, First-Out), while a queue follows FIFO (First-In, First-Out).',
    detailed:
      'In a stack, elements are pushed and popped from the same top end (like a stack of plates or function call stack). In a queue, elements are enqueued at the back and dequeued from the front (like a ticket line or task scheduler).',
    example:
      'Browser back-button history uses a stack, whereas print jobs or sequential command execution queues use a queue.',
    steps:
      '1. Stack: push(x) adds to top, pop() removes most recent item.\n2. Queue: enqueue(x) adds to rear, dequeue() removes oldest item.',
  },
];

export function lookupLocalKnowledge(
  rawText: string,
  detailLevel: 'simple' | 'detailed' | 'example' | 'steps' = 'simple',
  overrideTopic?: string
): AnswerPayload | null {
  const lower = (overrideTopic || rawText).trim().toLowerCase();

  for (const entry of LOCAL_KNOWLEDGE_BASE) {
    const matched = entry.keywords.some((kw) =>
      new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower)
    );
    if (matched) {
      const text =
        detailLevel === 'detailed'
          ? entry.detailed
          : detailLevel === 'example'
          ? entry.example
          : detailLevel === 'steps'
          ? entry.steps
          : entry.simple;

      return {
        category: detailLevel === 'simple' ? 'GENERAL_KNOWLEDGE' : 'EXPLANATION',
        statusMessage: 'Preparing your answer...',
        answer: text,
        spokenText: text,
        topic: entry.topic,
        detailLevel,
      };
    }
  }
  return null;
}
