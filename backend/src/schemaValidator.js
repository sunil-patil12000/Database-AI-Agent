const pool = require('./db');

/**
 * Fetches the database schema (tables and columns) to provide context to the LLM
 * @returns {Promise<Object>} Schema object with tables and their columns
 */
async function getDatabaseSchema() {
  try {
    const query = `
      SELECT 
        TABLE_NAME as table_name,
        COLUMN_NAME as column_name,
        DATA_TYPE as data_type,
        IS_NULLABLE as is_nullable
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
      ORDER BY TABLE_NAME, ORDINAL_POSITION;
    `;
    
    const [rows] = await pool.query(query);
    
    // Group columns by table
    const schema = {};
    rows.forEach(row => {
      if (!schema[row.table_name]) {
        schema[row.table_name] = [];
      }
      schema[row.table_name].push({
        name: row.column_name,
        type: row.data_type,
        nullable: row.is_nullable === 'YES'
      });
    });
    
    return schema;
  } catch (error) {
    console.error('Error fetching schema:', error);
    throw new Error('Failed to fetch database schema');
  }
}

/**
 * Validates if SQL query only accesses allowed tables and columns
 * @param {string} sql - SQL query to validate
 * @param {Object} schema - Database schema
 * @param {boolean} allowWrite - Whether to allow INSERT/UPDATE/DELETE operations
 * @returns {Object} { valid: boolean, error?: string, isWriteOperation?: boolean }
 */
function validateSQLAgainstSchema(sql, schema, allowWrite = false) {
  const sqlUpper = sql.toUpperCase();
  
  // Check for multiple statements (semicolon not at the end)
  const trimmedSql = sql.trim();
  const semicolonIndex = trimmedSql.indexOf(';');
  if (semicolonIndex !== -1 && semicolonIndex < trimmedSql.length - 1) {
    return { 
      valid: false, 
      error: 'Multiple SQL statements are not allowed. Please provide a single statement.' 
    };
  }
  
  // Check for dangerous destructive operations (never allowed)
  const dangerousOps = ['DROP', 'ALTER', 'TRUNCATE', 'CREATE TABLE', 'GRANT', 'REVOKE'];
  for (const op of dangerousOps) {
    if (sqlUpper.includes(op)) {
      return { valid: false, error: `Dangerous operation not allowed: ${op}` };
    }
  }
  
  // Check for write operations that require confirmation
  const writeOps = ['INSERT', 'UPDATE', 'DELETE'];
  let isWriteOperation = false;
  for (const op of writeOps) {
    if (sqlUpper.includes(op)) {
      isWriteOperation = true;
      if (!allowWrite) {
        return { 
          valid: false, 
          error: `Write operation (${op}) requires user confirmation`,
          isWriteOperation: true
        };
      }
      break;
    }
  }
  
  // For SELECT queries, validate it's actually a SELECT
  if (!isWriteOperation && !sqlUpper.includes('SELECT')) {
    return { valid: false, error: 'Query must be a SELECT, INSERT, UPDATE, or DELETE statement' };
  }
  
  // Check for unmatched parentheses
  const openParens = (sql.match(/\(/g) || []).length;
  const closeParens = (sql.match(/\)/g) || []).length;
  if (openParens !== closeParens) {
    return { valid: false, error: 'Unmatched parentheses in SQL query' };
  }
  
  // Extract table names from FROM, JOIN, INSERT INTO, UPDATE, DELETE FROM clauses
  const tablePattern = /(?:FROM|JOIN|INTO|UPDATE|DELETE\s+FROM)\s+([a-z_][a-z0-9_]*)/gi;
  const matches = [...sql.matchAll(tablePattern)];
  
  for (const match of matches) {
    const tableName = match[1].toLowerCase();
    if (!schema[tableName]) {
      return { valid: false, error: `Table not found in schema: ${tableName}` };
    }
  }
  
  return { valid: true, isWriteOperation };
}

/**
 * Executes a parameterized SQL query safely
 * @param {string} sql - SQL query with placeholders (?, ?, etc.)
 * @param {Array} params - Parameters for the query
 * @returns {Promise<Object>} Query results
 */
async function executeQuery(sql, params = []) {
  try {
    const [rows, fields] = await pool.query(sql, params);
    return {
      success: true,
      rows: rows,
      rowCount: rows.length,
      fields: fields?.map(f => ({ name: f.name, type: f.type }))
    };
  } catch (error) {
    console.error('Query execution error:', error);
    return {
      success: false,
      error: error.message,
      detail: error.sqlMessage
    };
  }
}

module.exports = {
  getDatabaseSchema,
  validateSQLAgainstSchema,
  executeQuery
};
