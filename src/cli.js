#!/usr/bin/env node

import { createPipeline } from './pipeline.js';
import { logger, costTracker, retry, rateLimit, filter, timeout } from './middleware/index.js';
import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const command = args[0];

const BUILTIN = { logger, costTracker, retry, rateLimit, filter, timeout };

async function main() {
  if (!command || command === '--help' || command === '-h') {
    printHelp();
    return;
  }

  if (command === 'list') {
    console.log('Built-in middleware:\n');
    for (const [name, fn] of Object.entries(BUILTIN)) {
      console.log(`  • ${name}`);
    }
    console.log(`\nTotal: ${Object.keys(BUILTIN).length} middleware`);
    return;
  }

  if (command === 'run') {
    const inputIdx = args.indexOf('--input');
    let prompt = '';

    if (inputIdx >= 0 && args[inputIdx + 1]) {
      prompt = await readFile(args[inputIdx + 1], 'utf-8');
    } else {
      prompt = args.slice(1).join(' ') || 'Hello, world!';
    }

    const pipeline = createPipeline();

    // Default dry-run pipeline
    pipeline.use(logger({ destination: 'console' }));
    pipeline.use(costTracker());
    pipeline.use(retry({ maxRetries: 2 }));

    console.log('Running dry-run pipeline...\n');
    const ctx = await pipeline.execute({
      prompt: prompt.trim(),
      model: 'mimo-v2.5-pro',
      provider: 'xiaomi',
      tokens: { input: 42, output: 128 },
    });

    console.log('\n--- Result ---');
    console.log(`Prompt: ${ctx.prompt.slice(0, 80)}${ctx.prompt.length > 80 ? '...' : ''}`);
    console.log(`Model:  ${ctx.model}`);
    console.log(`Tokens: ${ctx.tokens.input} in / ${ctx.tokens.output} out`);
    console.log(`Cost:   $${ctx.cost.toFixed(6)}`);
    console.log(`Attempt: ${ctx.attempt}`);
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

function printHelp() {
  console.log(`llm-mw — CLI for llm-middleware

Usage:
  llm-mw list                  Show built-in middleware
  llm-mw run [--input file]    Dry-run pipeline with default middleware

Options:
  --input <file>  Read prompt from file
  -h, --help      Show this help`);
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
