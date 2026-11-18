-- PostgreSQL Database Schema for Tracking System
-- Run this SQL script to create the database structure

-- Create database (run this separately if database doesn't exist)
-- CREATE DATABASE tracking_db;

-- Create tracking_items table
CREATE TABLE IF NOT EXISTS tracking_items (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) DEFAULT 'pending' CHECK(status IN ('pending', 'in_progress', 'completed', 'cancelled')),
    priority VARCHAR(50) DEFAULT 'medium' CHECK(priority IN ('low', 'medium', 'high', 'urgent')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create index on status and priority for faster queries
CREATE INDEX IF NOT EXISTS idx_tracking_items_status ON tracking_items(status);
CREATE INDEX IF NOT EXISTS idx_tracking_items_priority ON tracking_items(priority);
CREATE INDEX IF NOT EXISTS idx_tracking_items_created_at ON tracking_items(created_at DESC);

-- Sample data (optional)
-- INSERT INTO tracking_items (title, description, status, priority) VALUES
-- ('Setup project', 'Initialize tracking system project', 'completed', 'high'),
-- ('Design dashboard', 'Create dashboard UI mockups', 'in_progress', 'high'),
-- ('Implement backend', 'Build PHP API endpoints', 'pending', 'high');
