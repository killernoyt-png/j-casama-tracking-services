-- =====================================================================
-- Design and Implementation of a Web-Based Truck Fleet Management
-- System with Real-Time GPS Tracking and Delivery Monitoring
--
-- Database: MySQL (Laragon default engine)
-- Target: Laragon MySQL Client / phpMyAdmin / HeidiSQL
-- =====================================================================

SET sql_notes = 0;

CREATE DATABASE IF NOT EXISTS fleet_management_system
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE fleet_management_system;

-- =====================================================================
-- 1. USERS  (system accounts: admin, dispatcher, driver login)
-- =====================================================================
CREATE TABLE IF NOT EXISTS users (
    user_id         INT AUTO_INCREMENT PRIMARY KEY,
    username        VARCHAR(50)  NOT NULL UNIQUE,
    email           VARCHAR(100) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    full_name       VARCHAR(100) NOT NULL,
    role            ENUM('admin', 'dispatcher', 'driver', 'viewer') NOT NULL DEFAULT 'viewer',
    phone           VARCHAR(20),
    status          ENUM('active', 'inactive', 'suspended') NOT NULL DEFAULT 'active',
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =====================================================================
-- 2. DRIVERS  (extends users with driver-specific details)
-- =====================================================================
CREATE TABLE IF NOT EXISTS drivers (
    driver_id           INT AUTO_INCREMENT PRIMARY KEY,
    user_id             INT UNIQUE,
    driver_code         VARCHAR(20) NOT NULL UNIQUE,
    full_name           VARCHAR(100) NOT NULL,
    license_number      VARCHAR(50) NOT NULL UNIQUE,
    license_expiry      DATE NOT NULL,
    phone               VARCHAR(20) NOT NULL,
    email               VARCHAR(100),
    address             VARCHAR(255),
    date_hired          DATE,
    status              ENUM('available', 'on_delivery', 'off_duty', 'on_leave', 'inactive') NOT NULL DEFAULT 'available',
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- 3. TRUCKS  (fleet vehicle registry)
-- =====================================================================
CREATE TABLE IF NOT EXISTS trucks (
    truck_id            INT AUTO_INCREMENT PRIMARY KEY,
    plate_number         VARCHAR(20) NOT NULL UNIQUE,
    truck_code          VARCHAR(20) NOT NULL UNIQUE,
    make                 VARCHAR(50),
    model                VARCHAR(50),
    year                 YEAR,
    truck_type           ENUM('box_truck', 'flatbed', 'refrigerated', 'tanker', 'container', 'other') DEFAULT 'box_truck',
    capacity_kg          DECIMAL(10,2),
    fuel_type            ENUM('diesel', 'gasoline', 'electric', 'hybrid') DEFAULT 'diesel',
    gps_device_id        VARCHAR(50) UNIQUE,
    status               ENUM('active', 'in_transit', 'maintenance', 'idle', 'decommissioned') NOT NULL DEFAULT 'idle',
    current_driver_id    INT NULL,
    odometer_km          DECIMAL(10,2) DEFAULT 0,
    registration_expiry  DATE,
    insurance_expiry     DATE,
    created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (current_driver_id) REFERENCES drivers(driver_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- 4. CUSTOMERS  (delivery recipients / clients)
-- =====================================================================
CREATE TABLE IF NOT EXISTS customers (
    customer_id     INT AUTO_INCREMENT PRIMARY KEY,
    customer_name   VARCHAR(150) NOT NULL,
    contact_person  VARCHAR(100),
    phone           VARCHAR(20),
    email           VARCHAR(100),
    address         VARCHAR(255) NOT NULL,
    latitude        DECIMAL(10,7),
    longitude       DECIMAL(10,7),
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =====================================================================
-- 5. ROUTES  (planned delivery routes)
-- =====================================================================
CREATE TABLE IF NOT EXISTS routes (
    route_id         INT AUTO_INCREMENT PRIMARY KEY,
    route_name       VARCHAR(150) NOT NULL,
    origin_address   VARCHAR(255) NOT NULL,
    origin_lat       DECIMAL(10,7),
    origin_lng       DECIMAL(10,7),
    destination_address VARCHAR(255) NOT NULL,
    destination_lat  DECIMAL(10,7),
    destination_lng  DECIMAL(10,7),
    distance_km      DECIMAL(8,2),
    estimated_duration_minutes INT,
    created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =====================================================================
-- 6. DELIVERIES  (shipment / delivery orders)
-- =====================================================================
CREATE TABLE IF NOT EXISTS deliveries (
    delivery_id       INT AUTO_INCREMENT PRIMARY KEY,
    tracking_code      VARCHAR(30) NOT NULL UNIQUE,
    customer_id         INT NOT NULL,
    truck_id            INT NULL,
    driver_id           INT NULL,
    route_id            INT NULL,
    cargo_description   VARCHAR(255),
    weight_kg            DECIMAL(10,2),
    pickup_address       VARCHAR(255) NOT NULL,
    pickup_lat            DECIMAL(10,7),
    pickup_lng             DECIMAL(10,7),
    dropoff_address        VARCHAR(255) NOT NULL,
    dropoff_lat             DECIMAL(10,7),
    dropoff_lng              DECIMAL(10,7),
    scheduled_pickup_time     DATETIME,
    scheduled_delivery_time   DATETIME,
    actual_pickup_time         DATETIME NULL,
    actual_delivery_time       DATETIME NULL,
    status ENUM('pending', 'assigned', 'picked_up', 'in_transit', 'delivered', 'delayed', 'cancelled', 'failed')
        NOT NULL DEFAULT 'pending',
    priority ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
    proof_of_delivery VARCHAR(255) NULL COMMENT 'file path/URL to signature or photo',
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE,
    FOREIGN KEY (truck_id) REFERENCES trucks(truck_id) ON DELETE SET NULL,
    FOREIGN KEY (driver_id) REFERENCES drivers(driver_id) ON DELETE SET NULL,
    FOREIGN KEY (route_id) REFERENCES routes(route_id) ON DELETE SET NULL,
    INDEX idx_delivery_status (status),
    INDEX idx_delivery_truck (truck_id),
    INDEX idx_delivery_driver (driver_id)
) ENGINE=InnoDB;

-- =====================================================================
-- 7. DELIVERY_STATUS_HISTORY  (audit trail of status changes)
-- =====================================================================
CREATE TABLE IF NOT EXISTS delivery_status_history (
    history_id    INT AUTO_INCREMENT PRIMARY KEY,
    delivery_id   INT NOT NULL,
    old_status    VARCHAR(30),
    new_status    VARCHAR(30) NOT NULL,
    changed_by    INT NULL COMMENT 'user_id who made the change',
    remarks       VARCHAR(255),
    changed_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (delivery_id) REFERENCES deliveries(delivery_id) ON DELETE CASCADE,
    FOREIGN KEY (changed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- 8. GPS_TRACKING  (real-time location pings from truck GPS devices)
-- =====================================================================
CREATE TABLE IF NOT EXISTS gps_tracking (
    tracking_id   BIGINT AUTO_INCREMENT PRIMARY KEY,
    truck_id      INT NOT NULL,
    delivery_id   INT NULL,
    latitude      DECIMAL(10,7) NOT NULL,
    longitude     DECIMAL(10,7) NOT NULL,
    speed_kmh     DECIMAL(6,2) DEFAULT 0,
    heading_deg   DECIMAL(5,2) DEFAULT 0 COMMENT 'compass direction 0-360',
    altitude_m    DECIMAL(8,2) NULL,
    engine_status ENUM('on', 'off', 'idle') DEFAULT 'on',
    recorded_at   DATETIME NOT NULL,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (truck_id) REFERENCES trucks(truck_id) ON DELETE CASCADE,
    FOREIGN KEY (delivery_id) REFERENCES deliveries(delivery_id) ON DELETE SET NULL,
    INDEX idx_gps_truck_time (truck_id, recorded_at),
    INDEX idx_gps_delivery (delivery_id)
) ENGINE=InnoDB;

-- =====================================================================
-- 9. GEOFENCES  (optional: defined zones e.g. warehouse, restricted area)
-- =====================================================================
CREATE TABLE IF NOT EXISTS geofences (
    geofence_id   INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    center_lat    DECIMAL(10,7) NOT NULL,
    center_lng    DECIMAL(10,7) NOT NULL,
    radius_meters INT NOT NULL DEFAULT 500,
    zone_type     ENUM('warehouse', 'depot', 'restricted', 'customer_zone') DEFAULT 'depot',
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =====================================================================
-- 10. ALERTS  (speeding, geofence breach, delays, maintenance due, etc.)
-- =====================================================================
CREATE TABLE IF NOT EXISTS alerts (
    alert_id      INT AUTO_INCREMENT PRIMARY KEY,
    truck_id      INT NULL,
    delivery_id   INT NULL,
    driver_id     INT NULL,
    alert_type    ENUM('speeding', 'geofence_breach', 'delivery_delay', 'route_deviation',
                        'maintenance_due', 'harsh_braking', 'idle_timeout', 'other') NOT NULL,
    severity      ENUM('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium',
    message       VARCHAR(255) NOT NULL,
    is_resolved   BOOLEAN DEFAULT FALSE,
    resolved_by   INT NULL,
    resolved_at   DATETIME NULL,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (truck_id) REFERENCES trucks(truck_id) ON DELETE CASCADE,
    FOREIGN KEY (delivery_id) REFERENCES deliveries(delivery_id) ON DELETE CASCADE,
    FOREIGN KEY (driver_id) REFERENCES drivers(driver_id) ON DELETE SET NULL,
    FOREIGN KEY (resolved_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- 11. MAINTENANCE_RECORDS  (truck servicing / repair history)
-- =====================================================================
CREATE TABLE IF NOT EXISTS maintenance_records (
    maintenance_id   INT AUTO_INCREMENT PRIMARY KEY,
    truck_id         INT NOT NULL,
    maintenance_type ENUM('oil_change', 'tire_replacement', 'brake_service', 'engine_repair',
                           'inspection', 'other') NOT NULL,
    description       TEXT,
    cost              DECIMAL(10,2) DEFAULT 0,
    odometer_km       DECIMAL(10,2),
    service_date      DATE NOT NULL,
    next_service_date DATE NULL,
    performed_by      VARCHAR(150) COMMENT 'mechanic/shop name',
    created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (truck_id) REFERENCES trucks(truck_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- 12. FUEL_LOGS  (fuel consumption tracking)
-- =====================================================================
CREATE TABLE IF NOT EXISTS fuel_logs (
    fuel_log_id   INT AUTO_INCREMENT PRIMARY KEY,
    truck_id      INT NOT NULL,
    driver_id     INT NULL,
    liters        DECIMAL(8,2) NOT NULL,
    cost          DECIMAL(10,2) NOT NULL,
    odometer_km   DECIMAL(10,2),
    fuel_station  VARCHAR(150),
    logged_at     DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (truck_id) REFERENCES trucks(truck_id) ON DELETE CASCADE,
    FOREIGN KEY (driver_id) REFERENCES drivers(driver_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- SAMPLE / SEED DATA
-- =====================================================================

INSERT INTO users (username, email, password_hash, full_name, role, phone) VALUES
('admin', 'admin@fleetms.com', '$2y$10$examplehashvalueonly000000000000000000000000000000', 'System Administrator', 'admin', '09171234567'),
('dispatcher1', 'dispatch@fleetms.com', '$2y$10$examplehashvalueonly000000000000000000000000000000', 'Maria Santos', 'dispatcher', '09179876543')
ON DUPLICATE KEY UPDATE user_id = user_id;

INSERT INTO drivers (driver_code, full_name, license_number, license_expiry, phone, date_hired, status) VALUES
('DRV-001', 'Juan Dela Cruz', 'N01-23-456789', '2027-05-14', '09201112222', '2023-01-10', 'available'),
('DRV-002', 'Pedro Ramirez', 'N02-34-567890', '2026-11-30', '09202223333', '2023-03-20', 'on_delivery')
ON DUPLICATE KEY UPDATE driver_id = driver_id;

INSERT INTO trucks (plate_number, truck_code, make, model, year, truck_type, capacity_kg, fuel_type, gps_device_id, status, current_driver_id, odometer_km) VALUES
('ABC-1234', 'TRK-001', 'Isuzu', 'Elf NHR', 2021, 'box_truck', 3000.00, 'diesel', 'GPS-DEV-001', 'idle', 1, 45230.50),
('XYZ-5678', 'TRK-002', 'Hino', '300 Series', 2022, 'refrigerated', 5000.00, 'diesel', 'GPS-DEV-002', 'in_transit', 2, 30120.00)
ON DUPLICATE KEY UPDATE truck_id = truck_id;

INSERT INTO customers (customer_name, contact_person, phone, email, address, latitude, longitude)
SELECT 'ABC Grocery Corp', 'Liza Uy', '09221234567', 'liza@abcgrocery.com', '123 Rizal St, Zamboanga City', 6.9214, 122.0790
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE customer_name = 'ABC Grocery Corp' AND phone = '09221234567');
INSERT INTO customers (customer_name, contact_person, phone, email, address, latitude, longitude)
SELECT 'XYZ Retail Inc', 'Mark Tan', '09339876543', 'mark@xyzretail.com', '45 Mabini Ave, Liloy, Zamboanga del Norte', 8.1636, 122.6906
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE customer_name = 'XYZ Retail Inc' AND phone = '09339876543');

INSERT INTO routes (route_name, origin_address, origin_lat, origin_lng, destination_address, destination_lat, destination_lng, distance_km, estimated_duration_minutes)
SELECT 'Zamboanga City to Liloy', 'Main Warehouse, Zamboanga City', 6.9214, 122.0790, '45 Mabini Ave, Liloy', 8.1636, 122.6906, 148.5, 210
WHERE NOT EXISTS (SELECT 1 FROM routes WHERE route_name = 'Zamboanga City to Liloy');

INSERT INTO deliveries (tracking_code, customer_id, truck_id, driver_id, route_id, cargo_description, weight_kg, pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng, scheduled_pickup_time, scheduled_delivery_time, status, priority) VALUES
('TRK-DEL-0001', 2, 2, 2, 1, 'Assorted grocery items', 1200.00, 'Main Warehouse, Zamboanga City', 6.9214, 122.0790, '45 Mabini Ave, Liloy', 8.1636, 122.6906, '2026-09-10 06:00:00', '2026-09-10 10:00:00', 'in_transit', 'high')
ON DUPLICATE KEY UPDATE delivery_id = delivery_id;

INSERT INTO gps_tracking (truck_id, delivery_id, latitude, longitude, speed_kmh, heading_deg, engine_status, recorded_at)
SELECT 2, 1, 7.1200, 122.3500, 62.5, 15.0, 'on', '2026-09-10 07:15:00'
WHERE NOT EXISTS (SELECT 1 FROM gps_tracking WHERE truck_id = 2 AND delivery_id = 1 AND recorded_at = '2026-09-10 07:15:00');
INSERT INTO gps_tracking (truck_id, delivery_id, latitude, longitude, speed_kmh, heading_deg, engine_status, recorded_at)
SELECT 2, 1, 7.3500, 122.4200, 58.0, 20.0, 'on', '2026-09-10 08:00:00'
WHERE NOT EXISTS (SELECT 1 FROM gps_tracking WHERE truck_id = 2 AND delivery_id = 1 AND recorded_at = '2026-09-10 08:00:00');

-- =====================================================================
-- USEFUL VIEWS
-- =====================================================================

-- Live fleet status: latest known position per truck
CREATE OR REPLACE VIEW v_truck_live_status AS
SELECT
    t.truck_id,
    t.truck_code,
    t.plate_number,
    t.status AS truck_status,
    d.full_name AS driver_name,
    g.latitude,
    g.longitude,
    g.speed_kmh,
    g.recorded_at AS last_ping
FROM trucks t
LEFT JOIN drivers d ON t.current_driver_id = d.driver_id
LEFT JOIN gps_tracking g ON g.tracking_id = (
    SELECT gt.tracking_id FROM gps_tracking gt
    WHERE gt.truck_id = t.truck_id
    ORDER BY gt.recorded_at DESC LIMIT 1
);

-- Delivery monitoring overview
CREATE OR REPLACE VIEW v_delivery_overview AS
SELECT
    del.delivery_id,
    del.tracking_code,
    c.customer_name,
    t.plate_number,
    dr.full_name AS driver_name,
    del.status,
    del.priority,
    del.scheduled_delivery_time,
    del.actual_delivery_time,
    CASE
        WHEN del.actual_delivery_time IS NULL AND del.scheduled_delivery_time < NOW() AND del.status NOT IN ('delivered','cancelled')
            THEN 'OVERDUE'
        ELSE 'ON_TRACK'
    END AS delivery_flag
FROM deliveries del
JOIN customers c ON del.customer_id = c.customer_id
LEFT JOIN trucks t ON del.truck_id = t.truck_id
LEFT JOIN drivers dr ON del.driver_id = dr.driver_id;

-- Fleet summary stats
CREATE OR REPLACE VIEW v_fleet_stats AS
SELECT
    (SELECT COUNT(*) FROM trucks) AS total_trucks,
    (SELECT COUNT(*) FROM trucks WHERE status = 'in_transit') AS trucks_in_transit,
    (SELECT COUNT(*) FROM trucks WHERE status = 'maintenance') AS trucks_in_maintenance,
    (SELECT COUNT(*) FROM drivers WHERE status = 'available') AS available_drivers,
    (SELECT COUNT(*) FROM deliveries WHERE status = 'in_transit') AS deliveries_in_transit,
    (SELECT COUNT(*) FROM deliveries WHERE status = 'delivered' AND DATE(actual_delivery_time) = CURDATE()) AS delivered_today,
    (SELECT COUNT(*) FROM alerts WHERE is_resolved = FALSE) AS active_alerts;

-- =====================================================================
-- TRIGGER: auto-log delivery status changes into history table
-- =====================================================================
DROP TRIGGER IF EXISTS trg_delivery_status_change;
DELIMITER //
CREATE TRIGGER trg_delivery_status_change
AFTER UPDATE ON deliveries
FOR EACH ROW
BEGIN
    IF OLD.status <> NEW.status THEN
        INSERT INTO delivery_status_history (delivery_id, old_status, new_status, remarks)
        VALUES (NEW.delivery_id, OLD.status, NEW.status, 'Auto-logged status change');
    END IF;
END//
DELIMITER ;
SET sql_notes = 1;
