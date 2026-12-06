import mongoose from 'mongoose';

/**
 * Recursively strips MongoDB operator keys ($..., keys with dots) from plain objects
 * to prevent NoSQL operator injection.
 */
export const sanitizePayload = (input) => {
  if (Array.isArray(input)) {
    return input.map(sanitizePayload);
  }
  if (input && typeof input === 'object' && input.constructor === Object) {
    const clean = {};
    for (const [key, value] of Object.entries(input)) {
      if (key.startsWith('$') || key.includes('.')) continue;
      clean[key] = sanitizePayload(value);
    }
    return clean;
  }
  return input;
};

export const cleanString = (val, maxLen = 500) => {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
};

export const isValidObjectId = (id) => {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
};

export const escapeCsvCell = (value) => {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};
