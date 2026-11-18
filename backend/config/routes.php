<?php
// API Routes Configuration

function routeRequest($path, $method, $pdo) {
    // Remove /tracking-system/backend from path if it exists
    $path = preg_replace('/^\/tracking-system\/backend/', '', $path);
    
    // API routes
    switch ($path) {
        case '/api/items':
            handleItemsRoute($method, $pdo);
            break;
        case preg_match('/^\/api\/items\/(\d+)$/', $path, $matches) ? $path : null:
            handleSingleItemRoute($method, (int)$matches[1], $pdo);
            break;
        case '/api/stats':
            handleStatsRoute($method, $pdo);
            break;
        case '/api/health':
            handleHealthRoute();
            break;
        case '/api/telemetry':
            handleTelemetryRoute($method, $pdo);
            break;
        case '/api/telemetry/config':
            handleTelemetryConfigRoute($method, $pdo);
            break;
        default:
            http_response_code(404);
            echo json_encode(['error' => 'Route not found']);
    }
}

function handleItemsRoute($method, $pdo) {
    switch ($method) {
        case 'GET':
            getItems($pdo);
            break;
        case 'POST':
            createItem($pdo);
            break;
        default:
            http_response_code(405);
            echo json_encode(['error' => 'Method not allowed']);
    }
}

function handleSingleItemRoute($method, $id, $pdo) {
    switch ($method) {
        case 'GET':
            getItem($id, $pdo);
            break;
        case 'PUT':
            updateItem($id, $pdo);
            break;
        case 'DELETE':
            deleteItem($id, $pdo);
            break;
        default:
            http_response_code(405);
            echo json_encode(['error' => 'Method not allowed']);
    }
}

function handleStatsRoute($method, $pdo) {
    if ($method === 'GET') {
        getStats($pdo);
    } else {
        http_response_code(405);
        echo json_encode(['error' => 'Method not allowed']);
    }
}

function handleHealthRoute() {
    http_response_code(200);
    echo json_encode(['status' => 'ok', 'message' => 'API is running']);
}

function isValidOptionalCoordinatePair($latitude, $longitude) {
    if ($latitude === null && $longitude === null) return true;
    return $latitude !== null && $longitude !== null &&
        is_numeric($latitude) && is_numeric($longitude) &&
        (float)$latitude >= -90 && (float)$latitude <= 90 &&
        (float)$longitude >= -180 && (float)$longitude <= 180;
}

function buildTelemetryDescription($data, $previous, $receivedAt) {
    $incomingDestinationLatitude = $data['destination_latitude'] ?? null;
    $incomingDestinationLongitude = $data['destination_longitude'] ?? null;
    if (!isValidOptionalCoordinatePair($incomingDestinationLatitude, $incomingDestinationLongitude)) {
        throw new InvalidArgumentException('Destination coordinates must be a valid latitude/longitude pair');
    }

    $hasCoordinates = isset($data['latitude'], $data['longitude']) &&
        is_numeric($data['latitude']) && is_numeric($data['longitude']) &&
        (float)$data['latitude'] >= -90 && (float)$data['latitude'] <= 90 &&
        (float)$data['longitude'] >= -180 && (float)$data['longitude'] <= 180;
    $hasFix = array_key_exists('has_fix', $data)
        ? filter_var($data['has_fix'], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE)
        : $hasCoordinates;

    if ($hasFix === null || ($hasFix && !$hasCoordinates)) {
        throw new InvalidArgumentException('A valid GPS fix requires valid latitude and longitude');
    }
    if ($hasFix && isset($data['speed_kmh']) &&
        (!is_numeric($data['speed_kmh']) || (float)$data['speed_kmh'] < 0)) {
        throw new InvalidArgumentException('GPS speed must be a non-negative number');
    }

    $description = is_array($previous) ? $previous : [];
    $description['device_id'] = (string)$data['device_id'];
    $description['from'] = (string)($data['from'] ?? ($description['from'] ?? ''));
    $description['to'] = (string)($description['to'] ?? ($data['to'] ?? ''));
    $description['destination_latitude'] = array_key_exists('destination_latitude', $description)
        ? $description['destination_latitude']
        : (isset($data['destination_latitude']) && is_numeric($data['destination_latitude']) ? (float)$data['destination_latitude'] : null);
    $description['destination_longitude'] = array_key_exists('destination_longitude', $description)
        ? $description['destination_longitude']
        : (isset($data['destination_longitude']) && is_numeric($data['destination_longitude']) ? (float)$data['destination_longitude'] : null);
    $description['latitude'] = $hasFix ? (float)$data['latitude'] : ($description['latitude'] ?? null);
    $description['longitude'] = $hasFix ? (float)$data['longitude'] : ($description['longitude'] ?? null);
    $description['speed_kmh'] = $hasFix && isset($data['speed_kmh']) ? (float)$data['speed_kmh'] : 0;
    $description['satellites'] = isset($data['satellites']) ? (int)$data['satellites'] : 0;
    $description['has_fix'] = $hasFix;
    $description['gps_fix_at'] = $hasFix ? $receivedAt : ($description['gps_fix_at'] ?? null);
    $description['last_seen_at'] = $receivedAt;

    foreach (['modem_responding', 'sim_ready', 'network_registered', 'network_status_known', 'sms_ready', 'cellular_data_connected'] as $field) {
        if (!array_key_exists($field, $data)) continue;
        $value = filter_var($data[$field], FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
        if ($value === null) {
            throw new InvalidArgumentException('Invalid modem status field: ' . $field);
        }
        $description[$field] = $value;
    }

    if (array_key_exists('signal_quality', $data)) {
        if (!is_numeric($data['signal_quality'])) {
            throw new InvalidArgumentException('Signal quality must be 0-31 or 99 for unknown');
        }
        $signalQuality = (int)$data['signal_quality'];
        if (($signalQuality < 0 || $signalQuality > 31) && $signalQuality !== 99) {
            throw new InvalidArgumentException('Signal quality must be 0-31 or 99 for unknown');
        }
        $description['signal_quality'] = $signalQuality;
    }

    return $description;
}

function handleTelemetryRoute($method, $pdo) {
    if ($method === 'POST' && !requireDeviceApiToken()) return;

    if ($method === 'GET') {
        try {
            $stmt = $pdo->query(
                "SELECT id, title, description, status, priority, created_at, updated_at
                 FROM tracking_items
                 WHERE title LIKE 'GPS %'
                 ORDER BY updated_at DESC
                 LIMIT 100"
            );
            $latest = [];
            foreach ($stmt->fetchAll() as $row) {
                $telemetry = json_decode($row['description'], true);
                if (!is_array($telemetry) || empty($telemetry['device_id'])) continue;
                $deviceId = $telemetry['device_id'];
                if (!isset($latest[$deviceId])) {
                    $latest[$deviceId] = array_merge($telemetry, [
                        'id' => (int)$row['id'],
                        'status' => $row['status'],
                        'created_at' => $row['created_at'],
                        'updated_at' => $row['updated_at'],
                    ]);
                }
            }
            echo json_encode(array_values($latest));
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(['error' => $e->getMessage()]);
        }
        return;
    }

    if ($method !== 'POST') {
        http_response_code(405);
        echo json_encode(['error' => 'Method not allowed']);
        return;
    }

    $data = json_decode(file_get_contents('php://input'), true);
    if (!$data || empty($data['device_id'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Missing required field: device_id']);
        return;
    }

    try {
        $title = 'GPS ' . (string)$data['device_id'];
        $existing = $pdo->prepare('SELECT id, description FROM tracking_items WHERE title = ? ORDER BY id DESC LIMIT 1');
        $existing->execute([$title]);
        $existingRow = $existing->fetch();
        $existingTelemetry = $existingRow ? json_decode($existingRow['description'], true) : [];
        $description = json_encode(
            buildTelemetryDescription($data, $existingTelemetry, date(DATE_ATOM)),
            JSON_UNESCAPED_SLASHES
        );

        if ($existingRow) {
            $stmt = $pdo->prepare(
                'UPDATE tracking_items SET description = ?, status = ?, priority = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
            );
            $stmt->execute([
                $description,
                $data['status'] ?? 'in_progress',
                $data['priority'] ?? 'medium',
                $existingRow['id'],
            ]);
            $telemetryId = (int)$existingRow['id'];
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO tracking_items (title, description, status, priority)
                 VALUES (?, ?, ?, ?)'
            );
            $stmt->execute([
                $title,
                $description,
                $data['status'] ?? 'in_progress',
                $data['priority'] ?? 'medium',
            ]);
            $telemetryId = (int)$pdo->lastInsertId();
        }

        http_response_code(201);
        echo json_encode([
            'success' => true,
            'id' => $telemetryId,
        ]);
    } catch (InvalidArgumentException $e) {
        http_response_code(400);
        echo json_encode(['error' => $e->getMessage()]);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
}

function handleTelemetryConfigRoute($method, $pdo) {
    if ($method === 'GET' && !requireDeviceApiToken()) return;

    $deviceId = $_GET['device_id'] ?? '';
    if ($method === 'DELETE') {
        if ($deviceId === '') {
            http_response_code(400);
            echo json_encode(['error' => 'Missing device_id']);
            return;
        }
        $stmt = $pdo->prepare("DELETE FROM tracking_items WHERE title = ?");
        $stmt->execute(['GPS ' . $deviceId]);
        echo json_encode(['success' => true, 'deleted' => $stmt->rowCount()]);
        return;
    }

    if ($method === 'GET') {
        if ($deviceId === '') {
            http_response_code(400);
            echo json_encode(['error' => 'Missing device_id']);
            return;
        }
        $stmt = $pdo->prepare("SELECT description FROM tracking_items WHERE title = ? ORDER BY id DESC LIMIT 1");
        $stmt->execute(['GPS ' . $deviceId]);
        $row = $stmt->fetch();
        $telemetry = $row ? json_decode($row['description'], true) : [];
        echo json_encode([
            'device_id' => $deviceId,
            'from' => $telemetry['from'] ?? '',
            'to' => $telemetry['to'] ?? '',
            'destination_latitude' => $telemetry['destination_latitude'] ?? null,
            'destination_longitude' => $telemetry['destination_longitude'] ?? null,
        ]);
        return;
    }

    if ($method !== 'PUT') {
        http_response_code(405);
        echo json_encode(['error' => 'Method not allowed']);
        return;
    }

    $data = json_decode(file_get_contents('php://input'), true);
    $deviceId = (string)($data['device_id'] ?? $deviceId);
    $destination = trim((string)($data['to'] ?? ''));
    $destinationLatitude = $data['latitude'] ?? null;
    $destinationLongitude = $data['longitude'] ?? null;
    if ($deviceId === '' || $destination === '') {
        http_response_code(400);
        echo json_encode(['error' => 'device_id and to are required']);
        return;
    }
    if (!isValidOptionalCoordinatePair($destinationLatitude, $destinationLongitude)) {
        http_response_code(400);
        echo json_encode(['error' => 'Destination coordinates must be a valid latitude/longitude pair']);
        return;
    }
    $destinationLatitude = $destinationLatitude === null ? null : (float)$destinationLatitude;
    $destinationLongitude = $destinationLongitude === null ? null : (float)$destinationLongitude;

    $stmt = $pdo->prepare('SELECT id, description FROM tracking_items WHERE title = ? ORDER BY id DESC LIMIT 1');
    $stmt->execute(['GPS ' . $deviceId]);
    $row = $stmt->fetch();
    if (!$row) {
        $telemetry = [
            'device_id' => $deviceId,
            'to' => $destination,
            'destination_latitude' => $destinationLatitude,
            'destination_longitude' => $destinationLongitude,
            'latitude' => null,
            'longitude' => null,
            'speed_kmh' => 0,
            'satellites' => 0,
            'has_fix' => false,
            'gps_fix_at' => null,
            'last_seen_at' => null,
        ];
        $insert = $pdo->prepare(
            'INSERT INTO tracking_items (title, description, status, priority) VALUES (?, ?, ?, ?)'
        );
        $insert->execute([
            'GPS ' . $deviceId,
            json_encode($telemetry, JSON_UNESCAPED_SLASHES),
            'pending',
            'medium',
        ]);
        echo json_encode(['success' => true, 'device_id' => $deviceId, 'to' => $destination]);
        return;
    }

    $telemetry = json_decode($row['description'], true);
    if (!is_array($telemetry)) $telemetry = [];
    $telemetry['to'] = $destination;
    $telemetry['destination_latitude'] = $destinationLatitude;
    $telemetry['destination_longitude'] = $destinationLongitude;
    $update = $pdo->prepare('UPDATE tracking_items SET description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
    $update->execute([json_encode($telemetry, JSON_UNESCAPED_SLASHES), $row['id']]);
    echo json_encode(['success' => true, 'device_id' => $deviceId, 'to' => $destination]);
}

function requireDeviceApiToken() {
    $expectedToken = getenv('DEVICE_API_TOKEN') ?: '';
    if ($expectedToken === '') {
        if (strtolower(getenv('APP_ENV') ?: 'development') !== 'production') return true;
        http_response_code(503);
        echo json_encode(['error' => 'Device API is not configured']);
        return false;
    }

    $authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if ($authorization === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $name => $value) {
            if (strcasecmp($name, 'Authorization') === 0) {
                $authorization = $value;
                break;
            }
        }
    }

    if (!preg_match('/^Bearer\s+(.+)$/i', $authorization, $matches) || !hash_equals($expectedToken, $matches[1])) {
        http_response_code(401);
        echo json_encode(['error' => 'Unauthorized device']);
        return false;
    }

    return true;
}

// CRUD Operations
function getItems($pdo) {
    try {
        $stmt = $pdo->query('SELECT * FROM tracking_items ORDER BY created_at DESC');
        $items = $stmt->fetchAll();
        echo json_encode($items);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
}

function getItem($id, $pdo) {
    try {
        $stmt = $pdo->prepare('SELECT * FROM tracking_items WHERE id = ?');
        $stmt->execute([$id]);
        $item = $stmt->fetch();
        
        if (!$item) {
            http_response_code(404);
            echo json_encode(['error' => 'Item not found']);
            return;
        }
        
        echo json_encode($item);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
}

function createItem($pdo) {
    try {
        $data = json_decode(file_get_contents('php://input'), true);
        
        if (!$data || !isset($data['title'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing required field: title']);
            return;
        }
        
        $stmt = $pdo->prepare(
            'INSERT INTO tracking_items (title, description, status, priority)
             VALUES (?, ?, ?, ?)'
        );
        
        $stmt->execute([
            $data['title'],
            $data['description'] ?? null,
            $data['status'] ?? 'pending',
            $data['priority'] ?? 'medium'
        ]);
        
        $item_id = (int)$pdo->lastInsertId();
        $item_stmt = $pdo->prepare('SELECT * FROM tracking_items WHERE id = ?');
        $item_stmt->execute([$item_id]);
        $item = $item_stmt->fetch();
        http_response_code(201);
        echo json_encode($item);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
}

function updateItem($id, $pdo) {
    try {
        $data = json_decode(file_get_contents('php://input'), true);
        
        $fields = [];
        $params = [];
        
        foreach (['title', 'description', 'status', 'priority'] as $field) {
            if (isset($data[$field])) {
                $fields[] = "$field = ?";
                $params[] = $data[$field];
            }
        }
        
        if (empty($fields)) {
            http_response_code(400);
            echo json_encode(['error' => 'No fields to update']);
            return;
        }
        
        $fields[] = "updated_at = CURRENT_TIMESTAMP";
        $params[] = $id;
        
        $query = 'UPDATE tracking_items SET ' . implode(', ', $fields) . ' WHERE id = ?';
        $stmt = $pdo->prepare($query);
        $stmt->execute($params);

        $item_stmt = $pdo->prepare('SELECT * FROM tracking_items WHERE id = ?');
        $item_stmt->execute([$id]);
        $item = $item_stmt->fetch();
        if (!$item) {
            http_response_code(404);
            echo json_encode(['error' => 'Item not found']);
            return;
        }
        
        echo json_encode($item);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
}

function deleteItem($id, $pdo) {
    try {
        $stmt = $pdo->prepare('DELETE FROM tracking_items WHERE id = ?');
        $stmt->execute([$id]);

        if ($stmt->rowCount() === 0) {
            http_response_code(404);
            echo json_encode(['error' => 'Item not found']);
            return;
        }
        
        http_response_code(204);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
}

function getStats($pdo) {
    try {
        $queries = [
            'total' => 'SELECT COUNT(*) as count FROM tracking_items',
            'by_status' => 'SELECT status, COUNT(*) as count FROM tracking_items GROUP BY status',
            'by_priority' => 'SELECT priority, COUNT(*) as count FROM tracking_items GROUP BY priority'
        ];
        
        $stats = [];
        foreach ($queries as $key => $query) {
            $stmt = $pdo->query($query);
            $stats[$key] = $stmt->fetchAll();
        }
        
        echo json_encode($stats);
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => $e->getMessage()]);
    }
}
