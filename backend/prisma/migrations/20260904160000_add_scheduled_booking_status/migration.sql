-- MVP1 scheduled booking lifecycle.
-- Add the status used while a future booking waits for its matching window.
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'SCHEDULED' AFTER 'CONFIRMED';
