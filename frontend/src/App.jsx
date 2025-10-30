import { useState, useRef, useEffect } from 'react'
import './App.css'

function App() {
  const [messages, setMessages] = useState([
    {
      id: 1,
      type: 'assistant',
      content: 'Hello! I\'m your SQL Agent. Ask me anything about your database in plain English!',
      timestamp: new Date()
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [pendingConfirmation, setPendingConfirmation] = useState(null);
  const [showHistory, setShowHistory] = useState(false);
  const [transactionHistory, setTransactionHistory] = useState([]);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Create a new session on mount
  useEffect(() => {
    createNewSession();
  }, []);

  const createNewSession = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/session/new', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      const data = await response.json();
      if (data.success) {
        setSessionId(data.sessionId);
        console.log('New session created:', data.sessionId);
      }
    } catch (error) {
      console.error('Failed to create session:', error);
    }
  };

  const clearConversation = () => {
    setMessages([
      {
        id: Date.now(),
        type: 'assistant',
        content: 'Conversation cleared. Starting fresh! Ask me anything about your database.',
        timestamp: new Date()
      }
    ]);
    createNewSession();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = {
      id: Date.now(),
      type: 'user',
      content: input.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('http://localhost:3000/api/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          question: userMessage.content,
          sessionId: sessionId
        }),
      });

      const data = await response.json();

      if (data.success) {
        // Update session ID if it was created/changed
        if (data.sessionId && data.sessionId !== sessionId) {
          setSessionId(data.sessionId);
        }

        // Handle confirmation request for write operations
        if (data.requiresConfirmation) {
          setPendingConfirmation({
            question: data.question,
            sql: data.sql.query,
            params: data.sql.params,
            explain: data.sql.explain,
            operation: data.operation,
            affectedRecords: data.affectedRecords
          });

          const confirmMessage = {
            id: Date.now() + 1,
            type: 'confirmation',
            content: data.warning,
            sql: data.sql,
            operation: data.operation,
            affectedRecords: data.affectedRecords,
            timestamp: new Date()
          };
          setMessages(prev => [...prev, confirmMessage]);
        } else {
          // Normal response
          const assistantMessage = {
            id: Date.now() + 1,
            type: 'assistant',
            content: data.interpretation,
            sql: data.sql,
            results: data.results,
            conversationContext: data.conversationContext,
            security: data.security,
            executionConfirmed: data.executionConfirmed,
            timestamp: new Date()
          };
          setMessages(prev => [...prev, assistantMessage]);
        }
      } else {
        const errorMessage = {
          id: Date.now() + 1,
          type: 'error',
          content: data.error || 'Something went wrong',
          detail: data.detail,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, errorMessage]);
      }
    } catch (error) {
      const errorMessage = {
        id: Date.now() + 1,
        type: 'error',
        content: 'Failed to connect to the server',
        detail: error.message,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!pendingConfirmation) return;

    setIsLoading(true);

    try {
      const response = await fetch('http://localhost:3000/api/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          question: pendingConfirmation.question,
          sessionId: sessionId,
          confirmExecution: true,
          pendingQuery: pendingConfirmation
        }),
      });

      const data = await response.json();

      if (data.success) {
        const assistantMessage = {
          id: Date.now() + 1,
          type: 'assistant',
          content: data.interpretation,
          sql: data.sql,
          results: data.results,
          executionConfirmed: true,
          transactionId: data.transactionId,
          canRollback: data.canRollback,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, assistantMessage]);
        
        // Refresh transaction history
        fetchTransactionHistory();
      } else {
        const errorMessage = {
          id: Date.now() + 1,
          type: 'error',
          content: data.error || 'Execution failed',
          detail: data.detail,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, errorMessage]);
      }
    } catch (error) {
      const errorMessage = {
        id: Date.now() + 1,
        type: 'error',
        content: 'Failed to execute operation',
        detail: error.message,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setPendingConfirmation(null);
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    const cancelMessage = {
      id: Date.now() + 1,
      type: 'assistant',
      content: 'Operation cancelled. No changes were made to the database.',
      timestamp: new Date()
    };
    setMessages(prev => [...prev, cancelMessage]);
    setPendingConfirmation(null);
  };

  const fetchTransactionHistory = async () => {
    if (!sessionId) return;

    try {
      const response = await fetch(`http://localhost:3000/api/session/${sessionId}/transactions?limit=20`);
      const data = await response.json();
      
      if (data.success) {
        setTransactionHistory(data.transactions);
      }
    } catch (error) {
      console.error('Failed to fetch transaction history:', error);
    }
  };

  const handleRollback = async (transactionId) => {
    if (!window.confirm('Are you sure you want to undo this operation? This will reverse the changes made.')) {
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`http://localhost:3000/api/session/${sessionId}/rollback/${transactionId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      if (data.success) {
        const successMessage = {
          id: Date.now() + 1,
          type: 'assistant',
          content: data.message,
          rollback: true,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, successMessage]);
        
        // Refresh transaction history
        fetchTransactionHistory();
      } else {
        const errorMessage = {
          id: Date.now() + 1,
          type: 'error',
          content: 'Rollback failed',
          detail: data.detail,
          timestamp: new Date()
        };
        setMessages(prev => [...prev, errorMessage]);
      }
    } catch (error) {
      const errorMessage = {
        id: Date.now() + 1,
        type: 'error',
        content: 'Failed to rollback operation',
        detail: error.message,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleHistory = () => {
    setShowHistory(!showHistory);
    if (!showHistory) {
      fetchTransactionHistory();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl h-[90vh] bg-white rounded-2xl shadow-lg border border-gray-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-blue-500 text-white p-6 shadow-md">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-3xl font-bold mb-2">Prompt Chat</h1>
              {/* <p className="text-blue-50 text-sm">Ask questions about your database in natural language</p>
              {sessionId && (
                <p className="text-blue-100 text-xs mt-1 font-mono">Session: {sessionId.slice(-8)}</p>
              )} */}
            </div>
            <button
              onClick={clearConversation}
              disabled={isLoading}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Clear Chat
            </button>
            <button
              onClick={toggleHistory}
              disabled={isLoading}
              className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {showHistory ? 'Hide' : 'Show'} History
            </button>
          </div>
        </div>

        {/* Transaction History Panel */}
        {showHistory && (
          <div className="bg-purple-50 border-b border-purple-200 p-4">
            <h3 className="font-semibold text-purple-900 mb-3 flex items-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Transaction History (Recent {transactionHistory.length})
            </h3>
            
            {transactionHistory.length === 0 ? (
              <p className="text-sm text-purple-700">No write operations yet. Insert, update, or delete data to see history.</p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {transactionHistory.map((txn) => (
                  <div key={txn.id} className="bg-white rounded-lg p-3 border border-purple-200 flex items-center justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                          txn.operation === 'INSERT' ? 'bg-green-100 text-green-800' :
                          txn.operation === 'UPDATE' ? 'bg-blue-100 text-blue-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {txn.operation}
                        </span>
                        <span className="text-xs text-gray-600">
                          {new Date(txn.timestamp).toLocaleString()}
                        </span>
                        <span className="text-xs text-gray-500">
                          ({txn.affectedRows} row{txn.affectedRows !== 1 ? 's' : ''})
                        </span>
                      </div>
                    </div>
                    {txn.canRollback && (
                      <button
                        onClick={() => handleRollback(txn.id)}
                        disabled={isLoading}
                        className="bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                        </svg>
                        Undo
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto px-4 py-6 bg-gray-50">
        <div className="max-w-4xl mx-auto space-y-6">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-3xl rounded-2xl px-6 py-4 shadow-sm ${
                  message.type === 'user'
                    ? 'bg-blue-500 text-white'
                    : message.type === 'error'
                    ? 'bg-red-100 border border-red-300 text-red-800'
                    : message.type === 'confirmation'
                    ? 'bg-amber-50 border border-amber-300 text-amber-900'
                    : 'bg-white border border-gray-200 text-gray-800'
                }`}
              >
                {/* Message Content */}
                <div className="space-y-3">
                  {/* Confirmation Request */}
                  {message.type === 'confirmation' && (
                    <div>
                      <div className="flex items-center gap-2 mb-3">
                        <svg className="w-5 h-5 text-amber-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                        <h3 className="font-bold text-lg">Confirmation Required</h3>
                      </div>
                      <p className="text-sm mb-3">{message.content}</p>
                      
                      {/* Operation Details */}
                      <div className="bg-white rounded-lg p-3 mb-3 border border-amber-200">
                        <div className="text-xs space-y-1">
                          <div><span className="font-semibold">Operation:</span> {message.operation}</div>
                          <div><span className="font-semibold">Estimated Records Affected:</span> {message.affectedRecords}</div>
                          {message.sql && (
                            <div className="mt-2">
                              <span className="font-semibold">SQL Query:</span>
                              <code className="block mt-1 text-xs bg-gray-50 p-2 rounded text-gray-700">{message.sql.query}</code>
                            </div>
                          )}
                        </div>
                      </div>
                      
                      {/* Confirmation Buttons */}
                      <div className="flex gap-2">
                        <button
                          onClick={handleConfirm}
                          disabled={isLoading || !pendingConfirmation}
                          className="flex-1 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          ✓ Confirm & Execute
                        </button>
                        <button
                          onClick={handleCancel}
                          disabled={isLoading}
                          className="flex-1 bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          ✗ Cancel
                        </button>
                      </div>
                    </div>
                  )}
                  
                 
                  {message.conversationContext?.isFollowUp && (
                    <div className="flex items-center gap-2 text-xs text-blue-600 bg-blue-50 px-3 py-1 rounded-md mb-2">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                      <span>Follow-up question (using context from {message.conversationContext.historyCount} previous queries)</span>
                    </div>
                  )}
                  
                 
                  {message.security?.sensitiveDataDetected && (
                    <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 px-3 py-1 rounded-md mb-2 border border-amber-200">
                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 1.944A11.954 11.954 0 012.166 5C2.056 5.649 2 6.319 2 7c0 5.225 3.34 9.67 8 11.317C14.66 16.67 18 12.225 18 7c0-.682-.057-1.35-.166-2.001A11.954 11.954 0 0110 1.944zM11 14a1 1 0 11-2 0 1 1 0 012 0zm0-7a1 1 0 10-2 0v3a1 1 0 102 0V7z" clipRule="evenodd" />
                      </svg>
                      <span>{message.security.message}</span>
                    </div>
                  )}
                  
                  {/* Regular message content (skip for confirmation type) */}
                  {message.type !== 'confirmation' && (
                    <>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
                      
                      {/* Undo button for executed write operations */}
                      {message.canRollback && message.transactionId && (
                        <div className="mt-3 pt-3 border-t border-gray-200">
                          <button
                            onClick={() => handleRollback(message.transactionId)}
                            disabled={isLoading}
                            className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                            </svg>
                            Undo This Operation
                          </button>
                        </div>
                      )}
                    </>
                  )}
                  
                  {/* Error Detail */}
                  {message.detail && (
                    <div className="mt-2 p-3 bg-red-50 rounded-lg border border-red-200">
                      <p className="text-xs text-red-700">{message.detail}</p>
                    </div>
                  )}

                  {/* SQL Query */}
                  {/* {message.sql && (
                    <div className="mt-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs text-gray-600">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                        </svg>
                        <span>Generated SQL:</span>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                        <code className="text-xs text-green-700 font-mono">{message.sql.query}</code>
                        {message.sql.params && message.sql.params.length > 0 && (
                          <div className="mt-2 text-xs text-gray-600">
                            Params: {JSON.stringify(message.sql.params)}
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 italic">{message.sql.explain}</p>
                    </div>
                  )} */}

                  {/* Results Preview */}
                  {message.results && message.results.rowCount > 0 && (
                    <div className="mt-4 space-y-2">
                      <div className="flex items-center justify-between text-xs text-gray-600">
                        <span>Results ({message.results.rowCount} rows)</span>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 overflow-x-auto max-h-64 overflow-y-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-gray-300">
                              {message.results.fields?.map((field, idx) => (
                                <th key={idx} className="text-left px-3 py-2 text-gray-700 font-semibold">
                                  <div className="flex items-center gap-1">
                                    {field.name}
                                    {field.sensitive && (
                                      <svg className="w-3 h-3 text-amber-600" fill="currentColor" viewBox="0 0 20 20" title="Sensitive field - values masked">
                                        <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                                      </svg>
                                    )}
                                  </div>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {message.results.rows.slice(0, 25).map((row, idx) => (
                              <tr key={idx} className="border-b border-gray-200 hover:bg-gray-100">
                                {Object.values(row).map((value, cellIdx) => {
                                  const field = message.results.fields?.[cellIdx];
                                  const isMasked = field?.sensitive || (typeof value === 'string' && value.includes('*') && value.match(/^\w{2}\*+\w{2}$/));
                                  
                                  return (
                                    <td key={cellIdx} className={`px-3 py-2 ${isMasked ? 'text-amber-700 font-mono bg-amber-50' : 'text-gray-700'}`}>
                                      {value !== null && value !== undefined ? String(value) : '-'}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {message.results.rowCount > 25 && (
                          <p className="text-xs text-gray-500 mt-2 text-center">
                            ... and {message.results.rowCount - 25} more rows
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Timestamp */}
                <div className={`mt-2 text-xs ${message.type === 'user' ? 'text-blue-100' : 'text-gray-500'}`}>
                  {message.timestamp.toLocaleTimeString()}
                </div>
              </div>
            </div>
          ))}

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-white border border-gray-200 rounded-2xl px-6 py-4 shadow-sm">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-2 h-2 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                  <span className="text-sm text-gray-600">Thinking...</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input Form */}
      <div className="border-t border-gray-200 bg-white shadow-md">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <form onSubmit={handleSubmit} className="flex gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
             
              disabled={isLoading}
              className="flex-1 bg-gray-50 border border-gray-300 rounded-xl px-6 py-3 text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="bg-blue-500 hover:bg-blue-600 text-white px-8 py-3 rounded-xl font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-md"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              </svg>
              Send
            </button>
          </form>

          {/* Example Questions */}
          {/* <div className="mt-3 flex flex-wrap gap-2">
            <span className="text-xs text-gray-500">Try:</span>
            {['Show me all customers', 'Total orders last month', 'Top selling products'].map((example, idx) => (
              <button
                key={idx}
                onClick={() => setInput(example)}
                disabled={isLoading}
                className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1 rounded-full border border-gray-300 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {example}
              </button>
            ))}
          </div> */}
        </div>
      </div>
      </div>
    </div>
  )
}

export default App
