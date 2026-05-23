import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  createPipeline,
  createContext,
  logger,
  costTracker,
  MODEL_PRICING,
  retry,
  rateLimit,
  filter,
  timeout,
} from './src/index.js';

// ============================================================
// Pipeline core
// ============================================================
describe('createPipeline', () => {
  it('creates a pipeline with expected methods', () => {
    const p = createPipeline();
    assert.equal(typeof p.use, 'function');
    assert.equal(typeof p.remove, 'function');
    assert.equal(typeof p.clear, 'function');
    assert.equal(typeof p.list, 'function');
    assert.equal(typeof p.insertAt, 'function');
    assert.equal(typeof p.execute, 'function');
    assert.equal(typeof p.process, 'function');
    assert.equal(p.length, 0);
  });

  it('adds middleware with use()', () => {
    const p = createPipeline();
    const mw = async (ctx, next) => { await next(); };
    p.use(mw);
    assert.equal(p.length, 1);
    assert.deepEqual(p.list(), [mw]);
  });

  it('chains use() calls', () => {
    const p = createPipeline();
    const mw1 = async (ctx, next) => { await next(); };
    const mw2 = async (ctx, next) => { await next(); };
    p.use(mw1).use(mw2);
    assert.equal(p.length, 2);
  });

  it('throws on non-function middleware', () => {
    const p = createPipeline();
    assert.throws(() => p.use('not a fn'), TypeError);
    assert.throws(() => p.insertAt(0, 42), TypeError);
  });

  it('removes middleware with remove()', () => {
    const p = createPipeline();
    const mw = async (ctx, next) => { await next(); };
    p.use(mw);
    p.remove(mw);
    assert.equal(p.length, 0);
  });

  it('remove() is a no-op for unknown middleware', () => {
    const p = createPipeline();
    p.remove(() => {});
    assert.equal(p.length, 0);
  });

  it('clears all middleware with clear()', () => {
    const p = createPipeline();
    p.use(async (ctx, next) => { await next(); });
    p.use(async (ctx, next) => { await next(); });
    p.clear();
    assert.equal(p.length, 0);
  });

  it('inserts middleware at specific index', () => {
    const p = createPipeline();
    const mw1 = async (ctx, next) => { await next(); };
    const mw2 = async (ctx, next) => { await next(); };
    const mw3 = async (ctx, next) => { await next(); };
    p.use(mw1).use(mw3);
    p.insertAt(1, mw2);
    assert.deepEqual(p.list(), [mw1, mw2, mw3]);
  });

  it('execute() returns a context object', async () => {
    const p = createPipeline();
    p.use(async (ctx, next) => { await next(); });
    const ctx = await p.execute({ prompt: 'hello', model: 'gpt-4' });
    assert.equal(ctx.prompt, 'hello');
    assert.equal(ctx.model, 'gpt-4');
  });

  it('process() is an alias for execute()', async () => {
    const p = createPipeline();
    const ctx = await p.process({ prompt: 'test' });
    assert.equal(ctx.prompt, 'test');
  });

  it('executes middleware in order', async () => {
    const p = createPipeline();
    const order = [];
    p.use(async (ctx, next) => { order.push('a-before'); await next(); order.push('a-after'); });
    p.use(async (ctx, next) => { order.push('b-before'); await next(); order.push('b-after'); });
    await p.execute({ prompt: '' });
    assert.deepEqual(order, ['a-before', 'b-before', 'b-after', 'a-after']);
  });

  it('middleware can modify context', async () => {
    const p = createPipeline();
    p.use(async (ctx, next) => {
      ctx.metadata.tagged = true;
      await next();
    });
    const ctx = await p.execute({ prompt: '' });
    assert.equal(ctx.metadata.tagged, true);
  });

  it('stops pipeline if middleware does not call next()', async () => {
    const p = createPipeline();
    const order = [];
    p.use(async (ctx, next) => { order.push('a'); await next(); });
    p.use(async (ctx) => { order.push('b'); /* no next */ });
    p.use(async (ctx, next) => { order.push('c'); await next(); });
    await p.execute({ prompt: '' });
    assert.deepEqual(order, ['a', 'b']);
  });

  it('rejects if middleware throws', async () => {
    const p = createPipeline();
    p.use(async () => { throw new Error('boom'); });
    await assert.rejects(() => p.execute({ prompt: '' }), { message: 'boom' });
  });

  it('empty pipeline returns default context', async () => {
    const p = createPipeline();
    const ctx = await p.execute({ prompt: 'hello' });
    assert.equal(ctx.prompt, 'hello');
    assert.equal(ctx.model, 'unknown');
  });
});

// ============================================================
// Context
// ============================================================
describe('createContext', () => {
  it('creates a default context', () => {
    const ctx = createContext();
    assert.equal(ctx.prompt, '');
    assert.equal(ctx.model, 'unknown');
    assert.equal(ctx.provider, 'unknown');
    assert.deepEqual(ctx.tokens, { input: 0, output: 0 });
    assert.equal(ctx.cost, 0);
    assert.equal(ctx.attempt, 1);
  });

  it('fills context from request', () => {
    const ctx = createContext({ prompt: 'hi', model: 'gpt-4', tokens: { input: 10, output: 20 } });
    assert.equal(ctx.prompt, 'hi');
    assert.equal(ctx.model, 'gpt-4');
    assert.equal(ctx.tokens.input, 10);
  });
});

// ============================================================
// Cost tracker
// ============================================================
describe('costTracker', () => {
  it('calculates cost for known model', async () => {
    const p = createPipeline();
    p.use(costTracker());
    const ctx = await p.execute({
      model: 'mimo-v2.5-pro',
      tokens: { input: 1000, output: 1000 },
    });
    assert.ok(Math.abs(ctx.cost - (0.0005 + 0.0015)) < 1e-10);
  });

  it('calculates cost for MiMo v2.5', async () => {
    const p = createPipeline();
    p.use(costTracker());
    const ctx = await p.execute({
      model: 'mimo-v2.5',
      tokens: { input: 1000, output: 1000 },
    });
    assert.ok(Math.abs(ctx.cost - (0.0002 + 0.0006)) < 1e-10);
  });

  it('calculates cost for GPT-4', async () => {
    const p = createPipeline();
    p.use(costTracker());
    const ctx = await p.execute({
      model: 'gpt-4',
      tokens: { input: 1000, output: 1000 },
    });
    assert.ok(Math.abs(ctx.cost - (0.03 + 0.06)) < 1e-10);
  });

  it('calculates cost for Claude', async () => {
    const p = createPipeline();
    p.use(costTracker());
    const ctx = await p.execute({
      model: 'claude-opus-4',
      tokens: { input: 1000, output: 1000 },
    });
    assert.ok(Math.abs(ctx.cost - (0.015 + 0.075)) < 1e-10);
  });

  it('calculates cost for DeepSeek', async () => {
    const p = createPipeline();
    p.use(costTracker());
    const ctx = await p.execute({
      model: 'deepseek-v3',
      tokens: { input: 1000, output: 1000 },
    });
    assert.ok(Math.abs(ctx.cost - (0.00027 + 0.0011)) < 1e-10);
  });

  it('leaves cost at 0 for unknown model', async () => {
    const p = createPipeline();
    p.use(costTracker());
    const ctx = await p.execute({ model: 'unknown-model', tokens: { input: 1000, output: 1000 } });
    assert.equal(ctx.cost, 0);
  });

  it('calls onCost callback', async () => {
    let called = false;
    const p = createPipeline();
    p.use(costTracker({ onCost: () => { called = true; } }));
    await p.execute({ model: 'gpt-4', tokens: { input: 100, output: 100 } });
    assert.equal(called, true);
  });
});

// ============================================================
// Retry
// ============================================================
describe('retry', () => {
  it('succeeds on first try', async () => {
    const p = createPipeline();
    p.use(retry({ maxRetries: 3, baseDelay: 10 }));
    p.use(async (ctx, next) => { await next(); });
    const ctx = await p.execute({ prompt: '' });
    assert.equal(ctx.attempt, 1);
  });

  it('retries on failure and succeeds', async () => {
    let calls = 0;
    const p = createPipeline();
    p.use(retry({ maxRetries: 3, baseDelay: 10 }));
    p.use(async (ctx, next) => {
      calls++;
      if (calls < 2) throw new Error('fail');
      await next();
    });
    const ctx = await p.execute({ prompt: '' });
    assert.equal(ctx.attempt, 2);
    assert.equal(calls, 2);
  });

  it('throws after max retries exhausted', async () => {
    const p = createPipeline();
    p.use(retry({ maxRetries: 2, baseDelay: 10 }));
    p.use(async () => { throw new Error('always fail'); });
    await assert.rejects(() => p.execute({ prompt: '' }), { message: 'always fail' });
  });

  it('respects retryOn filter', async () => {
    const p = createPipeline();
    p.use(retry({ maxRetries: 3, baseDelay: 10, retryOn: (err) => err.retryable }));
    p.use(async () => {
      const err = new Error('no retry');
      err.retryable = false;
      throw err;
    });
    await assert.rejects(() => p.execute({ prompt: '' }), { message: 'no retry' });
  });

  it('retries with correct attempt count', async () => {
    let calls = 0;
    const p = createPipeline();
    p.use(retry({ maxRetries: 3, baseDelay: 10 }));
    p.use(async (ctx, next) => {
      calls++;
      if (calls < 3) throw new Error('fail');
      await next();
    });
    const ctx = await p.execute({ prompt: '' });
    assert.equal(ctx.attempt, 3);
    assert.equal(calls, 3);
  });
});

// ============================================================
// Rate limit
// ============================================================
describe('rateLimit', () => {
  it('allows requests within limit', async () => {
    const p = createPipeline();
    p.use(rateLimit({ maxRequests: 5, windowMs: 1000 }));
    p.use(async (ctx, next) => { await next(); });
    for (let i = 0; i < 5; i++) {
      await p.execute({ prompt: '' });
    }
  });

  it('rejects requests above limit', async () => {
    const p = createPipeline();
    p.use(rateLimit({ maxRequests: 2, windowMs: 1000 }));
    p.use(async (ctx, next) => { await next(); });
    await p.execute({ prompt: '' });
    await p.execute({ prompt: '' });
    await assert.rejects(() => p.execute({ prompt: '' }), { code: 'RATE_LIMIT_EXCEEDED' });
  });
});

// ============================================================
// Filter
// ============================================================
describe('filter', () => {
  it('blocks matching prompts in block mode', async () => {
    const p = createPipeline();
    p.use(filter({ mode: 'block', blocklist: ['password'] }));
    const ctx = await p.execute({ prompt: 'my password is 123' });
    assert.equal(ctx.metadata.filtered, true);
  });

  it('passes non-matching prompts in block mode', async () => {
    const p = createPipeline();
    p.use(filter({ mode: 'block', blocklist: ['password'] }));
    p.use(async (ctx, next) => { ctx.metadata.passed = true; await next(); });
    const ctx = await p.execute({ prompt: 'hello world' });
    assert.equal(ctx.metadata.passed, true);
  });

  it('supports regex patterns', async () => {
    const p = createPipeline();
    p.use(filter({ mode: 'block', blocklist: [/secret/i] }));
    const ctx = await p.execute({ prompt: 'tell me the SECRET' });
    assert.equal(ctx.metadata.filtered, true);
  });

  it('allow mode passes matching prompts', async () => {
    const p = createPipeline();
    p.use(filter({ mode: 'allow', allowlist: ['translate'] }));
    p.use(async (ctx, next) => { ctx.metadata.passed = true; await next(); });
    const ctx = await p.execute({ prompt: 'translate this text' });
    assert.equal(ctx.metadata.passed, true);
  });

  it('allow mode blocks non-matching prompts', async () => {
    const p = createPipeline();
    p.use(filter({ mode: 'allow', allowlist: ['translate'] }));
    const ctx = await p.execute({ prompt: 'summarize this' });
    assert.equal(ctx.metadata.filtered, true);
  });
});

// ============================================================
// Timeout
// ============================================================
describe('timeout', () => {
  it('passes when pipeline finishes in time', async () => {
    const p = createPipeline();
    p.use(timeout({ ms: 1000 }));
    p.use(async (ctx, next) => { await next(); });
    const ctx = await p.execute({ prompt: '' });
    assert.ok(ctx);
  });

  it('rejects when pipeline takes too long', async () => {
    const p = createPipeline();
    p.use(timeout({ ms: 50 }));
    p.use(async (ctx, next) => {
      await new Promise(r => setTimeout(r, 200));
      await next();
    });
    await assert.rejects(() => p.execute({ prompt: '' }), { code: 'TIMEOUT' });
  });
});

// ============================================================
// MODEL_PRICING
// ============================================================
describe('MODEL_PRICING', () => {
  it('includes MiMo v2.5', () => {
    assert.ok(MODEL_PRICING['mimo-v2.5']);
    assert.equal(MODEL_PRICING['mimo-v2.5'].input, 0.0002);
  });

  it('includes MiMo v2.5-pro', () => {
    assert.ok(MODEL_PRICING['mimo-v2.5-pro']);
    assert.equal(MODEL_PRICING['mimo-v2.5-pro'].input, 0.0005);
  });

  it('includes GPT-4', () => {
    assert.ok(MODEL_PRICING['gpt-4']);
  });

  it('includes Claude models', () => {
    assert.ok(MODEL_PRICING['claude-opus-4']);
    assert.ok(MODEL_PRICING['claude-sonnet-4']);
  });

  it('includes DeepSeek models', () => {
    assert.ok(MODEL_PRICING['deepseek-v3']);
    assert.ok(MODEL_PRICING['deepseek-r1']);
  });
});

// ============================================================
// Composition
// ============================================================
describe('composition', () => {
  it('allows runtime add/remove/reorder', () => {
    const p = createPipeline();
    const mw1 = async (ctx, next) => { await next(); };
    const mw2 = async (ctx, next) => { await next(); };
    const mw3 = async (ctx, next) => { await next(); };

    p.use(mw1).use(mw2).use(mw3);
    assert.equal(p.length, 3);

    p.remove(mw2);
    assert.equal(p.length, 2);
    assert.deepEqual(p.list(), [mw1, mw3]);

    p.insertAt(0, mw2);
    assert.deepEqual(p.list(), [mw2, mw1, mw3]);

    p.clear();
    assert.equal(p.length, 0);
  });

  it('full pipeline: logger + costTracker + retry', async () => {
    const p = createPipeline();
    let logOutput = null;
    p.use(async (ctx, next) => {
      await next();
      logOutput = { model: ctx.model, cost: ctx.cost };
    });
    p.use(costTracker());
    p.use(retry({ maxRetries: 2, baseDelay: 10 }));

    const ctx = await p.execute({
      prompt: 'test',
      model: 'mimo-v2.5-pro',
      tokens: { input: 1000, output: 500 },
    });

    assert.ok(logOutput);
    assert.equal(logOutput.model, 'mimo-v2.5-pro');
    assert.ok(ctx.cost > 0);
  });
});
