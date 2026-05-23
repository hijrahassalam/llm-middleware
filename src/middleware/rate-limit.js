export function rateLimit(options = {}) {
  const {
    maxRequests = 60,
    windowMs = 60000, // 1 minute
    onRejected = null,
  } = options;

  const timestamps = [];

  return async (ctx, next) => {
    const now = Date.now();

    // Remove expired entries
    while (timestamps.length > 0 && timestamps[0] <= now - windowMs) {
      timestamps.shift();
    }

    if (timestamps.length >= maxRequests) {
      const err = new Error(`Rate limit exceeded: ${maxRequests} requests per ${windowMs}ms`);
      err.code = 'RATE_LIMIT_EXCEEDED';
      if (onRejected) onRejected(err, ctx);
      throw err;
    }

    timestamps.push(now);
    await next();
  };
}
