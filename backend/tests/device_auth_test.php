<?php
require_once __DIR__ . '/../config/routes.php';

function assertDeviceAuth(bool $condition, string $message): void {
    if (!$condition) {
        fwrite(STDERR, $message . PHP_EOL);
        exit(1);
    }
}

putenv('DEVICE_API_TOKEN=test-token');
$_SERVER['HTTP_AUTHORIZATION'] = 'Bearer wrong-token';
ob_start();
$accepted = requireDeviceApiToken();
ob_end_clean();
assertDeviceAuth(!$accepted && http_response_code() === 401, 'Invalid token should return 401');

http_response_code(200);
$_SERVER['HTTP_AUTHORIZATION'] = 'Bearer test-token';
assertDeviceAuth(requireDeviceApiToken(), 'Configured token should be accepted');

putenv('DEVICE_API_TOKEN=');
putenv('APP_ENV=development');
unset($_SERVER['HTTP_AUTHORIZATION']);
assertDeviceAuth(requireDeviceApiToken(), 'Local development should work without a device token');

assertDeviceAuth(
    isValidOptionalCoordinatePair(6.775655, 124.477424),
    'Valid destination coordinate pair should be accepted'
);
assertDeviceAuth(
    isValidOptionalCoordinatePair(null, null),
    'Destination without coordinates should be accepted'
);
assertDeviceAuth(
    !isValidOptionalCoordinatePair(6.7, null),
    'Incomplete destination coordinate pair should be rejected'
);
assertDeviceAuth(
    !isValidOptionalCoordinatePair(91, 124.5),
    'Out-of-range destination coordinates should be rejected'
);

putenv('APP_ENV=production');
ob_start();
$accepted = requireDeviceApiToken();
ob_end_clean();
assertDeviceAuth(!$accepted && http_response_code() === 503, 'Missing token configuration should return 503');

$previousTelemetry = [
    'device_id' => 'TRK-ESP32-001',
    'to' => 'Tacurong Hub',
    'destination_latitude' => 6.7,
    'destination_longitude' => 124.5,
    'latitude' => 6.72,
    'longitude' => 124.53,
    'gps_fix_at' => '2026-10-17T08:00:00+00:00',
];
$heartbeat = buildTelemetryDescription([
    'device_id' => 'TRK-ESP32-001',
    'has_fix' => false,
    'latitude' => null,
    'longitude' => null,
    'to' => 'Old firmware route',
    'destination_latitude' => null,
    'destination_longitude' => null,
    'satellites' => 2,
], $previousTelemetry, '2026-10-17T08:01:00+00:00');
assertDeviceAuth($heartbeat['has_fix'] === false, 'No-fix heartbeat should be retained');
assertDeviceAuth($heartbeat['latitude'] === 6.72 && $heartbeat['longitude'] === 124.53, 'No-fix heartbeat should preserve last valid coordinates');
assertDeviceAuth($heartbeat['gps_fix_at'] === $previousTelemetry['gps_fix_at'], 'No-fix heartbeat should preserve last fix time');
assertDeviceAuth($heartbeat['to'] === 'Tacurong Hub', 'Device heartbeat should not overwrite dashboard route configuration');

$newFix = buildTelemetryDescription([
    'device_id' => 'TRK-ESP32-001',
    'has_fix' => true,
    'latitude' => 6.73,
    'longitude' => 124.54,
    'speed_kmh' => 18.5,
    'satellites' => 7,
], $heartbeat, '2026-10-17T08:02:00+00:00');
assertDeviceAuth($newFix['has_fix'] === true, 'Valid fix should be marked live');
assertDeviceAuth($newFix['latitude'] === 6.73 && $newFix['longitude'] === 124.54, 'New fix should replace last valid coordinates');
assertDeviceAuth($newFix['gps_fix_at'] === '2026-10-17T08:02:00+00:00', 'New fix should advance fix timestamp');

try {
    buildTelemetryDescription([
        'device_id' => 'TRK-ESP32-001',
        'has_fix' => true,
        'latitude' => 0,
        'longitude' => 181,
    ], $previousTelemetry, '2026-10-17T08:03:00+00:00');
    assertDeviceAuth(false, 'Invalid GPS coordinates should be rejected');
} catch (InvalidArgumentException $exception) {
    assertDeviceAuth(true, 'Invalid GPS coordinates should be rejected');
}

try {
    buildTelemetryDescription([
        'device_id' => 'TRK-ESP32-001',
        'has_fix' => true,
        'latitude' => 6.73,
        'longitude' => 124.54,
        'speed_kmh' => -1,
    ], $previousTelemetry, '2026-10-17T08:04:00+00:00');
    assertDeviceAuth(false, 'Negative GPS speed should be rejected');
} catch (InvalidArgumentException $exception) {
    assertDeviceAuth(true, 'Negative GPS speed should be rejected');
}

try {
    buildTelemetryDescription([
        'device_id' => 'TRK-ESP32-001',
        'has_fix' => true,
        'latitude' => 6.73,
        'longitude' => 124.54,
        'destination_latitude' => 6.7,
        'destination_longitude' => null,
    ], $previousTelemetry, '2026-10-17T08:05:00+00:00');
    assertDeviceAuth(false, 'Incomplete incoming destination coordinates should be rejected');
} catch (InvalidArgumentException $exception) {
    assertDeviceAuth(true, 'Incomplete incoming destination coordinates should be rejected');
}

echo "Device authentication checks passed" . PHP_EOL;