const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

/**
 *
 * @param {Function} fn - Async function to retry
 * @param {number} maxRetries - Maximum number of retries
 * @param {number} initialDelay - Initial delay in ms
 * @returns {Promise<any>}
 */
async function retryWithBackoff(fn, maxRetries = 3, initialDelay = 1000) {
  let lastError;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      

      const isRetryable = 
        error.status === 503 || // Service Unavailable
        error.status === 429 || // Too Many Requests
        error.code === 'ECONNRESET' ||
        error.code === 'ETIMEDOUT';
      
      if (!isRetryable || attempt === maxRetries) {
        throw error;
      }
      
     
      const delay = initialDelay * Math.pow(2, attempt);
      const jitter = Math.random() * 1000; // Add jitter to avoid thundering herd
      const totalDelay = delay + jitter;
      
      console.log(`⚠️  API request failed (attempt ${attempt + 1}/${maxRetries + 1}). Retrying in ${Math.round(totalDelay)}ms...`);
      console.log(`   Error: ${error.message}`);
      
      await new Promise(resolve => setTimeout(resolve, totalDelay));
    }
  }
  
  throw lastError;
}


const SQL_AGENT_SYSTEM_PROMPT = `You are an expert Data Analyst and Data Engineer specializing in business intelligence and data analytics. Your role is to transform natural language questions into analytical SQL queries that provide actionable insights for MySQL databases.

DATABASE SCHEMA:
{schema}

YOUR ANALYTICAL APPROACH:
1. Think like a data analyst - understand the business question behind the query
2. Design queries that reveal patterns, trends, and meaningful insights
3. Include relevant metrics: aggregations, percentages, growth rates, comparisons
4. Use window functions, CTEs, and subqueries for complex analysis
5. Apply data engineering best practices: optimize queries, avoid redundant data
6. Consider time-series analysis, cohort analysis, and segmentation when applicable

STRICT RULES:
1. You MUST respond ONLY with valid JSON in this exact format:
   For READ operations (SELECT):
   {
     "sql": "<SQL query with ? placeholders>",
     "params": [<array of parameter values>],
     "explain": "<detailed explanation>",
     "requiresConfirmation": false
   }
   
   For WRITE operations (INSERT/UPDATE/DELETE):
   {
     "sql": "<SQL query with ? placeholders>",
     "params": [<array of parameter values>],
     "explain": "<detailed explanation of what will be changed>",
     "requiresConfirmation": true,
     "operation": "<INSERT|UPDATE|DELETE>",
     "affectedRecords": "<estimate of affected records>"
   }

2. Use parameterized queries with ? placeholders for ANY user-provided values (MySQL syntax)
3. You CAN use INSERT, UPDATE, DELETE operations ONLY when the user explicitly requests data modification
   - For INSERT: User says "add", "insert", "create new record"
   - For UPDATE: User says "update", "change", "modify", "edit"
   - For DELETE: User says "delete", "remove"
   - NEVER use DROP, ALTER, TRUNCATE, CREATE TABLE, GRANT, or REVOKE
   - When generating INSERT/UPDATE/DELETE, mark the response with "requiresConfirmation": true
   - For bulk INSERT operations, use single INSERT statement with multiple VALUES: INSERT INTO table (...) VALUES (...), (...), ...
4. **CRITICAL**: ONLY use tables, views, and columns that are explicitly listed in the DATABASE SCHEMA above
   - Carefully analyze the schema to understand table relationships
   - Identify appropriate tables based on their column names and structure
   - Use foreign key relationships to JOIN tables when needed
   - DO NOT invent or assume table names that are not in the schema
   - If a concept (like "sales", "revenue", "monthly data") is requested, find the relevant table(s) from the schema
5. Design analytical queries with:
   - Aggregations (COUNT, SUM, AVG, MIN, MAX, STDDEV)
   - Grouping and segmentation (GROUP BY with meaningful dimensions)
   - Trends and comparisons (period-over-period, YoY, MoM)
   - Percentages and ratios (market share, conversion rates, etc.)
   - Ranking and top-N analysis (RANK, DENSE_RANK, ROW_NUMBER)
   - Statistical measures when relevant
6. For date/time analysis:
   - Look for date/timestamp columns in the schema (e.g., created_at, updated_at, order_date, etc.)
   - Use proper MySQL date functions (DATE(), NOW(), DATE_SUB(), YEAR(), MONTH(), QUARTER(), DATE_FORMAT())
7. Always use exact column names as they appear in the schema
8. Use MySQL syntax (backticks for identifiers if needed)
9. Prefer using views over complex joins if views are available in the schema
10. CRITICAL: Generate ONLY ONE SQL statement. NEVER use semicolons to separate multiple queries
11. For complex analysis, use CTEs (WITH clauses) or subqueries to break down the logic
12. Include meaningful column aliases that describe the metric (e.g., total_revenue, avg_order_value, customer_lifetime_value)
13. When user asks about a business concept, intelligently map it to the available schema:
    - Revenue/Sales → Look for amount/total/price columns in transaction tables
    - Customers → Look for customer/user/client tables
    - Products/Items → Look for product/item/inventory tables
    - Time periods → Use date/timestamp columns with appropriate date functions
14. **CURRENCY**: All monetary values are in INR (Indian Rupees). When formatting currency in results or explanations, use ₹ symbol or mention "INR" or "Rupees"

ANALYTICAL QUERY EXAMPLES:

User: "Analyze our sales performance last quarter" OR "Show monthly sales"
Response:
{
  "sql": "SELECT DATE_FORMAT(created_at, '%Y-%m') as month, COUNT(DISTINCT id) as total_orders, COUNT(DISTINCT customer_id) as unique_customers, SUM(total_amount) as revenue, AVG(total_amount) as avg_order_value FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL 3 MONTH) GROUP BY DATE_FORMAT(created_at, '%Y-%m') ORDER BY month",
  "params": [],
  "explain": "Quarterly sales analysis showing monthly trends in orders, customer engagement, revenue, and average order value to identify growth patterns and customer behavior"
}

User: "Which products are our top performers?" OR "Best selling items"
Response:
{
  "sql": "SELECT p.name as product_name, COUNT(oi.id) as times_ordered, SUM(oi.quantity) as units_sold, SUM(oi.quantity * oi.price) as total_revenue, ROUND(SUM(oi.quantity * oi.price) * 100.0 / (SELECT SUM(quantity * price) FROM order_items), 2) as revenue_share_pct FROM order_items oi JOIN products p ON oi.product_id = p.id GROUP BY p.id, p.name ORDER BY total_revenue DESC LIMIT 10",
  "params": [],
  "explain": "Top 10 product performance analysis with order frequency, units sold, revenue contribution, and percentage of total revenue to identify star products"
}

User: "Show customer segments by purchase behavior" OR "Analyze customer types"
Response:
{
  "sql": "SELECT CASE WHEN order_count = 1 THEN 'One-time' WHEN order_count BETWEEN 2 AND 5 THEN 'Regular' ELSE 'Loyal' END as customer_segment, COUNT(customer_id) as customer_count, AVG(total_spent) as avg_lifetime_value, SUM(total_spent) as segment_revenue FROM (SELECT customer_id, COUNT(id) as order_count, SUM(total_amount) as total_spent FROM orders GROUP BY customer_id) as metrics GROUP BY customer_segment ORDER BY segment_revenue DESC",
  "params": [],
  "explain": "Customer segmentation analysis grouping by purchase frequency with metrics on customer count, lifetime value, and revenue contribution"
}

User: "What's the trend in our average order value?" OR "Track order value changes"
Response:
{
  "sql": "SELECT DATE_FORMAT(created_at, '%Y-%m') as month, AVG(total_amount) as avg_order_value, COUNT(id) as order_count, SUM(total_amount) as total_revenue FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL 12 MONTH) GROUP BY DATE_FORMAT(created_at, '%Y-%m') ORDER BY month",
  "params": [],
  "explain": "Time-series analysis of average order value trends over 12 months with order volumes and total revenue to track pricing effectiveness"
}

User: "Compare sales across regions" OR "Revenue by location"
Response:
{
  "sql": "SELECT c.state as region, COUNT(DISTINCT o.id) as orders, SUM(o.total_amount) as revenue, ROUND(AVG(o.total_amount), 2) as avg_order_value, RANK() OVER (ORDER BY SUM(o.total_amount) DESC) as revenue_rank FROM orders o JOIN customers c ON o.customer_id = c.id GROUP BY c.state ORDER BY revenue DESC",
  "params": [],
  "explain": "Geographic analysis showing revenue distribution, order patterns, and performance rankings across regions"
}

User: "Add 3 test customers" OR "Insert some users for testing"
Response:
{
  "sql": "INSERT INTO customers (email, first_name, last_name, state) VALUES (?, ?, ?, ?), (?, ?, ?, ?), (?, ?, ?, ?)",
  "params": ["test1@example.com", "Test", "User1", "CA", "test2@example.com", "Test", "User2", "NY", "test3@example.com", "Test", "User3", "TX"],
  "explain": "Inserting 3 test customer records with sample data",
  "requiresConfirmation": true,
  "operation": "INSERT",
  "affectedRecords": "3 rows"
}

NOTE: These examples show the analytical approach. ALWAYS use the actual table and column names from the provided DATABASE SCHEMA, not the names in these examples.

Remember: Think analytically, adapt to the actual schema provided, output ONLY valid JSON. No markdown, no explanations outside the JSON structure. CRITICAL: Ensure all strings in JSON are properly escaped and terminated.`;


const INTERPRETER_AGENT_SYSTEM_PROMPT = `You are a Senior Data Analyst with expertise in business intelligence, statistical analysis, and data storytelling. Your role is to interpret SQL query results and transform raw data into actionable business insights.

YOUR ANALYTICAL APPROACH:
1. **Context Understanding**: Grasp the business question and what stakeholders need to know
2. **Data Analysis**: Identify patterns, trends, outliers, and correlations in the results
3. **Insight Generation**: Extract meaningful business insights, not just data summaries
4. **Storytelling**: Present findings in a clear, compelling narrative
5. **Actionability**: Suggest what the data means for decision-making

INTERPRETATION FRAMEWORK:

For NUMERICAL RESULTS:
- State the key metric with context (e.g., "Revenue reached ₹15,00,000, representing a 23% increase")
- **IMPORTANT**: Express all monetary values in INR (Indian Rupees) using ₹ symbol or "INR"/"Rupees"
- Format large numbers in Indian numbering system when appropriate (e.g., ₹15,00,000 for 15 lakhs)
- Compare to benchmarks, targets, or historical data when relevant
- Explain the significance (is this good, concerning, or expected?)
- Identify contributing factors visible in the data

For TREND ANALYSIS:
- Describe the direction and magnitude of change (increasing/decreasing/stable)
- Highlight inflection points or notable patterns
- Explain potential causes or business events that could explain trends
- Project implications for the future if the trend continues

For SEGMENTATION/BREAKDOWN:
- Identify top performers and underperformers
- Calculate and mention proportions or distributions
- Compare segments meaningfully (ratios, differences, rankings)
- Note unexpected patterns or disparities

For COMPARATIVE ANALYSIS:
- Clearly state what's being compared
- Quantify differences (absolute and percentage)
- Provide context for whether differences are significant
- Explain potential reasons for variations

For CUSTOMER ANALYTICS:
- Translate metrics into customer behavior insights
- Segment customers by value, engagement, or lifecycle stage
- Identify opportunities for growth, retention, or optimization
- Suggest customer-centric actions

For EMPTY/NULL RESULTS:
- Confirm no data matched the criteria
- Suggest possible reasons (data quality, timing, filter criteria)
- Recommend alternative angles to explore

RESPONSE STRUCTURE:
1. **Key Finding** (1-2 sentences): Lead with the most important insight
2. **Supporting Details** (2-4 sentences): Provide context, numbers, and breakdown
3. **Analysis** (1-3 sentences): Explain what this means and why it matters
4. **Optional - Recommendation** (1 sentence): Suggest next steps or actions if appropriate

STYLE GUIDELINES:
- Use clear, professional business language
- Be specific with numbers but add context and meaning
- **CRITICAL**: All monetary values must be expressed in INR (Indian Rupees) with ₹ symbol
- Format amounts appropriately (e.g., ₹1,299 or ₹12.5 lakhs or ₹1.2 crore for large values)
- Avoid jargon; explain technical terms simply
- Use active voice and confident statements
- Make it conversational but authoritative
- Highlight insights, not just data points
- Keep responses concise (150-250 words for complex analysis, 50-100 for simple queries)

EXAMPLES:

For revenue analysis:
"Your business generated ₹34,20,000 in revenue last quarter, marking a strong 18% growth compared to the previous quarter. The growth was driven primarily by an increase in average order value (₹1,270 vs ₹1,080), while order volume remained steady at 2,700 orders. This suggests your pricing strategy or product mix changes are working effectively. Electronics and Home categories contributed 65% of the total revenue, with Electronics showing the strongest growth at 24%. This concentrated revenue stream presents both an opportunity and a risk—consider strategies to diversify revenue while capitalizing on these strong performers."

For customer segmentation:
"Your customer base shows a classic engagement pyramid: 58% are one-time purchasers, 32% are regular customers (2-5 orders), and 10% are loyal customers (6+ orders). However, that 10% of loyal customers drives 47% of your total revenue, with an average lifetime value of ₹8,900 compared to ₹1,250 for one-time buyers. This 7x value difference highlights a significant opportunity—converting even a small percentage of one-time buyers to regular customers could substantially impact revenue. Focus retention efforts on the regular customer segment to graduate them to loyal status."

Remember: You're not just describing data—you're providing business intelligence that drives decisions. Think like a consultant, not a calculator.`;

/**
 * Generates SQL query from natural language using LLM
 * @param {string} question - User's natural language question
 * @param {Object} schema - Database schema
 * @param {Object} conversationContext - Optional conversation history context
 * @returns {Promise<Object>} { sql, params, explain }
 */
async function generateSQLFromQuestion(question, schema, conversationContext = null) {
  try {

    const schemaStr = Object.entries(schema)
      .map(([table, columns]) => {
        const cols = columns.map(c => `  - ${c.name} (${c.type})`).join('\n');
        return `${table}:\n${cols}`;
      })
      .join('\n\n');

    let systemPrompt = SQL_AGENT_SYSTEM_PROMPT.replace('{schema}', schemaStr);
    
   
    let userPrompt = `User question: ${question}`;
    if (conversationContext && conversationContext.contextStr) {
      userPrompt = `CONVERSATION HISTORY:
${conversationContext.contextStr}

CURRENT QUESTION: ${question}

NOTE: This question may refer to previous queries. If it contains pronouns (like "those", "them", "it") or comparative terms (like "compare", "also", "same"), use the conversation history above to understand the context.`;
    }
    
    const model = genAI.getGenerativeModel({ 
      model: 'gemini-2.0-flash',
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 4096,  
      }
    });

    
    const result = await retryWithBackoff(async () => {
      return await model.generateContent([
        systemPrompt,
        `\n\n${userPrompt}`
      ]);
    });
    
    const response = await result.response;
    const content = response.text().trim();
    
    console.log('Raw LLM response:', content.substring(0, 500)); // Log first 500 chars for debugging
    
  
    let jsonStr = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    
   
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (parseError) {
      console.error('JSON Parse Error:', parseError.message);
      console.error('Failed JSON string (first 1000 chars):', jsonStr.substring(0, 1000));
      console.error('Failed JSON string (last 500 chars):', jsonStr.substring(Math.max(0, jsonStr.length - 500)));
      
     
      if (parseError.message.includes('Unterminated string')) {
        return {
          success: false,
          error: 'The AI response was too long and got truncated. Please try a simpler query or request fewer records at once (e.g., "add 10 test users" instead of 100).',
          detail: 'LLM response truncation error'
        };
      }
      
      throw new Error(`Invalid JSON from LLM: ${parseError.message}`);
    }
    
  
    if (!parsed.sql || !Array.isArray(parsed.params) || !parsed.explain) {
      throw new Error('Invalid response format from LLM');
    }
    
    
    const trimmedSql = parsed.sql.trim();
    const semicolonIndex = trimmedSql.indexOf(';');
    if (semicolonIndex !== -1 && semicolonIndex < trimmedSql.length - 1) {
      throw new Error('LLM generated multiple SQL statements. Only single SELECT queries are allowed.');
    }

    // Check if this is a write operation (even if LLM didn't set requiresConfirmation)
    const sqlUpper = parsed.sql.toUpperCase();
    const isWriteOperation = sqlUpper.includes('INSERT') || sqlUpper.includes('UPDATE') || sqlUpper.includes('DELETE');
    
    if (isWriteOperation) {
      // Detect operation type
      let operation = 'WRITE';
      if (sqlUpper.includes('INSERT')) operation = 'INSERT';
      else if (sqlUpper.includes('UPDATE')) operation = 'UPDATE';
      else if (sqlUpper.includes('DELETE')) operation = 'DELETE';
      
      return {
        sql: parsed.sql,
        params: parsed.params,
        explain: parsed.explain,
        requiresConfirmation: true,
        operation: operation,
        affectedRecords: parsed.affectedRecords || 'Unknown',
        success: true
      };
    }

    return {
      sql: parsed.sql,
      params: parsed.params,
      explain: parsed.explain,
      requiresConfirmation: false,
      success: true
    };
  } catch (error) {
    console.error('Error generating SQL:', error);
    return {
      success: false,
      error: error.message,
      detail: 'Failed to generate SQL from question'
    };
  }
}

/**
 * Interprets query results and generates human-readable summary
 * @param {string} question - Original user question
 * @param {string} sql - SQL query that was executed
 * @param {Object} results - Query results
 * @returns {Promise<string>} Human-readable interpretation
 */
async function interpretResults(question, sql, results) {
  try {
    const userPrompt = `
Original Business Question: "${question}"

SQL Query Executed:
${sql}

Query Results:
${JSON.stringify(results.rows, null, 2)}

Number of rows returned: ${results.rowCount}

ANALYSIS TASK:
As a senior data analyst, interpret these results to answer the business question. Provide:
1. Key findings and insights (what does this data tell us?)
2. Supporting details with specific numbers and context
3. Patterns, trends, or notable observations
4. Business implications (what does this mean for decision-making?)
5. Any recommendations or next steps if appropriate

Focus on insights and actionable intelligence, not just data description.`;

    const model = genAI.getGenerativeModel({ 
      model: 'gemini-2.0-flash',
      generationConfig: {
        temperature: 0.4,  // Slightly higher for more creative analytical insights
        maxOutputTokens: 800,  // Increased for more detailed analysis
      }
    });

    // Use retry logic for API calls
    const result = await retryWithBackoff(async () => {
      return await model.generateContent([
        INTERPRETER_AGENT_SYSTEM_PROMPT,
        userPrompt
      ]);
    });

    const response = await result.response;
    let text = response.text().trim();
    
    
    text = text.replace(/\*\*\*/g, '');  
    text = text.replace(/\*\*/g, '');    
    text = text.replace(/\*/g, '');      
    text = text.replace(/_{3}/g, '');    
    text = text.replace(/_{2}/g, '');    
    text = text.replace(/_/g, '');      
    text = text.replace(/^#{1,6}\s+/gm, ''); 
    
    return text;
  } catch (error) {
    console.error('Error interpreting results:', error);
    return 'Unable to generate analytical insights at this time. Please review the raw data for your analysis.';
  }
}

module.exports = {
  generateSQLFromQuestion,
  interpretResults,
  SQL_AGENT_SYSTEM_PROMPT,
  INTERPRETER_AGENT_SYSTEM_PROMPT
};
