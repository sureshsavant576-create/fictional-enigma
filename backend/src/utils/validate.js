const { ValidationError } = require('./errors');

/**
 * Creates Express middleware that validates req[source] against a Zod schema.
 */
function validate(schema, source = 'body') {
  return function validateRequest(req, _res, next) {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(new ValidationError('Request validation failed', details));
    }
    req[source] = result.data;
    return next();
  };
}

module.exports = validate;
