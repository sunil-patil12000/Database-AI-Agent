#!/usr/bin/env node

/**
 * Database Seed Script
 * Populates the MySQL database with sample data for testing
 * Run with: node seed.js
 */

require('dotenv').config();
const mysql = require('mysql2/promise');

// Sample data
const SAMPLE_DATA = {
  customers: [
    { email: 'john@example.com', first_name: 'John', last_name: 'Doe', state: 'CA' },
    { email: 'jane@example.com', first_name: 'Jane', last_name: 'Smith', state: 'NY' },
    { email: 'bob@example.com', first_name: 'Bob', last_name: 'Johnson', state: 'TX' },
    { email: 'alice@example.com', first_name: 'Alice', last_name: 'Williams', state: 'CA' },
    { email: 'charlie@example.com', first_name: 'Charlie', last_name: 'Brown', state: 'FL' },
    { email: 'diana@example.com', first_name: 'Diana', last_name: 'Prince', state: 'NY' },
    { email: 'evan@example.com', first_name: 'Evan', last_name: 'Chen', state: 'CA' },
    { email: 'fiona@example.com', first_name: 'Fiona', last_name: 'Garcia', state: 'TX' },
    { email: 'george@example.com', first_name: 'George', last_name: 'Martinez', state: 'IL' },
    { email: 'hannah@example.com', first_name: 'Hannah', last_name: 'Lee', state: 'WA' },
    { email: 'ivan@example.com', first_name: 'Ivan', last_name: 'Rodriguez', state: 'FL' },
    { email: 'julia@example.com', first_name: 'Julia', last_name: 'Anderson', state: 'CA' },
    { email: 'kevin@example.com', first_name: 'Kevin', last_name: 'Taylor', state: 'NY' },
    { email: 'laura@example.com', first_name: 'Laura', last_name: 'Thomas', state: 'TX' },
    { email: 'mike@example.com', first_name: 'Mike', last_name: 'Jackson', state: 'MA' },
    { email: 'nancy@example.com', first_name: 'Nancy', last_name: 'White', state: 'CA' },
    { email: 'oscar@example.com', first_name: 'Oscar', last_name: 'Harris', state: 'AZ' },
    { email: 'paula@example.com', first_name: 'Paula', last_name: 'Martin', state: 'NV' },
    { email: 'quinn@example.com', first_name: 'Quinn', last_name: 'Thompson', state: 'OR' },
    { email: 'rachel@example.com', first_name: 'Rachel', last_name: 'Garcia', state: 'CO' },
  ],
  
  categories: [
    { name: 'Electronics', description: 'Electronic devices and gadgets' },
    { name: 'Books', description: 'Physical and digital books' },
    { name: 'Clothing', description: 'Apparel and accessories' },
    { name: 'Home & Garden', description: 'Home improvement and gardening supplies' },
    { name: 'Sports', description: 'Sports equipment and gear' },
    { name: 'Toys & Games', description: 'Toys, games, and entertainment' },
    { name: 'Health & Beauty', description: 'Health, wellness, and beauty products' },
    { name: 'Automotive', description: 'Car parts and accessories' },
  ],
  
  products: [
    // Electronics
    { name: 'Laptop Pro', description: 'High-performance laptop', price: 1299.99, category_id: 1, stock_quantity: 50 },
    { name: 'Wireless Mouse', description: 'Ergonomic wireless mouse', price: 29.99, category_id: 1, stock_quantity: 200 },
    { name: 'Headphones', description: 'Noise-cancelling headphones', price: 199.99, category_id: 1, stock_quantity: 75 },
    { name: 'Smart Watch', description: 'Fitness tracking smartwatch', price: 299.99, category_id: 1, stock_quantity: 80 },
    { name: 'Tablet', description: '10-inch tablet with stylus', price: 449.99, category_id: 1, stock_quantity: 60 },
    { name: 'Wireless Keyboard', description: 'Mechanical wireless keyboard', price: 89.99, category_id: 1, stock_quantity: 150 },
    { name: 'External SSD', description: '1TB external SSD drive', price: 129.99, category_id: 1, stock_quantity: 100 },
    { name: 'Webcam HD', description: 'HD webcam for streaming', price: 79.99, category_id: 1, stock_quantity: 90 },
    
    // Books
    { name: 'Programming Guide', description: 'Complete programming reference', price: 49.99, category_id: 2, stock_quantity: 100 },
    { name: 'Cookbook', description: 'Healthy recipes cookbook', price: 24.99, category_id: 2, stock_quantity: 150 },
    { name: 'Mystery Novel', description: 'Bestselling mystery thriller', price: 14.99, category_id: 2, stock_quantity: 200 },
    { name: 'Business Strategy', description: 'Business and leadership guide', price: 34.99, category_id: 2, stock_quantity: 80 },
    { name: 'Science Fiction', description: 'Epic sci-fi adventure', price: 19.99, category_id: 2, stock_quantity: 120 },
    
    // Clothing
    { name: 'T-Shirt', description: 'Cotton t-shirt', price: 19.99, category_id: 3, stock_quantity: 500 },
    { name: 'Jeans', description: 'Classic blue jeans', price: 59.99, category_id: 3, stock_quantity: 300 },
    { name: 'Sneakers', description: 'Running sneakers', price: 89.99, category_id: 3, stock_quantity: 150 },
    { name: 'Winter Jacket', description: 'Warm winter jacket', price: 149.99, category_id: 3, stock_quantity: 100 },
    { name: 'Baseball Cap', description: 'Adjustable baseball cap', price: 24.99, category_id: 3, stock_quantity: 250 },
    
    // Home & Garden
    { name: 'Garden Tools Set', description: 'Complete garden tools kit', price: 89.99, category_id: 4, stock_quantity: 60 },
    { name: 'Coffee Maker', description: 'Programmable coffee maker', price: 79.99, category_id: 4, stock_quantity: 100 },
    { name: 'Vacuum Cleaner', description: 'Cordless vacuum cleaner', price: 249.99, category_id: 4, stock_quantity: 70 },
    { name: 'Desk Lamp', description: 'LED desk lamp', price: 39.99, category_id: 4, stock_quantity: 150 },
    
    // Sports
    { name: 'Yoga Mat', description: 'Non-slip yoga mat', price: 39.99, category_id: 5, stock_quantity: 120 },
    { name: 'Dumbbells Set', description: 'Adjustable dumbbells', price: 199.99, category_id: 5, stock_quantity: 50 },
    { name: 'Tennis Racket', description: 'Professional tennis racket', price: 129.99, category_id: 5, stock_quantity: 80 },
    { name: 'Basketball', description: 'Official size basketball', price: 29.99, category_id: 5, stock_quantity: 200 },
    
    // Toys & Games
    { name: 'Board Game', description: 'Strategy board game', price: 44.99, category_id: 6, stock_quantity: 150 },
    { name: 'LEGO Set', description: 'Building blocks set', price: 79.99, category_id: 6, stock_quantity: 100 },
    { name: 'Puzzle 1000pc', description: '1000 piece jigsaw puzzle', price: 19.99, category_id: 6, stock_quantity: 180 },
    
    // Health & Beauty
    { name: 'Vitamin C Serum', description: 'Anti-aging vitamin C serum', price: 34.99, category_id: 7, stock_quantity: 120 },
    { name: 'Hair Dryer', description: 'Professional hair dryer', price: 89.99, category_id: 7, stock_quantity: 90 },
    { name: 'Electric Toothbrush', description: 'Rechargeable toothbrush', price: 69.99, category_id: 7, stock_quantity: 100 },
    
    // Automotive
    { name: 'Car Phone Mount', description: 'Magnetic phone mount', price: 19.99, category_id: 8, stock_quantity: 200 },
    { name: 'Dash Cam', description: 'HD dashboard camera', price: 99.99, category_id: 8, stock_quantity: 80 },
    { name: 'Car Vacuum', description: 'Portable car vacuum', price: 49.99, category_id: 8, stock_quantity: 110 },
  ],
  
  orders: [
    // September orders
    { customer_id: 1, status: 'completed', total_amount: 1329.98, created_at: '2024-09-15 10:30:00' },
    { customer_id: 2, status: 'completed', total_amount: 249.97, created_at: '2024-09-20 14:22:00' },
    { customer_id: 5, status: 'completed', total_amount: 89.99, created_at: '2024-09-25 11:15:00' },
    
    // October orders
    { customer_id: 3, status: 'pending', total_amount: 49.99, created_at: '2024-10-01 09:15:00' },
    { customer_id: 1, status: 'completed', total_amount: 199.99, created_at: '2024-10-10 16:45:00' },
    { customer_id: 4, status: 'completed', total_amount: 69.98, created_at: '2024-10-15 11:20:00' },
    { customer_id: 5, status: 'shipped', total_amount: 299.99, created_at: '2024-10-20 13:00:00' },
    { customer_id: 2, status: 'completed', total_amount: 89.99, created_at: '2024-10-22 15:30:00' },
    { customer_id: 6, status: 'pending', total_amount: 139.98, created_at: '2024-10-25 10:00:00' },
    { customer_id: 7, status: 'completed', total_amount: 74.98, created_at: '2024-10-26 12:15:00' },
    { customer_id: 8, status: 'shipped', total_amount: 359.97, created_at: '2024-10-27 14:45:00' },
    { customer_id: 9, status: 'pending', total_amount: 449.99, created_at: '2024-10-27 16:20:00' },
    { customer_id: 10, status: 'completed', total_amount: 159.98, created_at: '2024-10-28 08:30:00' },
    
    // Today's orders (Oct 28, 2024)
    { customer_id: 11, status: 'pending', total_amount: 279.98, created_at: '2024-10-28 09:15:00' },
    { customer_id: 12, status: 'pending', total_amount: 124.97, created_at: '2024-10-28 10:45:00' },
    { customer_id: 13, status: 'processing', total_amount: 89.99, created_at: '2024-10-28 11:30:00' },
    { customer_id: 14, status: 'pending', total_amount: 1529.97, created_at: '2024-10-28 13:00:00' },
    { customer_id: 15, status: 'completed', total_amount: 69.98, created_at: '2024-10-28 14:20:00' },
    { customer_id: 16, status: 'processing', total_amount: 249.99, created_at: '2024-10-28 15:10:00' },
    { customer_id: 17, status: 'pending', total_amount: 179.97, created_at: '2024-10-28 16:05:00' },
    { customer_id: 18, status: 'completed', total_amount: 99.98, created_at: '2024-10-28 17:15:00' },
  ],
  
  order_items: [
    // Order 1 - Laptop and Mouse
    { order_id: 1, product_id: 1, quantity: 1, price: 1299.99 },
    { order_id: 1, product_id: 2, quantity: 1, price: 29.99 },
    
    // Order 2 - Headphones and Programming Guide
    { order_id: 2, product_id: 5, quantity: 1, price: 199.99 },
    { order_id: 2, product_id: 9, quantity: 1, price: 49.99 },
    
    // Order 3 - Sneakers
    { order_id: 3, product_id: 16, quantity: 1, price: 89.99 },
    
    // Order 4 - Programming Guide
    { order_id: 4, product_id: 9, quantity: 1, price: 49.99 },
    
    // Order 5 - Headphones
    { order_id: 5, product_id: 3, quantity: 1, price: 199.99 },
    
    // Order 6 - T-Shirts
    { order_id: 6, product_id: 14, quantity: 2, price: 19.99 },
    { order_id: 6, product_id: 2, quantity: 1, price: 29.99 },
    
    // Order 7 - Smart Watch
    { order_id: 7, product_id: 4, quantity: 1, price: 299.99 },
    
    // Order 8 - Garden Tools
    { order_id: 8, product_id: 19, quantity: 1, price: 89.99 },
    
    // Order 9 - Yoga Mat and Jeans
    { order_id: 9, product_id: 23, quantity: 2, price: 39.99 },
    { order_id: 9, product_id: 15, quantity: 1, price: 59.99 },
    
    // Order 10 - Cookbooks
    { order_id: 10, product_id: 10, quantity: 2, price: 24.99 },
    { order_id: 10, product_id: 10, quantity: 1, price: 24.99 },
    
    // Order 11 - Smart Watch and Keyboard
    { order_id: 11, product_id: 4, quantity: 1, price: 299.99 },
    { order_id: 11, product_id: 6, quantity: 1, price: 89.99 },
    
    // Order 12 - Tablet
    { order_id: 12, product_id: 5, quantity: 1, price: 449.99 },
    
    // Order 13 - Coffee Maker and Desk Lamp
    { order_id: 13, product_id: 20, quantity: 1, price: 79.99 },
    { order_id: 13, product_id: 22, quantity: 2, price: 39.99 },
    
    // Order 14 (Today) - Headphones and Books
    { order_id: 14, product_id: 3, quantity: 1, price: 199.99 },
    { order_id: 14, product_id: 11, quantity: 2, price: 14.99 },
    { order_id: 14, product_id: 9, quantity: 1, price: 49.99 },
    
    // Order 15 (Today) - Board Game and Puzzle
    { order_id: 15, product_id: 27, quantity: 1, price: 44.99 },
    { order_id: 15, product_id: 29, quantity: 4, price: 19.99 },
    
    // Order 16 (Today) - Tennis Racket
    { order_id: 16, product_id: 25, quantity: 1, price: 89.99 },
    
    // Order 17 (Today) - Laptop Pro, External SSD, Wireless Mouse
    { order_id: 17, product_id: 1, quantity: 1, price: 1299.99 },
    { order_id: 17, product_id: 7, quantity: 1, price: 129.99 },
    { order_id: 17, product_id: 2, quantity: 1, price: 29.99 },
    { order_id: 17, product_id: 8, quantity: 1, price: 79.99 },
    
    // Order 18 (Today) - Winter Jacket and Cap
    { order_id: 18, product_id: 17, quantity: 1, price: 149.99 },
    { order_id: 18, product_id: 18, quantity: 4, price: 24.99 },
    
    // Order 19 (Today) - Vacuum Cleaner
    { order_id: 19, product_id: 21, quantity: 1, price: 249.99 },
    
    // Order 20 (Today) - Dumbbells and Basketball
    { order_id: 20, product_id: 24, quantity: 1, price: 199.99 },
    { order_id: 20, product_id: 26, quantity: 3, price: 29.99 },
    
    // Order 21 (Today) - Hair Dryer and Vitamin C Serum
    { order_id: 21, product_id: 31, quantity: 1, price: 89.99 },
    { order_id: 21, product_id: 30, quantity: 2, price: 34.99 },
    { order_id: 21, product_id: 32, quantity: 1, price: 69.99 },
  ],
};

/**
 * Main seed function
 */
async function seed() {
  let connection;
  
  try {
    console.log('🌱 Starting database seed...\n');
    
    // Create connection
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      database: process.env.DB_NAME || 'promptql',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD,
    });
    
    console.log('✓ Connected to database');
    
    // Clear existing data (in reverse order due to foreign keys)
    console.log('\n📦 Clearing existing data...');
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await connection.query('TRUNCATE TABLE order_items');
    await connection.query('TRUNCATE TABLE orders');
    await connection.query('TRUNCATE TABLE products');
    await connection.query('TRUNCATE TABLE categories');
    await connection.query('TRUNCATE TABLE customers');
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('✓ Cleared all tables');
    
    // Insert customers
    console.log('\n👥 Inserting customers...');
    for (const customer of SAMPLE_DATA.customers) {
      await connection.query(
        'INSERT INTO customers (email, first_name, last_name, state) VALUES (?, ?, ?, ?)',
        [customer.email, customer.first_name, customer.last_name, customer.state]
      );
    }
    console.log(`✓ Inserted ${SAMPLE_DATA.customers.length} customers`);
    
    // Insert categories
    console.log('\n📁 Inserting categories...');
    for (const category of SAMPLE_DATA.categories) {
      await connection.query(
        'INSERT INTO categories (name, description) VALUES (?, ?)',
        [category.name, category.description]
      );
    }
    console.log(`✓ Inserted ${SAMPLE_DATA.categories.length} categories`);
    
    // Insert products
    console.log('\n📦 Inserting products...');
    for (const product of SAMPLE_DATA.products) {
      await connection.query(
        'INSERT INTO products (name, description, price, category_id, stock_quantity) VALUES (?, ?, ?, ?, ?)',
        [product.name, product.description, product.price, product.category_id, product.stock_quantity]
      );
    }
    console.log(`✓ Inserted ${SAMPLE_DATA.products.length} products`);
    
    // Insert orders
    console.log('\n🛒 Inserting orders...');
    for (const order of SAMPLE_DATA.orders) {
      await connection.query(
        'INSERT INTO orders (customer_id, status, total_amount, created_at) VALUES (?, ?, ?, ?)',
        [order.customer_id, order.status, order.total_amount, order.created_at]
      );
    }
    console.log(`✓ Inserted ${SAMPLE_DATA.orders.length} orders`);
    
    // Insert order items
    console.log('\n📝 Inserting order items...');
    for (const item of SAMPLE_DATA.order_items) {
      await connection.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
        [item.order_id, item.product_id, item.quantity, item.price]
      );
    }
    console.log(`✓ Inserted ${SAMPLE_DATA.order_items.length} order items`);
    
    // Show summary
    console.log('\n📊 Database Summary:');
    const [customers] = await connection.query('SELECT COUNT(*) as count FROM customers');
    const [categories] = await connection.query('SELECT COUNT(*) as count FROM categories');
    const [products] = await connection.query('SELECT COUNT(*) as count FROM products');
    const [orders] = await connection.query('SELECT COUNT(*) as count FROM orders');
    const [orderItems] = await connection.query('SELECT COUNT(*) as count FROM order_items');
    
    console.log(`  • Customers:    ${customers[0].count}`);
    console.log(`  • Categories:   ${categories[0].count}`);
    console.log(`  • Products:     ${products[0].count}`);
    console.log(`  • Orders:       ${orders[0].count}`);
    console.log(`  • Order Items:  ${orderItems[0].count}`);
    
    console.log('\n✅ Database seeding completed successfully!\n');
    
  } catch (error) {
    console.error('\n❌ Error seeding database:', error.message);
    if (error.code === 'ECONNREFUSED') {
      console.error('\n💡 Make sure MySQL is running:');
      console.error('   docker ps | grep mysql');
      console.error('   or start it with:');
      console.error('   docker run --name promptql-mysql -e MYSQL_ROOT_PASSWORD=password -e MYSQL_DATABASE=promptql -p 3306:3306 -d mysql:8.0');
    } else if (error.code === 'ER_NO_SUCH_TABLE') {
      console.error('\n💡 Tables do not exist. Create them first:');
      console.error('   mysql -u root -p promptql < schema.sql');
      console.error('   or with Docker:');
      console.error('   docker exec promptql-mysql mysql -uroot -ppassword promptql -e "source /schema.sql"');
    } else if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('\n💡 Check your database credentials in .env file');
    }
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

// Run seed if called directly
if (require.main === module) {
  seed();
}

module.exports = seed;
