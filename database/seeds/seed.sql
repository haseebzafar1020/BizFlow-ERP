
//products catgory.
INSERT INTO categories (name) VALUES
  ('Electronics'),
  ('Stationery'),
  ('Furniture');

// inventory products 
INSERT INTO products (category_id, name, sku, cost_price, selling_price, stock_quantity) VALUES
  (1, 'USB Cable',      'USB-001', 3.50,  5.99,  100),
  (1, 'Wireless Mouse', 'MOU-001', 8.00,  12.50, 40),
  (2, 'Notebook A5',    'NOT-001', 1.20,  2.25,  200),
  (2, 'Ballpoint Pen',  'PEN-001', 0.15,  0.40,  500),
  (3, 'Office Chair',   'CHR-001', 60.00, 89.00, 15);



// warehouse 
  INSERT INTO warehouses (name, code, address) VALUES
  ('Main Warehouse', 'MAIN', 'Head office'),
  ('Shop Floor', 'SHOP', 'Front shop');



//Stocks 
INSERT INTO stock (product_id, warehouse_id, quantity)
SELECT p.id, w.id, p.stock_quantity
FROM products p
JOIN warehouses w ON w.code = 'MAIN'
WHERE p.stock_quantity > 0;