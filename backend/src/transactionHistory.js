const pool = require('./db');

/**
 * Transaction History Manager
 * Tracks all write operations and enables rollback functionality
 */
class TransactionHistory {
  constructor() {
    // Store transaction history per session
    // Format: { sessionId: [{ id, timestamp, operation, sql, params, rollbackSql, rollbackParams, originalData }] }
    this.history = new Map();
    this.maxHistoryPerSession = 50; // Keep last 50 transactions per session
  }

  /**
   * Records a write operation before execution
   * @param {string} sessionId 
   * @param {string} operation - INSERT, UPDATE, DELETE
   * @param {string} sql 
   * @param {Array} params 
   * @returns {Promise<string>} Transaction ID
   */
  async recordTransaction(sessionId, operation, sql, params) {
    const transactionId = `txn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Capture original data for rollback
    let originalData = null;
    let rollbackSql = null;
    let rollbackParams = [];

    try {
      if (operation === 'UPDATE' || operation === 'DELETE') {
        // For UPDATE/DELETE, capture the current state
        const selectSql = this._generateSelectFromModification(sql, params);
        if (selectSql) {
          const [rows] = await pool.query(selectSql.sql, selectSql.params);
          originalData = rows;
        }
      }

      // Generate rollback SQL
      const rollback = this._generateRollbackSQL(operation, sql, params, originalData);
      rollbackSql = rollback.sql;
      rollbackParams = rollback.params;

    } catch (error) {
      console.error('Error recording transaction:', error);
      // Continue anyway - rollback might not be possible but operation should proceed
    }

    const transaction = {
      id: transactionId,
      timestamp: new Date().toISOString(),
      operation,
      sql,
      params,
      rollbackSql,
      rollbackParams,
      originalData,
      rolledBack: false
    };

    // Add to history
    if (!this.history.has(sessionId)) {
      this.history.set(sessionId, []);
    }

    const sessionHistory = this.history.get(sessionId);
    sessionHistory.unshift(transaction); // Add to front

    // Limit history size
    if (sessionHistory.length > this.maxHistoryPerSession) {
      sessionHistory.pop();
    }

    return transactionId;
  }

  /**
   * Mark transaction as completed with affected rows
   * @param {string} sessionId 
   * @param {string} transactionId 
   * @param {number} affectedRows 
   */
  markCompleted(sessionId, transactionId, affectedRows) {
    const sessionHistory = this.history.get(sessionId);
    if (!sessionHistory) return;

    const transaction = sessionHistory.find(t => t.id === transactionId);
    if (transaction) {
      transaction.completed = true;
      transaction.affectedRows = affectedRows;
    }
  }

  /**
   * Generate SELECT query to capture current state before modification
   * @param {string} sql - UPDATE or DELETE query
   * @param {Array} params 
   * @returns {Object|null} { sql, params }
   */
  _generateSelectFromModification(sql, params) {
    try {
      const sqlUpper = sql.toUpperCase();
      
      if (sqlUpper.includes('UPDATE')) {
        // Extract table name from UPDATE query
        const match = sql.match(/UPDATE\s+([a-z_][a-z0-9_]*)/i);
        if (!match) return null;
        
        const tableName = match[1];
        const whereMatch = sql.match(/WHERE\s+(.+?)(?:;|$)/is);
        
        if (whereMatch) {
          const whereClause = whereMatch[1];
          // Count parameters before WHERE to determine param offset
          const beforeWhere = sql.substring(0, sql.toUpperCase().indexOf('WHERE'));
          const paramsBeforeWhere = (beforeWhere.match(/\?/g) || []).length;
          const whereParams = params.slice(paramsBeforeWhere);
          
          return {
            sql: `SELECT * FROM ${tableName} WHERE ${whereClause}`,
            params: whereParams
          };
        } else {
          return {
            sql: `SELECT * FROM ${tableName}`,
            params: []
          };
        }
      } else if (sqlUpper.includes('DELETE')) {
        // Extract table name from DELETE query
        const match = sql.match(/DELETE\s+FROM\s+([a-z_][a-z0-9_]*)/i);
        if (!match) return null;
        
        const tableName = match[1];
        const whereMatch = sql.match(/WHERE\s+(.+?)(?:;|$)/is);
        
        if (whereMatch) {
          const whereClause = whereMatch[1];
          return {
            sql: `SELECT * FROM ${tableName} WHERE ${whereClause}`,
            params: params
          };
        } else {
          return {
            sql: `SELECT * FROM ${tableName}`,
            params: []
          };
        }
      }
    } catch (error) {
      console.error('Error generating SELECT:', error);
    }
    return null;
  }

  /**
   * Generate rollback SQL for an operation
   * @param {string} operation 
   * @param {string} sql 
   * @param {Array} params 
   * @param {Array} originalData 
   * @returns {Object} { sql, params }
   */
  _generateRollbackSQL(operation, sql, params, originalData) {
    try {
      if (operation === 'INSERT') {
        // For INSERT, rollback is DELETE
        const match = sql.match(/INSERT\s+INTO\s+([a-z_][a-z0-9_]*)\s*\(([^)]+)\)/i);
        if (!match) {
          return { sql: null, params: [] };
        }
        
        const tableName = match[1];
        const columns = match[2].split(',').map(c => c.trim());
        
        // Use all columns in WHERE clause for precise deletion
        const whereConditions = columns.map(col => `${col} = ?`).join(' AND ');
        
        return {
          sql: `DELETE FROM ${tableName} WHERE ${whereConditions}`,
          params: params // Same params as INSERT
        };
        
      } else if (operation === 'UPDATE' && originalData && originalData.length > 0) {
        // For UPDATE, rollback is UPDATE back to original values
        const match = sql.match(/UPDATE\s+([a-z_][a-z0-9_]*)\s+SET/i);
        if (!match) {
          return { sql: null, params: [] };
        }
        
        const tableName = match[1];
        const row = originalData[0];
        
        // Build SET clause from original data
        const setColumns = Object.keys(row).filter(k => k !== 'id');
        const setClause = setColumns.map(col => `${col} = ?`).join(', ');
        const setParams = setColumns.map(col => row[col]);
        
        // WHERE clause using ID or all original values
        let whereClause = 'id = ?';
        let whereParams = [row.id];
        
        if (!row.id) {
          // If no ID, use all columns
          whereClause = Object.keys(row).map(col => `${col} = ?`).join(' AND ');
          whereParams = Object.values(row);
        }
        
        return {
          sql: `UPDATE ${tableName} SET ${setClause} WHERE ${whereClause}`,
          params: [...setParams, ...whereParams]
        };
        
      } else if (operation === 'DELETE' && originalData && originalData.length > 0) {
        // For DELETE, rollback is INSERT
        const match = sql.match(/DELETE\s+FROM\s+([a-z_][a-z0-9_]*)/i);
        if (!match) {
          return { sql: null, params: [] };
        }
        
        const tableName = match[1];
        
        // Generate INSERT for each deleted row
        const insertStatements = originalData.map(row => {
          const columns = Object.keys(row);
          const columnList = columns.join(', ');
          const placeholders = columns.map(() => '?').join(', ');
          const values = Object.values(row);
          
          return {
            sql: `INSERT INTO ${tableName} (${columnList}) VALUES (${placeholders})`,
            params: values
          };
        });
        
        // For simplicity, return first row (most common case)
        // For multiple rows, we'd need to handle differently
        if (insertStatements.length > 0) {
          return insertStatements[0];
        }
      }
    } catch (error) {
      console.error('Error generating rollback SQL:', error);
    }
    
    return { sql: null, params: [] };
  }

  /**
   * Get transaction history for a session
   * @param {string} sessionId 
   * @param {number} limit 
   * @returns {Array}
   */
  getHistory(sessionId, limit = 10) {
    const sessionHistory = this.history.get(sessionId) || [];
    return sessionHistory
      .filter(t => t.completed && !t.rolledBack)
      .slice(0, limit)
      .map(t => ({
        id: t.id,
        timestamp: t.timestamp,
        operation: t.operation,
        affectedRows: t.affectedRows,
        canRollback: !!t.rollbackSql
      }));
  }

  /**
   * Rollback a transaction
   * @param {string} sessionId 
   * @param {string} transactionId 
   * @returns {Promise<Object>}
   */
  async rollback(sessionId, transactionId) {
    const sessionHistory = this.history.get(sessionId);
    if (!sessionHistory) {
      throw new Error('No transaction history found for this session');
    }

    const transaction = sessionHistory.find(t => t.id === transactionId);
    if (!transaction) {
      throw new Error('Transaction not found');
    }

    if (transaction.rolledBack) {
      throw new Error('Transaction already rolled back');
    }

    if (!transaction.rollbackSql) {
      throw new Error('Rollback not available for this transaction');
    }

    try {
      // Execute rollback SQL
      const [result] = await pool.query(transaction.rollbackSql, transaction.rollbackParams);
      
      // Mark as rolled back
      transaction.rolledBack = true;
      transaction.rollbackTimestamp = new Date().toISOString();
      transaction.rollbackAffectedRows = result.affectedRows;

      return {
        success: true,
        operation: transaction.operation,
        affectedRows: result.affectedRows,
        originalAffectedRows: transaction.affectedRows
      };
    } catch (error) {
      console.error('Rollback error:', error);
      throw new Error(`Rollback failed: ${error.message}`);
    }
  }

  /**
   * Clear history for a session
   * @param {string} sessionId 
   */
  clearSession(sessionId) {
    this.history.delete(sessionId);
  }

  /**
   * Get stats
   * @returns {Object}
   */
  getStats() {
    let totalTransactions = 0;
    let rolledBackCount = 0;

    for (const sessionHistory of this.history.values()) {
      totalTransactions += sessionHistory.length;
      rolledBackCount += sessionHistory.filter(t => t.rolledBack).length;
    }

    return {
      activeSessions: this.history.size,
      totalTransactions,
      rolledBackCount
    };
  }
}

// Singleton instance
const transactionHistory = new TransactionHistory();

module.exports = {
  transactionHistory
};
