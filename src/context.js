export function createContext(request = {}) {
  return {
    prompt: request.prompt || '',
    model: request.model || 'unknown',
    provider: request.provider || 'unknown',
    response: request.response || null,
    tokens: {
      input: request.tokens?.input || 0,
      output: request.tokens?.output || 0,
    },
    cost: request.cost || 0,
    latency: request.latency || 0,
    attempt: request.attempt || 1,
    metadata: request.metadata || {},
  };
}
