# Database AI Agent

An intelligent SQL agent that allows users to query databases using natural language. Built with React, Express, and Google's Generative AI, Database AI Agent converts plain English questions into SQL queries, executes them, and provides human-readable interpretations of the results.

## 🌟 Features

- **Natural Language Queries**: Ask questions in plain English instead of writing SQL
- **AI-Powered SQL Generation**: Uses Google's Generative AI to convert questions to SQL
- **Schema Validation**: Automatic validation of generated SQL against database schema
- **Conversation Memory**: Maintains context across multiple queries in a session
- **Transaction History**: View and undo previous database modifications
- **Sensitive Data Protection**: Detects and warns about potentially sensitive queries
- **Result Sanitization**: Automatically sanitizes sensitive data in query results
- **Confirmation Prompts**: Requires user confirmation for data modification queries
- **Interactive UI**: Modern React-based interface with real-time query feedback

## 🏗️ Architecture

The project consists of two main components:

### Frontend
- **Framework**: React 19 with Vite
- **Styling**: Tailwind CSS 4
- **Features**: Chat-like interface, transaction history viewer, query confirmation dialogs

### Backend
- **Framework**: Express.js
- **Database**: MySQL 2
- **AI**: Google Generative AI (Gemini)
- **Key Components**:
  - `llmAgent.js`: AI-powered SQL generation and result interpretation
  - `schemaValidator.js`: Schema validation and query execution
  - `conversationMemory.js`: Session-based conversation tracking
  - `transactionHistory.js`: Transaction tracking and rollback
  - `sanitizer.js`: Sensitive data detection and sanitization

## 📋 Prerequisites

- Node.js (v16 or higher)
- MySQL (v8 or higher)
- Google Generative AI API Key

## 🚀 Getting Started

### 1. Clone the Repository

```bash
git clone <repository-url>
cd Database AI Agent
```

### 2. Set Up the Database

Create a MySQL database and run the schema:

```bash
mysql -u your_username -p < backend/schema.sql
```

Or manually create a database and import the schema:

```sql
CREATE DATABASE your_database_name;
USE your_database_name;
SOURCE backend/schema.sql;
```

### 3. Configure Backend

Create a `.env` file in the `backend` directory:

```bash
cd backend
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Database Configuration
DB_HOST=localhost
DB_USER=your_username
DB_PASSWORD=your_password
DB_NAME=your_database_name
DB_PORT=3306

# Google Generative AI API Key
GEMINI_API_KEY=your_gemini_api_key_here

# Server Configuration
PORT=3000
```

### 4. Install Dependencies

Install backend dependencies:

```bash
cd backend
npm install
```

Install frontend dependencies:

```bash
cd ../frontend
npm install
```

### 5. Seed Sample Data (Optional)

Populate the database with sample data:

```bash
cd backend
npm run seed
```

### 6. Start the Application

Start the backend server:

```bash
cd backend
npm run dev
```

In a new terminal, start the frontend:

```bash
cd frontend
npm run dev
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000

## 💡 Usage Examples

Once the application is running, you can ask questions like:

- "Show me all customers"
- "How many orders were placed in October 2024?"
- "What are the top 5 best-selling products?"
- "List all orders with a total amount greater than $100"
- "Show me customers from California"
- "What's the average order value?"
- "Update the stock quantity for Laptop Pro to 60"
- "Delete all pending orders"

The agent will:
1. Convert your question to SQL
2. Validate the SQL against the database schema
3. Show you the generated SQL
4. Request confirmation for modification queries (INSERT, UPDATE, DELETE)
5. Execute the query
6. Display results in a human-readable format

## 🔒 Security Features

### Data Sanitization
- Automatically detects and masks sensitive fields (email, password, SSN, etc.)
- Configurable sensitivity levels
- Applies to both individual fields and entire query results

### Query Safety
- Validates all SQL against database schema
- Requires explicit confirmation for data modifications
- Maintains transaction history for rollback capability
- Detects potentially sensitive queries

## 📚 API Endpoints

### Session Management
- `POST /api/session/new` - Create a new conversation session
- `GET /api/session/:sessionId` - Get session information

### Query Operations
- `POST /api/query` - Submit a natural language query
- `POST /api/confirm` - Confirm execution of a pending query

### Transaction Management
- `GET /api/transactions/:sessionId` - Get transaction history
- `POST /api/undo/:transactionId` - Undo a specific transaction

### Schema Information
- `GET /api/schema` - Get database schema information

## 🛠️ Development

### Backend Scripts
```bash
npm start       # Start production server
npm run dev     # Start development server with nodemon
npm run seed    # Seed database with sample data
```

### Frontend Scripts
```bash
npm run dev     # Start development server
npm run build   # Build for production
npm run preview # Preview production build
npm run lint    # Run ESLint
```

## 📁 Project Structure

```
Database AI Agent/
├── backend/
│   ├── src/
│   │   ├── server.js              # Express server and API routes
│   │   ├── llmAgent.js            # AI-powered SQL generation
│   │   ├── schemaValidator.js     # Schema validation and query execution
│   │   ├── conversationMemory.js  # Session management
│   │   ├── transactionHistory.js  # Transaction tracking
│   │   ├── sanitizer.js           # Data sanitization
│   │   └── db.js                  # Database connection
│   ├── schema.sql                 # Database schema
│   ├── seed.js                    # Database seeding script
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx               # Main application component
│   │   ├── App.css               # Application styles
│   │   ├── main.jsx              # Application entry point
│   │   └── index.css             # Global styles
│   ├── public/                   # Static assets
│   ├── index.html                # HTML template
│   └── package.json
└── README.md
```

## 🔧 Configuration

### Database Schema
The sample schema includes tables for:
- `customers` - Customer information
- `categories` - Product categories
- `products` - Product catalog
- `orders` - Order information
- `order_items` - Order line items

You can modify `backend/schema.sql` to match your own database structure.

### AI Model Configuration
The application uses Google's Gemini AI model. You can adjust parameters in `backend/src/llmAgent.js`:
- Temperature
- Max tokens
- Model version

### Sanitization Rules
Customize data sanitization in `backend/src/sanitizer.js`:
- Add/remove sensitive field patterns
- Adjust masking strategies
- Configure sensitivity thresholds

## 🐛 Troubleshooting

### Database Connection Issues
- Verify MySQL is running
- Check credentials in `.env`
- Ensure database exists and schema is loaded

### AI API Errors
- Verify your Gemini API key is valid
- Check API rate limits
- Review error messages in console

### CORS Issues
- Ensure backend is running on port 3000
- Verify frontend is accessing correct backend URL

## 📄 License

ISC

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 👥 Authors

Sunil Patil

## 🙏 Acknowledgments

- Google Generative AI for the Gemini API
- React and Vite teams for excellent development tools
- Tailwind CSS for the styling framework
