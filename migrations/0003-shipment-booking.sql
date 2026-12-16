-- Run ONCE on a database created before the automatic Viettel Post waybill, BEFORE deploying it:
--   wrangler d1 execute calibration-gas --remote --file=./migrations/0003-shipment-booking.sql
-- (A database created from the current schema.sql already has these columns; running this on it fails harmlessly.)
ALTER TABLE orders ADD COLUMN shipping_status TEXT;
ALTER TABLE orders ADD COLUMN shipping_tracking TEXT;
ALTER TABLE orders ADD COLUMN shipping_error TEXT;
