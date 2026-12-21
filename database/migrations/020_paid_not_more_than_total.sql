-- Check these return no rows before running VALIDATE CONSTRAINT later:
-- SELECT invoice_no FROM invoices WHERE amount_paid > total;
-- SELECT purchase_no FROM purchases WHERE amount_paid > total;

ALTER TABLE invoices
  ADD CONSTRAINT chk_invoices_paid_le_total
  CHECK (amount_paid <= total) NOT VALID;

ALTER TABLE purchases
  ADD CONSTRAINT chk_purchases_paid_le_total
  CHECK (amount_paid <= total) NOT VALID;

GRANT ALL ON ALL TABLES IN SCHEMA public TO erp_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO erp_user;
