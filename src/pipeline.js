import { createContext } from './context.js';

export function createPipeline() {
  const middleware = [];

  function use(mw) {
    if (typeof mw !== 'function') {
      throw new TypeError('Middleware must be a function');
    }
    middleware.push(mw);
    return pipeline;
  }

  function remove(mw) {
    const idx = middleware.indexOf(mw);
    if (idx >= 0) middleware.splice(idx, 1);
    return pipeline;
  }

  function clear() {
    middleware.length = 0;
    return pipeline;
  }

  function list() {
    return [...middleware];
  }

  function insertAt(index, mw) {
    if (typeof mw !== 'function') {
      throw new TypeError('Middleware must be a function');
    }
    middleware.splice(index, 0, mw);
    return pipeline;
  }

  function compose(startIdx, ctx) {
    // Build a dispatch function starting from startIdx.
    // Each next() call creates a fresh dispatch for the remaining middleware,
    // supporting re-entrant patterns like retry.

    function dispatch(i) {
      if (i >= middleware.length) return Promise.resolve(ctx);
      const fn = middleware[i];
      try {
        return Promise.resolve(fn(ctx, () => dispatch(i + 1)));
      } catch (err) {
        return Promise.reject(err);
      }
    }

    return dispatch(startIdx);
  }

  function execute(request = {}) {
    const ctx = createContext(request);
    return compose(0, ctx).then(() => ctx);
  }

  function process(request = {}) {
    return execute(request);
  }

  const pipeline = {
    use,
    remove,
    clear,
    list,
    insertAt,
    execute,
    process,
    compose,
    get length() { return middleware.length; },
  };

  return pipeline;
}
