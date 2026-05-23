import { writeFile, appendFile } from 'node:fs/promises';

export function logger(options = {}) {
  const {
    destination = 'console', // 'console' or filepath
    format = 'text',         // 'text' or 'json'
    level = 'info',
  } = options;

  return async (ctx, next) => {
    const start = Date.now();
    const entry = { timestamp: new Date().toISOString(), model: ctx.model, prompt: ctx.prompt.slice(0, 100) };

    await next();

    const elapsed = Date.now() - start;
    const output = {
      ...entry,
      latency: elapsed,
      tokens: ctx.tokens,
      cost: ctx.cost,
      attempt: ctx.attempt,
      response_preview: ctx.response ? String(ctx.response).slice(0, 100) : null,
    };

    const line = format === 'json'
      ? JSON.stringify(output)
      : `[${output.timestamp}] model=${output.model} latency=${output.latency}ms tokens=${output.tokens.input}+${output.tokens.output} cost=$${output.cost.toFixed(6)} attempt=${output.attempt}`;

    if (destination === 'console') {
      console.log(line);
    } else {
      await appendFile(destination, line + '\n');
    }
  };
}
