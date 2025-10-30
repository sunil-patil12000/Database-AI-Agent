const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { getDatabaseSchema, validateSQLAgainstSchema, executeQuery } = require('./schemaValidator');
const { generateSQLFromQuestion, interpretResults } = require('./llmAgent');
const { conversationMemory } = require('./conversationMemory');
const { sanitizeResults, sanitizeFields, detectSensitiveQuery } = require('./sanitizer');
const { transactionHistory } = require('./transactionHistory');

const app = express();
const port = process.env.PORT || 3000;







app.use(cors());
app.use(express.json());






let schemaCache = null;
let schemaCacheTime = null;
const SCHEMA_CACHE_TTL = 5 * 60 * 1000; // 5 minutes


async function getSchema() {
  const now = Date.now();
  if (schemaCache && schemaCacheTime && (now - schemaCacheTime < SCHEMA_CACHE_TTL)) {
    return schemaCache;
  }
  
  schemaCache = await getDatabaseSchema();
  schemaCacheTime = now;
  return schemaCache;
}

app.get('/', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'PromptQL SQL Agent',
    version: '1.0.0',
    features: ['conversation-memory', 'context-aware-queries'],
    endpoints: {
      query: 'POST /api/query',
      schema: 'GET /api/schema',
      newSession: 'POST /api/session/new',
      sessionHistory: 'GET /api/session/:sessionId/history',
      clearSession: 'DELETE /api/session/:sessionId',
      sessionStats: 'GET /api/session/stats'
    }
  });
});


app.get('/api/schema', async (req, res) => {
  try {
    const schema = await getSchema();
    res.json({
      success: true,
      schema,
      tables: Object.keys(schema),
      columnCount: Object.values(schema).reduce((sum, cols) => sum + cols.length, 0)
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch schema',
      detail: error.message
    });
  }
});


app.post('/api/query', async (req, res) => {
  try {
    const { question, sessionId, confirmExecution, pendingQuery } = req.body;
    
    
    if (confirmExecution && pendingQuery) {
      console.log(`\nExecuting confirmed ${pendingQuery.operation} [Session: ${sessionId}]`);
      
      const schema = await getSchema();
      const validation = validateSQLAgainstSchema(pendingQuery.sql, schema, true);
      
      if (!validation.valid) {
        return res.status(400).json({
          success: false,
          error: 'Invalid SQL query',
          detail: validation.error,
          sessionId
        });
      }
      
     
      const transactionId = await transactionHistory.recordTransaction(
        sessionId,
        pendingQuery.operation,
        pendingQuery.sql,
        pendingQuery.params
      );
      
      const queryResults = await executeQuery(pendingQuery.sql, pendingQuery.params);
      
      if (!queryResults.success) {
        return res.status(500).json({
          success: false,
          error: 'Query execution failed',
          detail: queryResults.error,
          sql: pendingQuery.sql,
          params: pendingQuery.params,
          sessionId
        });
      }
      
      // Mark transaction as completed
      transactionHistory.markCompleted(sessionId, transactionId, queryResults.rowCount);
      
      console.log(`✓ ${pendingQuery.operation} executed successfully (${queryResults.rowCount} rows affected)`);
      console.log(`✓ Transaction recorded: ${transactionId}`);
      
      return res.json({
        success: true,
        sessionId,
        question: pendingQuery.question,
        sql: {
          query: pendingQuery.sql,
          params: pendingQuery.params,
          explain: pendingQuery.explain
        },
        results: queryResults,
        interpretation: `Successfully executed ${pendingQuery.operation}. ${queryResults.rowCount} row(s) affected. You can undo this operation if needed.`,
        executionConfirmed: true,
        transactionId,
        canRollback: true,
        timestamp: new Date().toISOString()
      });
    }
    
    // Validate input
    if (!question || typeof question !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Missing or invalid "question" field in request body'
      });
    }
    
    if (question.length > 500) {
      return res.status(400).json({
        success: false,
        error: 'Question is too long (max 500 characters)'
      });
    }

    // Get or create session
    let currentSessionId = sessionId;
    if (!currentSessionId || !conversationMemory.getSession(currentSessionId)) {
      currentSessionId = conversationMemory.createSession();
      console.log(` Created new session: ${currentSessionId}`);
    }
    
    console.log(`\nProcessing question: "${question}" [Session: ${currentSessionId}]`);
    
    // Step 1: Get database schema
    const schema = await getSchema();
    console.log(`✓ Schema loaded (${Object.keys(schema).length} tables)`);
    
    // Step 2: Get conversation context
    const conversationContext = conversationMemory.getContext(currentSessionId, 3);
    if (conversationContext) {
      console.log(`Using conversation context (${conversationContext.historyCount} previous queries)`);
      const isFollowUp = conversationMemory.isFollowUpQuestion(question, conversationContext);
      if (isFollowUp) {
        console.log(`Detected follow-up question`);
      }
    }
    
    // Step 3: Generate SQL from natural language with context
    const sqlResult = await generateSQLFromQuestion(question, schema, conversationContext);
    
    if (!sqlResult.success) {
      return res.status(500).json({
        success: false,
        error: 'Failed to generate SQL',
        detail: sqlResult.error,
        sessionId: currentSessionId
      });
    }
    
    console.log(`✓ Generated SQL: ${sqlResult.sql}`);
    console.log(`✓ Parameters: ${JSON.stringify(sqlResult.params)}`);
    console.log(`✓ Explanation: ${sqlResult.explain}`);
    
    // Step 4: Check if this is a write operation that needs confirmation
    if (sqlResult.requiresConfirmation) {
      console.log(`⚠️  Write operation detected, requesting user confirmation`);
      return res.json({
        success: true,
        requiresConfirmation: true,
        sessionId: currentSessionId,
        question,
        sql: {
          query: sqlResult.sql,
          params: sqlResult.params,
          explain: sqlResult.explain
        },
        operation: sqlResult.operation,
        affectedRecords: sqlResult.affectedRecords,
        warning: `This operation will ${sqlResult.operation.toLowerCase()} data in your database. Please confirm to proceed.`,
        timestamp: new Date().toISOString()
      });
    }
    
    // Step 5: Validate SQL against schema
    const validation = validateSQLAgainstSchema(sqlResult.sql, schema);
    
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: 'Invalid SQL query',
        detail: validation.error,
        generatedSQL: sqlResult.sql,
        sessionId: currentSessionId
      });
    }
    
    console.log(`✓ SQL validation passed`);
    
    // Step 5: Execute the query
    const queryResults = await executeQuery(sqlResult.sql, sqlResult.params);
    
    if (!queryResults.success) {
      return res.status(500).json({
        success: false,
        error: 'Query execution failed',
        detail: queryResults.error,
        sql: sqlResult.sql,
        params: sqlResult.params,
        sessionId: currentSessionId
      });
    }
    
    console.log(`✓ Query executed (${queryResults.rowCount} rows)`);
    
  
    const sensitiveCheck = detectSensitiveQuery(sqlResult.sql);
    if (sensitiveCheck.hasSensitiveData) {
      console.log(`Sensitive data detected, applying sanitization`);
      sensitiveCheck.warnings.forEach(warning => console.log(`   - ${warning}`));
    }
    

    const sanitizedResults = sanitizeResults(queryResults);
    const sanitizedFields = sanitizeFields(queryResults.fields);
    
   
    const interpretation = await interpretResults(
      question,
      sqlResult.sql,
      sanitizedResults
    );
    
    console.log(`Results interpreted`);
    console.log(`Summary: ${interpretation}\n`);
    

    conversationMemory.addToHistory(
      currentSessionId,
      question,
      sqlResult,
      sanitizedResults,
      interpretation
    );
    
    
    res.json({
      success: true,
      sessionId: currentSessionId,
      question,
      sql: {
        query: sqlResult.sql,
        params: sqlResult.params,
        explain: sqlResult.explain
      },
      results: {
        rows: sanitizedResults.rows,
        rowCount: sanitizedResults.rowCount,
        fields: sanitizedFields
      },
      interpretation,
      conversationContext: conversationContext ? {
        historyCount: conversationContext.historyCount,
        isFollowUp: conversationMemory.isFollowUpQuestion(question, conversationContext)
      } : null,
      security: sensitiveCheck.hasSensitiveData ? {
        sensitiveDataDetected: true,
        message: 'Sensitive fields have been masked for security'
      } : null,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error processing query:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      detail: error.message
    });
  }
});

/**
 * Create a new session
 */
app.post('/api/session/new', (req, res) => {
  const sessionId = conversationMemory.createSession();
  res.json({
    success: true,
    sessionId,
    message: 'New conversation session created'
  });
});

/**
 * Get transaction history for a session
 */
app.get('/api/session/:sessionId/transactions', (req, res) => {
  const { sessionId } = req.params;
  const limit = parseInt(req.query.limit) || 10;
  
  try {
    const history = transactionHistory.getHistory(sessionId, limit);
    res.json({
      success: true,
      sessionId,
      transactions: history,
      count: history.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch transaction history',
      detail: error.message
    });
  }
});

/**
 * Rollback a transaction
 */
app.post('/api/session/:sessionId/rollback/:transactionId', async (req, res) => {
  const { sessionId, transactionId } = req.params;
  
  try {
    const result = await transactionHistory.rollback(sessionId, transactionId);
    
    res.json({
      success: true,
      sessionId,
      transactionId,
      operation: result.operation,
      affectedRows: result.affectedRows,
      originalAffectedRows: result.originalAffectedRows,
      message: `Successfully rolled back ${result.operation} operation. ${result.affectedRows} row(s) restored.`
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Rollback failed',
      detail: error.message
    });
  }
});

/**
 * Get session history
 */
app.get('/api/session/:sessionId/history', (req, res) => {
  const { sessionId } = req.params;
  const history = conversationMemory.getFullHistory(sessionId);
  
  if (!history) {
    return res.status(404).json({
      success: false,
      error: 'Session not found or expired'
    });
  }
  
  // Sanitize history before sending
  const { sanitizeHistory } = require('./sanitizer');
  const sanitizedHistory = sanitizeHistory(history);
  
  res.json({
    success: true,
    sessionId,
    history: sanitizedHistory,
    count: sanitizedHistory.length
  });
});

/**
 * Clear session history
 */
app.delete('/api/session/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const deleted = conversationMemory.clearSession(sessionId);
  
  res.json({
    success: deleted,
    message: deleted ? 'Session cleared successfully' : 'Session not found'
  });
});

/**
 * Get memory stats
 */
app.get('/api/session/stats', (req, res) => {
  const stats = conversationMemory.getStats();
  res.json({
    success: true,
    stats
  });
});

/**
 * Error handling middleware
 */
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    detail: err.message
  });
});

// Start the server
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);

});