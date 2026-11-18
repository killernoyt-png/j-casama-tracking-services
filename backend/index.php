<?php
// Backend API Entry Point
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

// Handle preflight requests
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if (isset($_SERVER['HTTP_CF_CONNECTING_IP'])) {
    $tunnelRequestPath = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    $deviceTunnelRequest =
        $_SERVER['REQUEST_METHOD'] === 'POST' &&
        $tunnelRequestPath === '/api/telemetry';
    $deviceConfigRequest =
        $_SERVER['REQUEST_METHOD'] === 'GET' &&
        $tunnelRequestPath === '/api/telemetry/config';

    if (!$deviceTunnelRequest && !$deviceConfigRequest) {
        http_response_code(404);
        echo json_encode(['error' => 'Route not available']);
        exit();
    }
}

// Load configuration
require_once __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/routes.php';

// Get request path
$request_path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$request_method = $_SERVER['REQUEST_METHOD'];

if ($request_path === '/' && $request_method === 'GET') {
    header('Location: http://localhost:3000/dashboard', true, 302);
    exit();
}

// Route the request
try {
    routeRequest($request_path, $request_method, $pdo);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
