-- Run ONCE on a database created from the older schema.sql, BEFORE deploying the Viettel Post checkout:
--   wrangler d1 execute calibration-gas --remote --file=./migrations/0002-shipping-viettelpost.sql
-- (A database created from the current schema.sql already has these columns; running this on it fails harmlessly.)
ALTER TABLE orders ADD COLUMN shipping_fee_vnd INTEGER;
ALTER TABLE orders ADD COLUMN shipping_carrier TEXT;
