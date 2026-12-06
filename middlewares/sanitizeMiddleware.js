import { sanitizePayload } from '../utils/sanitize.js';

export const sanitizeRequestMiddleware = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizePayload(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const cleanQuery = sanitizePayload(req.query);
    Object.keys(req.query).forEach((k) => {
      if (!(k in cleanQuery)) {
        delete req.query[k];
      } else {
        req.query[k] = cleanQuery[k];
      }
    });
  }
  next();
};
