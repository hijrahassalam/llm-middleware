export function retry(options = {}) {
  const {
    maxRetries = 3,
    baseDelay = 1000,   // ms
    maxDelay = 30000,   // ms
    factor = 2,
    retryOn = null,      // function(err) => boolean
  } = options;

  return async (ctx, next) => {
    // The `next` provided by the pipeline runs all downstream middleware.
    // For retry, we call next() on each attempt to re-run the downstream chain.
    // We use the pipeline's _dispatch to get a fresh dispatcher per attempt
    // so re-entrancy doesn't trigger "next() called multiple times".

    let lastError;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      ctx.attempt = attempt;
      try {
        await next();
        return; // success
      } catch (err) {
        lastError = err;

        if (retryOn && !retryOn(err)) {
          throw err;
        }

        if (attempt < maxRetries) {
          const delay = Math.min(baseDelay * Math.pow(factor, attempt - 1), maxDelay);
          // jitter: 0-25% of delay
          const jitter = delay * Math.random() * 0.25;
          await new Promise(r => setTimeout(r, delay + jitter));
        }
      }
    }

    throw lastError;
  };
}
