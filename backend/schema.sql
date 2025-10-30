-- Example database schema for testing PromptQL with MySQL
-- This creates a simple e-commerce database structure

-- Create tables
CREATE TABLE IF NOT EXISTS customers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    state VARCHAR(2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT
);

CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    category_id INT,
    stock_quantity INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id)
);

CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT,
    status VARCHAR(50) DEFAULT 'pending',
    total_amount DECIMAL(10, 2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
);

CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT,
    product_id INT,
    quantity INT NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

-- Insert sample data
INSERT INTO customers (email, first_name, last_name, state) VALUES
    ('john@example.com', 'John', 'Doe', 'CA'),
    ('jane@example.com', 'Jane', 'Smith', 'NY'),
    ('bob@example.com', 'Bob', 'Johnson', 'TX'),
    ('alice@example.com', 'Alice', 'Williams', 'CA'),
    ('charlie@example.com', 'Charlie', 'Brown', 'FL');

INSERT INTO categories (name, description) VALUES
    ('Electronics', 'Electronic devices and gadgets'),
    ('Books', 'Physical and digital books'),
    ('Clothing', 'Apparel and accessories');

INSERT INTO products (name, description, price, category_id, stock_quantity) VALUES
    ('Laptop Pro', 'High-performance laptop', 1299.99, 1, 50),
    ('Wireless Mouse', 'Ergonomic wireless mouse', 29.99, 1, 200),
    ('Programming Guide', 'Complete programming reference', 49.99, 2, 100),
    ('T-Shirt', 'Cotton t-shirt', 19.99, 3, 500),
    ('Headphones', 'Noise-cancelling headphones', 199.99, 1, 75);

INSERT INTO orders (customer_id, status, total_amount, created_at) VALUES
    (1, 'completed', 1329.98, '2024-09-15 10:30:00'),
    (2, 'completed', 249.97, '2024-09-20 14:22:00'),
    (3, 'pending', 49.99, '2024-10-01 09:15:00'),
    (1, 'completed', 199.99, '2024-10-10 16:45:00'),
    (4, 'completed', 69.98, '2024-10-15 11:20:00');

INSERT INTO order_items (order_id, product_id, quantity, price) VALUES
    (1, 1, 1, 1299.99),
    (1, 2, 1, 29.99),
    (2, 5, 1, 199.99),
    (2, 3, 1, 49.99),
    (3, 3, 1, 49.99),
    (4, 5, 1, 199.99),
    (5, 4, 2, 19.99),
    (5, 2, 1, 29.99);

-- Create indexes for better performance
CREATE INDEX idx_orders_customer_id ON orders(customer_id);
CREATE INDEX idx_orders_created_at ON orders(created_at);
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_product_id ON order_items(product_id);
CREATE INDEX idx_products_category_id ON products(category_id);

-- Create a view for complete order details with products
CREATE OR REPLACE VIEW order_details AS
SELECT 
    o.id as order_id,
    o.customer_id,
    c.first_name,
    c.last_name,
    c.email,
    c.state,
    o.status as order_status,
    o.total_amount as order_total,
    o.created_at as order_date,
    oi.id as order_item_id,
    oi.product_id,
    p.name as product_name,
    p.description as product_description,
    oi.quantity,
    oi.price as item_price,
    (oi.quantity * oi.price) as line_total,
    cat.name as category_name
FROM orders o
JOIN customers c ON o.customer_id = c.id
LEFT JOIN order_items oi ON o.id = oi.order_id
LEFT JOIN products p ON oi.product_id = p.id
LEFT JOIN categories cat ON p.category_id = cat.id;
