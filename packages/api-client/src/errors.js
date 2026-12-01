// One error type for every failed backend call (Storefront SAD §10). Screens branch on `kind`,
// never on message text.

export const ErrorKind = Object.freeze({
  VALIDATION: 'validation',
  UNAUTHORIZED: 'unauthorized',
  FORBIDDEN: 'forbidden',
  NOT_FOUND: 'not-found',
  CONFLICT: 'conflict',
  UNPROCESSABLE: 'unprocessable',
  RATE_LIMITED: 'rate-limited',
  SERVER: 'server',
  NETWORK: 'network',
});

const KIND_BY_STATUS = new Map([
  [400, ErrorKind.VALIDATION],
  [401, ErrorKind.UNAUTHORIZED],
  [403, ErrorKind.FORBIDDEN],
  [404, ErrorKind.NOT_FOUND],
  [409, ErrorKind.CONFLICT],
  [410, ErrorKind.CONFLICT],
  [422, ErrorKind.UNPROCESSABLE],
  [429, ErrorKind.RATE_LIMITED],
]);

/** Maps an HTTP status to an error kind. Status 0 means no response. Anything unmapped is `server`. */
export function errorKindForStatus(status) {
  if (status === 0) return ErrorKind.NETWORK;
  return KIND_BY_STATUS.get(status) ?? ErrorKind.SERVER;
}

function normalizeErrors(errors) {
  if (!Array.isArray(errors)) return [];
  return errors
    .filter((entry) => entry && typeof entry === 'object')
    // `reason` is kept only when the backend sends one (our R21 asks for it on cart refusals; not answered yet).
    .map(({ code = null, message = '', field = null, reason }) => ({ code, message: String(message), field, ...(typeof reason === 'string' && reason ? { reason } : {}) }));
}

export class ApiRequestError extends Error {
  /**
   * @param {object} init
   * @param {number} init.status HTTP status, or 0 when no response arrived
   * @param {string} [init.kind] overrides the kind derived from the status
   * @param {Array<{code?: string, message?: string, field?: string}>} [init.errors] envelope `errors`
   * @param {string|null} [init.requestId] the response's `X-Request-Id`, for support
   * @param {string} [init.message] overrides the default message
   * @param {unknown} [init.cause] the underlying failure
   */
  constructor({ status, kind, errors, requestId = null, message, cause } = {}) {
    const normalized = normalizeErrors(errors);
    super(message ?? normalized[0]?.message ?? `Request failed with status ${status}`, { cause });
    this.name = 'ApiRequestError';
    this.status = status;
    this.kind = kind ?? errorKindForStatus(status);
    this.errors = normalized;
    this.requestId = requestId;
  }

  /** Messages keyed by input path (backend ADR-041 `field`); the first message per path wins. */
  get fieldErrors() {
    const byField = {};
    for (const { field, message } of this.errors) {
      if (field && !(field in byField)) byField[field] = message;
    }
    return byField;
  }

  /** Messages not tied to one input. */
  get formErrors() {
    return this.errors.filter(({ field }) => !field).map(({ message }) => message);
  }

  /** True when any envelope error carries `code`. */
  hasCode(code) {
    return this.errors.some((entry) => entry.code === code);
  }

  /**
   * True when any envelope error names this refusal, either as its `code` or as its `reason`. The built cart sends
   * its refusals with only a generic code (our R21 asks for an additive `reason`).
   */
  hasReason(name) {
    return this.errors.some((entry) => entry.code === name || entry.reason === name);
  }
}
