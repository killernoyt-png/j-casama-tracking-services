<?php
$requestMethod = $_SERVER['REQUEST_METHOD'] ?? '';
$requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$allowedRequest =
    ($requestMethod === 'POST' && $requestPath === '/api/telemetry') ||
    ($requestMethod === 'GET' && $requestPath === '/api/telemetry/config');

if (!$allowedRequest) {
    http_response_code(404);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Route not available']);
    exit();
}

$tokenFile = __DIR__ . '/.device-api-token';
$deviceToken = is_file($tokenFile) ? trim((string)file_get_contents($tokenFile)) : '';
if ($deviceToken === '') {
    http_response_code(503);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Device API token is not configured']);
    exit();
}

$authorization = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
if (!preg_match('/^Bearer\s+(.+)$/i', $authorization, $matches) ||
    !hash_equals($deviceToken, $matches[1])) {
    http_response_code(401);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Unauthorized device']);
    exit();
}

putenv('DEVICE_API_TOKEN=' . $deviceToken);
require __DIR__ . '/index.php';
