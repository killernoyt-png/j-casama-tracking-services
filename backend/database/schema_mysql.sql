-- MySQL Database Schema for Tracking System
-- Use this with Laragon MySQL

SET sql_notes = 0;

-- Create database
CREATE DATABASE IF NOT EXISTS tracking_system;
USE tracking_system;

-- Create tracking_items table
CREATE TABLE IF NOT EXISTS tracking_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description LONGTEXT,
    status ENUM('pending', 'in_progress', 'completed', 'cancelled') DEFAULT 'pending',
    priority ENUM('low', 'medium', 'high', 'urgent') DEFAULT 'medium',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status (status),
    INDEX idx_priority (priority),
    INDEX idx_created_at (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create users table (optional - for future authentication)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create activity_log table (optional - for tracking changes)
CREATE TABLE IF NOT EXISTS activity_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    item_id INT NOT NULL,
    action VARCHAR(50) NOT NULL,
    old_value LONGTEXT,
    new_value LONGTEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (item_id) REFERENCES tracking_items(id) ON DELETE CASCADE,
    INDEX idx_item_id (item_id),
    INDEX idx_created_at (created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sample data (optional)
INSERT INTO tracking_items (title, description, status, priority)
SELECT 'Setup project', 'Initialize tracking system project', 'completed', 'high'
WHERE NOT EXISTS (SELECT 1 FROM tracking_items WHERE title = 'Setup project');
INSERT INTO tracking_items (title, description, status, priority)
SELECT 'Design dashboard', 'Create dashboard UI mockups', 'in_progress', 'high'
WHERE NOT EXISTS (SELECT 1 FROM tracking_items WHERE title = 'Design dashboard');
INSERT INTO tracking_items (title, description, status, priority)
SELECT 'Implement backend', 'Build PHP endpoints', 'pending', 'high'
WHERE NOT EXISTS (SELECT 1 FROM tracking_items WHERE title = 'Implement backend');
INSERT INTO tracking_items (title, description, status, priority)
SELECT 'Database setup', 'Configure MySQL with Laragon', 'completed', 'urgent'
WHERE NOT EXISTS (SELECT 1 FROM tracking_items WHERE title = 'Database setup');

SET sql_notes = 1;
