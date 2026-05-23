import { createPipeline, logger, costTracker, retry } from '../src/index.js';

// Create a composable pipeline
const pipeline = createPipeline();

// Add middleware in order
pipeline.use(logger({ destination: 'console' }));
pipeline.use(costTracker());
pipeline.use(retry({ maxRetries: 3, baseDelay: 500 }));

// Simulate an LLM call
const result = await pipeline.execute({
  prompt: 'Explain quantum computing in one sentence',
  model: 'mimo-v2.5-pro',
  provider: 'xiaomi',
  tokens: { input: 12, output: 48 },
  response: 'Quantum computing uses qubits that can exist in superposition to solve certain problems exponentially faster than classical computers.',
});

console.log('\n=== Pipeline Result ===');
console.log(`Response: ${result.response}`);
console.log(`Cost:     $${result.cost}`);
console.log(`Latency:  ${result.latency}ms`);
console.log(`Attempt:  ${result.attempt}`);

// Demonstrate runtime composability
console.log('\n--- Pipeline middleware count:', pipeline.length, '---');

// Remove and reorder at runtime
pipeline.clear();
console.log('After clear:', pipeline.length, 'middleware');
