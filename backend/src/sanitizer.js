/**
 * Data Sanitizer - Removes or masks sensitive information
 * Prevents passwords, API keys, tokens, and other sensitive data from being exposed
 */

// List of sensitive field names (case-insensitive)
const SENSITIVE_FIELDS = [
  'password',
  'passwd',
  'pwd',
  'secret',
  'token',
  'api_key',
  'apikey',
  'access_token',
  'refresh_token',
  'private_key',
  'privatekey',
  'auth_token',
  'authorization',
  'credit_card',
  'creditcard',
  'card_number',
  'cvv',
  'ssn',
  'social_security',
  'pin',
  'security_answer',
  'salt',
  'hash'
];

// List of sensitive patterns in field names
const SENSITIVE_PATTERNS = [
  /password/i,
  /passwd/i,
  /pwd/i,
  /secret/i,
  /token/i,
  /api[_-]?key/i,
  /private[_-]?key/i,
  /auth/i,
  /credit[_-]?card/i,
  /cvv/i,
  /ssn/i,
  /pin/i
];

/**
 * Check if a field name is sensitive
 */
function isSensitiveField(fieldName) {
  if (!fieldName) return false;
  
  const lowerFieldName = fieldName.toLowerCase();
  
  // Check exact matches
  if (SENSITIVE_FIELDS.includes(lowerFieldName)) {
    return true;
  }
  
  // Check pattern matches
  return SENSITIVE_PATTERNS.some(pattern => pattern.test(fieldName));
}

/**
 * Mask a sensitive value
 */
function maskValue(value) {
  if (value === null || value === undefined) {
    return null;
  }
  
  const strValue = String(value);
  
  // Show first 2 and last 2 characters if length > 6
  if (strValue.length > 6) {
    const first = strValue.substring(0, 2);
    const last = strValue.substring(strValue.length - 2);
    return `${first}${'*'.repeat(strValue.length - 4)}${last}`;
  }
  
  // Otherwise just mask everything
  return '*'.repeat(strValue.length);
}

/**
 * Sanitize a single row of data
 */
function sanitizeRow(row) {
  if (!row || typeof row !== 'object') {
    return row;
  }
  
  const sanitized = {};
  
  for (const [key, value] of Object.entries(row)) {
    if (isSensitiveField(key)) {
      sanitized[key] = maskValue(value);
    } else {
      sanitized[key] = value;
    }
  }
  
  return sanitized;
}

/**
 * Sanitize query results
 */
function sanitizeResults(results) {
  if (!results || !results.rows) {
    return results;
  }
  
  return {
    ...results,
    rows: results.rows.map(row => sanitizeRow(row))
  };
}

/**
 * Sanitize field definitions
 */
function sanitizeFields(fields) {
  if (!Array.isArray(fields)) {
    return fields;
  }
  
  return fields.map(field => {
    if (isSensitiveField(field.name)) {
      return {
        ...field,
        sensitive: true
      };
    }
    return field;
  });
}

/**
 * Check if SQL query attempts to access sensitive data
 */
function detectSensitiveQuery(sql) {
  const sqlLower = sql.toLowerCase();
  const warnings = [];
  
  for (const field of SENSITIVE_FIELDS) {
    if (sqlLower.includes(field)) {
      warnings.push(`Query contains reference to sensitive field: ${field}`);
    }
  }
  
  return {
    hasSensitiveData: warnings.length > 0,
    warnings
  };
}

/**
 * Sanitize conversation history
 */
function sanitizeHistory(history) {
  if (!Array.isArray(history)) {
    return history;
  }
  
  return history.map(entry => ({
    ...entry,
    results: entry.results ? {
      ...entry.results,
      sampleRows: entry.results.sampleRows?.map(row => sanitizeRow(row))
    } : entry.results
  }));
}

/**
 * Sanitize environment info for logging
 */
function sanitizeEnvForLog(env) {
  const sanitized = { ...env };
  
  for (const key in sanitized) {
    if (isSensitiveField(key)) {
      sanitized[key] = '[REDACTED]';
    }
  }
  
  return sanitized;
}

module.exports = {
  isSensitiveField,
  maskValue,
  sanitizeRow,
  sanitizeResults,
  sanitizeFields,
  detectSensitiveQuery,
  sanitizeHistory,
  sanitizeEnvForLog,
  SENSITIVE_FIELDS
};
