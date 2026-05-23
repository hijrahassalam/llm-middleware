# llm-middleware

> MiMo failed silently 3 times before I noticed. I needed logging, cost tracking, retry, and filtering. That's 4 integrations, 4 npm packages, 4 breaking changes per update. One middleware pipeline, zero dependencies.

[![npm version](https://img.shields.io/npm/v/llm-middleware)](https://www.npmjs.com/package/llm-middleware)
[![license](https://img.shields.io/npm/l/llm-middleware)](LICENSE)
[![zero deps](https://img.shields.io/badge/dependencies-0-brightgreen)]()
[![ESM](https://img.shields.io/badge/module-ESM-blue)]()

Composable middleware pipeline for LLM calls. Koa-style `async (ctx, next) => {}` pattern. Built-in logging, cost tracking, retry with exponential backoff, rate limiting, content filtering, and timeout.

## Features

- **Zero dependencies** — nothing to audit, nothing to break
- **ESM throughout** — `type: "module"`, import anywhere
- **Koa-style middleware** — `async (ctx, next) => { before; await next(); after }`
- **Composable** — add, remove, reorder middleware at runtime
- **Built-in middleware**: logger, costTracker, retry, rateLimit, filter, timeout
- **Per-model pricing** — MiMo v2.5/v2.5-pro, GPT-4, Claude, DeepSeek
- **CLI** — `llm-mw list` and `llm-mw run --input prompt.txt`

## Quick Start

```js
import { createPipeline, logger, costTracker, retry } from 'llm-middleware';

const pipeline = createPipeline();

pipeline.use(logger());
pipeline.use(costTracker());
pipeline.use(retry({ maxRetries: 3 }));

const ctx = await pipeline.execute({
  prompt: 'Explain quantum computing',
  model: 'mimo-v2.5-pro',
  provider: 'xiaomi',
  tokens: { input: 12, output: 48 },
});

console.log(ctx.cost);    // 0.000078
console.log(ctx.attempt); // 1
```

## Installation

```bash
npm install llm-middleware
```

## CLI Reference

```bash
# List built-in middleware
llm-mw list

# Dry-run pipeline with default middleware
llm-mw run --input prompt.txt

# Inline prompt
llm-mw run "Hello world"
```

## API Reference

### `createPipeline()`

Creates a new middleware pipeline instance.

```js
const pipeline = createPipeline();
```

**Methods:**

- `pipeline.use(middleware)` — Add middleware to the end of the pipeline
- `pipeline.remove(middleware)` — Remove a specific middleware
- `pipeline.clear()` — Remove all middleware
- `pipeline.list()` — Return array of registered middleware
- `pipeline.insertAt(index, middleware)` — Insert middleware at specific position
- `pipeline.execute(request)` — Run the pipeline, returns `Promise<ctx>`
- `pipeline.process(request)` — Alias for `execute()`
- `pipeline.length` — Number of registered middleware

### Context Object

```js
{
  prompt: '...',          // Input prompt
  model: 'mimo-v2.5-pro', // Model identifier
  provider: 'xiaomi',     // Provider name
  response: null,         // LLM response (set by your code)
  tokens: { input: 0, output: 0 }, // Token counts
  cost: 0,                // Calculated cost in USD
  latency: 0,             // Request latency in ms
  attempt: 1,             // Current attempt number
  metadata: {}            // Custom metadata
}
```

## Built-in Middleware

### Logger

Logs each request with timestamp, model, tokens, cost, and latency.

```js
import { logger } from 'llm-middleware';

pipeline.use(logger({
  destination: 'console',  // or filepath for file logging
  format: 'text',          // 'text' or 'json'
}));
```

### Cost Tracker

Calculates cost based on per-model pricing. MiMo pricing front and center.

| Model | Input $/1K tokens | Output $/1K tokens |
|---|---|---|
| **MiMo v2.5** | $0.0002 | $0.0006 |
| **MiMo v2.5-pro** | $0.0005 | $0.0015 |
| GPT-4 | $0.03 | $0.06 |
| GPT-4 Turbo | $0.01 | $0.03 |
| GPT-4o | $0.005 | $0.015 |
| GPT-4o mini | $0.00015 | $0.0006 |
| Claude Opus 4 | $0.015 | $0.075 |
| Claude Sonnet 4 | $0.003 | $0.015 |
| Claude 3.5 Sonnet | $0.003 | $0.015 |
| Claude 3 Haiku | $0.00025 | $0.00125 |
| DeepSeek V3 | $0.00027 | $0.0011 |
| DeepSeek R1 | $0.00055 | $0.00219 |
| DeepSeek Coder | $0.00014 | $0.00028 |

```js
import { costTracker } from 'llm-middleware';

pipeline.use(costTracker({
  onCost: ({ model, cost }) => console.log(`${model}: $${cost}`),
  warnAbove: 0.10, // warn if cost exceeds $0.10
}));
```

### Retry

Exponential backoff with jitter.

```js
import { retry } from 'llm-middleware';

pipeline.use(retry({
  maxRetries: 3,
  baseDelay: 1000,   // ms
  maxDelay: 30000,   // ms
  factor: 2,
  retryOn: (err) => err.status >= 500, // only retry server errors
}));
```

### Rate Limit

Sliding window rate limiter.

```js
import { rateLimit } from 'llm-middleware';

pipeline.use(rateLimit({
  maxRequests: 60,
  windowMs: 60000, // 1 minute window
}));
```

### Filter

Block or allow prompts by pattern (string or regex).

```js
import { filter } from 'llm-middleware';

// Block mode: reject matching prompts
pipeline.use(filter({
  mode: 'block',
  blocklist: [/password/i, 'secret-key'],
}));

// Allow mode: only allow matching prompts
pipeline.use(filter({
  mode: 'allow',
  allowlist: [/^summarize/i, 'translate'],
  filterField: 'prompt',
}));
```

### Timeout

Abort pipeline if it takes too long.

```js
import { timeout } from 'llm-middleware';

pipeline.use(timeout({ ms: 5000 }));
```

## Custom Middleware

```js
async function myMiddleware(ctx, next) {
  // Before downstream middleware
  ctx.metadata.startTime = Date.now();

  await next();

  // After downstream middleware
  ctx.metadata.totalTime = Date.now() - ctx.metadata.startTime;
}

pipeline.use(myMiddleware);
```

## License

[MIT](LICENSE)
