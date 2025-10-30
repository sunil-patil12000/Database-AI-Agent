

class ConversationMemory {
  constructor(maxHistoryPerSession = 10, sessionTTL = 30 * 60 * 1000) {
    
    this.sessions = new Map();
    this.maxHistoryPerSession = maxHistoryPerSession;
    this.sessionTTL = sessionTTL; // 30 minutes default
    
   
    setInterval(() => this.cleanupExpiredSessions(), 5 * 60 * 1000);
  }

  
  generateSessionId() {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }


  getSession(sessionId) {
    if (!sessionId || !this.sessions.has(sessionId)) {
      return null;
    }

    const session = this.sessions.get(sessionId);
    
    // Check if session has expired
    const now = Date.now();
    if (now - session.lastAccessTime > this.sessionTTL) {
      this.sessions.delete(sessionId);
      return null;
    }

    // Update last access time
    session.lastAccessTime = now;
    return session;
  }

  /**
   * Create a new session
   */
  createSession() {
    const sessionId = this.generateSessionId();
    const session = {
      id: sessionId,
      history: [],
      createdAt: Date.now(),
      lastAccessTime: Date.now()
    };
    
    this.sessions.set(sessionId, session);
    return sessionId;
  }

  /**
   * Add a query-response pair to conversation history
   */
  addToHistory(sessionId, query, sqlResult, queryResults, interpretation) {
    const session = this.getSession(sessionId);
    if (!session) {
      return false;
    }

    const entry = {
      timestamp: Date.now(),
      question: query,
      sql: {
        query: sqlResult.sql,
        params: sqlResult.params,
        explain: sqlResult.explain
      },
      results: {
        rowCount: queryResults.rowCount,
        fields: queryResults.fields,
        sampleRows: queryResults.rows.slice(0, 3) // Store only first 3 rows for context
      },
      interpretation
    };

    session.history.push(entry);

    // Keep only the last N entries
    if (session.history.length > this.maxHistoryPerSession) {
      session.history.shift();
    }

    return true;
  }

  /**
   * Get conversation context for a session
   * Returns formatted history for LLM context
   */
  getContext(sessionId, lastN = 3) {
    const session = this.getSession(sessionId);
    if (!session || session.history.length === 0) {
      return null;
    }

    // Get last N entries
    const recentHistory = session.history.slice(-lastN);
    
    // Format for LLM prompt
    const contextStr = recentHistory.map((entry, idx) => {
      return `
Previous Query ${idx + 1}:
Question: "${entry.question}"
SQL: ${entry.sql.query}
Result: ${entry.interpretation}
(Returned ${entry.results.rowCount} rows)
`;
    }).join('\n');

    return {
      contextStr,
      historyCount: session.history.length,
      recentQuestions: recentHistory.map(e => e.question),
      lastQuery: recentHistory[recentHistory.length - 1]
    };
  }

  /**
   * Get full history for a session
   */
  getFullHistory(sessionId) {
    const session = this.getSession(sessionId);
    return session ? session.history : [];
  }

  /**
   * Clear a session's history
   */
  clearSession(sessionId) {
    return this.sessions.delete(sessionId);
  }

  /**
   * Cleanup expired sessions
   */
  cleanupExpiredSessions() {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.lastAccessTime > this.sessionTTL) {
        this.sessions.delete(sessionId);
      }
    }
  }

  /**
   * Get session stats
   */
  getStats() {
    return {
      activeSessions: this.sessions.size,
      sessions: Array.from(this.sessions.entries()).map(([id, session]) => ({
        id,
        historyLength: session.history.length,
        createdAt: new Date(session.createdAt),
        lastAccessTime: new Date(session.lastAccessTime)
      }))
    };
  }

  /**
   * Detect if the current query is a follow-up question
   */
  isFollowUpQuestion(question, context) {
    if (!context) return false;

    const followUpIndicators = [
      /^(what about|how about|and|also|show me more|what if)/i,
      /^(those|these|that|this|them|it)/i,
      /(same|previous|last|earlier)/i,
      /^(more|other|another)/i,
      /^(compare|difference|vs)/i
    ];

    return followUpIndicators.some(pattern => pattern.test(question));
  }
}

// Create singleton instance
const conversationMemory = new ConversationMemory();

module.exports = {
  ConversationMemory,
  conversationMemory
};
