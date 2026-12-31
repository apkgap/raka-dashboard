-- +goose Up
-- Add optional shipping address / pickup location field to orders.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS shipping_address text;
