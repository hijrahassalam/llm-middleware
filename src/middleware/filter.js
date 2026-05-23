export function filter(options = {}) {
  const {
    blocklist = [],
    allowlist = [],
    filterField = 'prompt',
    mode = 'block', // 'block' or 'allow'
  } = options;

  return async (ctx, next) => {
    const value = ctx[filterField] || '';

    if (mode === 'block') {
      for (const pattern of blocklist) {
        const matches = typeof pattern === 'string'
          ? value.includes(pattern)
          : pattern instanceof RegExp
            ? pattern.test(value)
            : false;
        if (matches) {
          ctx.response = null;
          ctx.metadata.filtered = true;
          ctx.metadata.filterReason = `Blocked by pattern: ${pattern}`;
          return;
        }
      }
    } else if (mode === 'allow') {
      let allowed = false;
      for (const pattern of allowlist) {
        const matches = typeof pattern === 'string'
          ? value.includes(pattern)
          : pattern instanceof RegExp
            ? pattern.test(value)
            : false;
        if (matches) {
          allowed = true;
          break;
        }
      }
      if (!allowed) {
        ctx.response = null;
        ctx.metadata.filtered = true;
        ctx.metadata.filterReason = 'Not in allowlist';
        return;
      }
    }

    await next();
  };
}
