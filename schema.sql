CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  method TEXT NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'full',
  amount INTEGER NOT NULL,           -- amount charged, in `currency` (VND: ZaloPay, USD: PayPal)
  currency TEXT NOT NULL DEFAULT 'VND',
  amount_usd REAL,
  fx_rate REAL,
  order_total_vnd INTEGER,           -- goods + shipping, in VND
  shipping_fee_vnd INTEGER,          -- Viettel Post fee included in order_total_vnd
  shipping_carrier TEXT,
  shipping_status TEXT,              -- BOOKED | FAILED (waybill created after payment)
  shipping_tracking TEXT,            -- Viettel Post waybill number
  shipping_error TEXT,
  company_name TEXT,
  tax_code TEXT,
  vat_invoice INTEGER NOT NULL DEFAULT 0,
  shipping_address TEXT,
  shipping_city TEXT,
  shipping_country TEXT,
  items_json TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  note TEXT,
  provider_trans_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_payment_type ON orders(payment_type);
CREATE INDEX IF NOT EXISTS idx_orders_provider_trans_id ON orders(provider_trans_id);

CREATE TABLE IF NOT EXISTS order_counters (
  prefix TEXT PRIMARY KEY,
  next_value INTEGER NOT NULL DEFAULT 1
);

-- Result of pushing a paid order to Odoo (sales order, invoice, payment).
CREATE TABLE IF NOT EXISTS odoo_sync (
  order_id TEXT PRIMARY KEY,
  sale_order_id INTEGER,
  invoice_id INTEGER,
  paid INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  updated_at TEXT NOT NULL
);
