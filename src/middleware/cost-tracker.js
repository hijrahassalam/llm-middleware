// Per-model pricing: cost per 1K input tokens, cost per 1K output tokens
export const MODEL_PRICING = {
  // Xiaomi MiMo
  'mimo-v2.5':          { input: 0.0002, output: 0.0006 },
  'mimo-v2.5-pro':      { input: 0.0005, output: 0.0015 },
  // OpenAI
  'gpt-4':              { input: 0.03,   output: 0.06   },
  'gpt-4-turbo':        { input: 0.01,   output: 0.03   },
  'gpt-4o':             { input: 0.005,  output: 0.015  },
  'gpt-4o-mini':        { input: 0.00015,output: 0.0006 },
  'gpt-3.5-turbo':      { input: 0.0005, output: 0.0015 },
  // Anthropic
  'claude-opus-4':      { input: 0.015,  output: 0.075  },
  'claude-sonnet-4':    { input: 0.003,  output: 0.015  },
  'claude-3.5-sonnet':  { input: 0.003,  output: 0.015  },
  'claude-3-haiku':     { input: 0.00025,output: 0.00125},
  // DeepSeek
  'deepseek-v3':        { input: 0.00027,output: 0.0011 },
  'deepseek-r1':        { input: 0.00055,output: 0.00219},
  'deepseek-coder':     { input: 0.00014,output: 0.00028},
};

export function costTracker(options = {}) {
  const {
    pricing = MODEL_PRICING,
    onCost = null,
    warnAbove = Infinity,
  } = options;

  return async (ctx, next) => {
    await next();

    const model = ctx.model.toLowerCase();
    const rates = pricing[model] || pricing[ctx.model];

    if (rates) {
      ctx.cost = (ctx.tokens.input / 1000) * rates.input +
                 (ctx.tokens.output / 1000) * rates.output;
      ctx.cost = Math.round(ctx.cost * 1e8) / 1e8; // avoid floating point weirdness
    }

    if (onCost) {
      onCost({ model: ctx.model, cost: ctx.cost, tokens: ctx.tokens });
    }

    if (ctx.cost > warnAbove) {
      console.warn(`⚠️ Cost warning: $${ctx.cost.toFixed(6)} exceeds threshold $${warnAbove}`);
    }
  };
}
