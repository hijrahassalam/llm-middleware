export function timeout(options = {}) {
  const {
    ms = 30000,
    errorMessage = 'Middleware pipeline timed out',
  } = options;

  return async (ctx, next) => {
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(errorMessage);
        err.code = 'TIMEOUT';
        reject(err);
      }, ms);
    });

    try {
      await Promise.race([next(), timeoutPromise]);
    } finally {
      clearTimeout(timer);
    }
  };
}
