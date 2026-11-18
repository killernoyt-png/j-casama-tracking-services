/* ESP32 GPS + ST7735 display with SIMCom A7670C cellular telemetry. */
// The A7670C uses the A7672X-compatible TinyGSM AT command profile.
#define TINY_GSM_MODEM_A7672X
#define TINY_GSM_RX_BUFFER 1024
#include <SPI.h>
#include <ArduinoHttpClient.h>
#include <TinyGsmClient.h>
#include <SSLClient.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include <ArduinoJson.h>
#include <TinyGPS++.h>
#include <HardwareSerial.h>

#if __has_include("firmware_secrets.h")
#include "firmware_secrets.h"
#else
#define TRACKER_SERVER_HOST "SET_PUBLIC_API_HOST"
#define TRACKER_DEVICE_API_TOKEN "SET_DEVICE_API_TOKEN"
#endif

#ifndef TRACKER_CELLULAR_APN
#define TRACKER_CELLULAR_APN "internet"
#endif
#ifndef TRACKER_CELLULAR_APN_USER
#define TRACKER_CELLULAR_APN_USER ""
#endif
#ifndef TRACKER_CELLULAR_APN_PASSWORD
#define TRACKER_CELLULAR_APN_PASSWORD ""
#endif

#define TAs_NUM 2

static const unsigned char TA_DN0[] = {
  0x30, 0x4f, 0x31, 0x0b, 0x30, 0x09, 0x06, 0x03, 0x55, 0x04, 0x06, 0x13,
  0x02, 0x55, 0x53, 0x31, 0x29, 0x30, 0x27, 0x06, 0x03, 0x55, 0x04, 0x0a,
  0x13, 0x20, 0x49, 0x6e, 0x74, 0x65, 0x72, 0x6e, 0x65, 0x74, 0x20, 0x53,
  0x65, 0x63, 0x75, 0x72, 0x69, 0x74, 0x79, 0x20, 0x52, 0x65, 0x73, 0x65,
  0x61, 0x72, 0x63, 0x68, 0x20, 0x47, 0x72, 0x6f, 0x75, 0x70, 0x31, 0x15,
  0x30, 0x13, 0x06, 0x03, 0x55, 0x04, 0x03, 0x13, 0x0c, 0x49, 0x53, 0x52,
  0x47, 0x20, 0x52, 0x6f, 0x6f, 0x74, 0x20, 0x58, 0x31
};

static const unsigned char TA_RSA_N0[] = {
  0xad, 0xe8, 0x24, 0x73, 0xf4, 0x14, 0x37, 0xf3, 0x9b, 0x9e, 0x2b, 0x57,
  0x28, 0x1c, 0x87, 0xbe, 0xdc, 0xb7, 0xdf, 0x38, 0x90, 0x8c, 0x6e, 0x3c,
  0xe6, 0x57, 0xa0, 0x78, 0xf7, 0x75, 0xc2, 0xa2, 0xfe, 0xf5, 0x6a, 0x6e,
  0xf6, 0x00, 0x4f, 0x28, 0xdb, 0xde, 0x68, 0x86, 0x6c, 0x44, 0x93, 0xb6,
  0xb1, 0x63, 0xfd, 0x14, 0x12, 0x6b, 0xbf, 0x1f, 0xd2, 0xea, 0x31, 0x9b,
  0x21, 0x7e, 0xd1, 0x33, 0x3c, 0xba, 0x48, 0xf5, 0xdd, 0x79, 0xdf, 0xb3,
  0xb8, 0xff, 0x12, 0xf1, 0x21, 0x9a, 0x4b, 0xc1, 0x8a, 0x86, 0x71, 0x69,
  0x4a, 0x66, 0x66, 0x6c, 0x8f, 0x7e, 0x3c, 0x70, 0xbf, 0xad, 0x29, 0x22,
  0x06, 0xf3, 0xe4, 0xc0, 0xe6, 0x80, 0xae, 0xe2, 0x4b, 0x8f, 0xb7, 0x99,
  0x7e, 0x94, 0x03, 0x9f, 0xd3, 0x47, 0x97, 0x7c, 0x99, 0x48, 0x23, 0x53,
  0xe8, 0x38, 0xae, 0x4f, 0x0a, 0x6f, 0x83, 0x2e, 0xd1, 0x49, 0x57, 0x8c,
  0x80, 0x74, 0xb6, 0xda, 0x2f, 0xd0, 0x38, 0x8d, 0x7b, 0x03, 0x70, 0x21,
  0x1b, 0x75, 0xf2, 0x30, 0x3c, 0xfa, 0x8f, 0xae, 0xdd, 0xda, 0x63, 0xab,
  0xeb, 0x16, 0x4f, 0xc2, 0x8e, 0x11, 0x4b, 0x7e, 0xcf, 0x0b, 0xe8, 0xff,
  0xb5, 0x77, 0x2e, 0xf4, 0xb2, 0x7b, 0x4a, 0xe0, 0x4c, 0x12, 0x25, 0x0c,
  0x70, 0x8d, 0x03, 0x29, 0xa0, 0xe1, 0x53, 0x24, 0xec, 0x13, 0xd9, 0xee,
  0x19, 0xbf, 0x10, 0xb3, 0x4a, 0x8c, 0x3f, 0x89, 0xa3, 0x61, 0x51, 0xde,
  0xac, 0x87, 0x07, 0x94, 0xf4, 0x63, 0x71, 0xec, 0x2e, 0xe2, 0x6f, 0x5b,
  0x98, 0x81, 0xe1, 0x89, 0x5c, 0x34, 0x79, 0x6c, 0x76, 0xef, 0x3b, 0x90,
  0x62, 0x79, 0xe6, 0xdb, 0xa4, 0x9a, 0x2f, 0x26, 0xc5, 0xd0, 0x10, 0xe1,
  0x0e, 0xde, 0xd9, 0x10, 0x8e, 0x16, 0xfb, 0xb7, 0xf7, 0xa8, 0xf7, 0xc7,
  0xe5, 0x02, 0x07, 0x98, 0x8f, 0x36, 0x08, 0x95, 0xe7, 0xe2, 0x37, 0x96,
  0x0d, 0x36, 0x75, 0x9e, 0xfb, 0x0e, 0x72, 0xb1, 0x1d, 0x9b, 0xbc, 0x03,
  0xf9, 0x49, 0x05, 0xd8, 0x81, 0xdd, 0x05, 0xb4, 0x2a, 0xd6, 0x41, 0xe9,
  0xac, 0x01, 0x76, 0x95, 0x0a, 0x0f, 0xd8, 0xdf, 0xd5, 0xbd, 0x12, 0x1f,
  0x35, 0x2f, 0x28, 0x17, 0x6c, 0xd2, 0x98, 0xc1, 0xa8, 0x09, 0x64, 0x77,
  0x6e, 0x47, 0x37, 0xba, 0xce, 0xac, 0x59, 0x5e, 0x68, 0x9d, 0x7f, 0x72,
  0xd6, 0x89, 0xc5, 0x06, 0x41, 0x29, 0x3e, 0x59, 0x3e, 0xdd, 0x26, 0xf5,
  0x24, 0xc9, 0x11, 0xa7, 0x5a, 0xa3, 0x4c, 0x40, 0x1f, 0x46, 0xa1, 0x99,
  0xb5, 0xa7, 0x3a, 0x51, 0x6e, 0x86, 0x3b, 0x9e, 0x7d, 0x72, 0xa7, 0x12,
  0x05, 0x78, 0x59, 0xed, 0x3e, 0x51, 0x78, 0x15, 0x0b, 0x03, 0x8f, 0x8d,
  0xd0, 0x2f, 0x05, 0xb2, 0x3e, 0x7b, 0x4a, 0x1c, 0x4b, 0x73, 0x05, 0x12,
  0xfc, 0xc6, 0xea, 0xe0, 0x50, 0x13, 0x7c, 0x43, 0x93, 0x74, 0xb3, 0xca,
  0x74, 0xe7, 0x8e, 0x1f, 0x01, 0x08, 0xd0, 0x30, 0xd4, 0x5b, 0x71, 0x36,
  0xb4, 0x07, 0xba, 0xc1, 0x30, 0x30, 0x5c, 0x48, 0xb7, 0x82, 0x3b, 0x98,
  0xa6, 0x7d, 0x60, 0x8a, 0xa2, 0xa3, 0x29, 0x82, 0xcc, 0xba, 0xbd, 0x83,
  0x04, 0x1b, 0xa2, 0x83, 0x03, 0x41, 0xa1, 0xd6, 0x05, 0xf1, 0x1b, 0xc2,
  0xb6, 0xf0, 0xa8, 0x7c, 0x86, 0x3b, 0x46, 0xa8, 0x48, 0x2a, 0x88, 0xdc,
  0x76, 0x9a, 0x76, 0xbf, 0x1f, 0x6a, 0xa5, 0x3d, 0x19, 0x8f, 0xeb, 0x38,
  0xf3, 0x64, 0xde, 0xc8, 0x2b, 0x0d, 0x0a, 0x28, 0xff, 0xf7, 0xdb, 0xe2,
  0x15, 0x42, 0xd4, 0x22, 0xd0, 0x27, 0x5d, 0xe1, 0x79, 0xfe, 0x18, 0xe7,
  0x70, 0x88, 0xad, 0x4e, 0xe6, 0xd9, 0x8b, 0x3a, 0xc6, 0xdd, 0x27, 0x51,
  0x6e, 0xff, 0xbc, 0x64, 0xf5, 0x33, 0x43, 0x4f
};

static const unsigned char TA_RSA_E0[] = {0x01, 0x00, 0x01};

static const unsigned char TA_DN1[] = {
  0x30, 0x47, 0x31, 0x0b, 0x30, 0x09, 0x06, 0x03, 0x55, 0x04, 0x06, 0x13,
  0x02, 0x55, 0x53, 0x31, 0x22, 0x30, 0x20, 0x06, 0x03, 0x55, 0x04, 0x0a,
  0x13, 0x19, 0x47, 0x6f, 0x6f, 0x67, 0x6c, 0x65, 0x20, 0x54, 0x72, 0x75,
  0x73, 0x74, 0x20, 0x53, 0x65, 0x72, 0x76, 0x69, 0x63, 0x65, 0x73, 0x20,
  0x4c, 0x4c, 0x43, 0x31, 0x14, 0x30, 0x12, 0x06, 0x03, 0x55, 0x04, 0x03,
  0x13, 0x0b, 0x47, 0x54, 0x53, 0x20, 0x52, 0x6f, 0x6f, 0x74, 0x20, 0x52,
  0x34,
};

static const unsigned char TA_EC_Q1[] = {
  0x04, 0xf3, 0x74, 0x73, 0xa7, 0x68, 0x8b, 0x60, 0xae, 0x43, 0xb8, 0x35,
  0xc5, 0x81, 0x30, 0x7b, 0x4b, 0x49, 0x9d, 0xfb, 0xc1, 0x61, 0xce, 0xe6,
  0xde, 0x46, 0xbd, 0x6b, 0xd5, 0x61, 0x18, 0x35, 0xae, 0x40, 0xdd, 0x73,
  0xf7, 0x89, 0x91, 0x30, 0x5a, 0xeb, 0x3c, 0xee, 0x85, 0x7c, 0xa2, 0x40,
  0x76, 0x3b, 0xa9, 0xc6, 0xb8, 0x47, 0xd8, 0x2a, 0xe7, 0x92, 0x91, 0x6a,
  0x73, 0xe9, 0xb1, 0x72, 0x39, 0x9f, 0x29, 0x9f, 0xa2, 0x98, 0xd3, 0x5f,
  0x5e, 0x58, 0x86, 0x65, 0x0f, 0xa1, 0x84, 0x65, 0x06, 0xd1, 0xdc, 0x8b,
  0xc9, 0xc7, 0x73, 0xc8, 0x8c, 0x6a, 0x2f, 0xe5, 0xc4, 0xab, 0xd1, 0x1d,
  0x8a,
};

static const br_x509_trust_anchor TAs[] = {
  {
    {(unsigned char *)TA_DN0, sizeof(TA_DN0)},
    BR_X509_TA_CA,
    {BR_KEYTYPE_RSA, {.rsa = {
                (unsigned char *)TA_RSA_N0, sizeof(TA_RSA_N0),
                (unsigned char *)TA_RSA_E0, sizeof(TA_RSA_E0)}}}
  },
  {
    {(unsigned char *)TA_DN1, sizeof(TA_DN1)},
    BR_X509_TA_CA,
    {BR_KEYTYPE_EC, {.ec = {
        BR_EC_secp384r1, (unsigned char *)TA_EC_Q1, sizeof(TA_EC_Q1)}}}
  }
};

#define TFT_CS 4
#define TFT_DC 2
#define TFT_RST 15
#define TFT_SCK 18
#define TFT_MOSI 23
#define GPS_RX_PIN 16
#define GPS_TX_PIN 17
// These are ESP32-side UART1 pins: carrier TX -> ESP32 RX (GPIO26),
// carrier RX <- ESP32 TX (GPIO27).
#define MODEM_RX_PIN 26
#define MODEM_TX_PIN 27
const uint32_t MODEM_BAUD_CANDIDATES[] = {115200, 9600, 57600, 38400, 19200};
const uint8_t MODEM_BAUD_CANDIDATE_COUNT =
    sizeof(MODEM_BAUD_CANDIDATES) / sizeof(MODEM_BAUD_CANDIDATES[0]);
const uint8_t GPS_RX_CANDIDATES[] = {16, 17, 32, 33};
const uint8_t GPS_RX_CANDIDATE_COUNT = sizeof(GPS_RX_CANDIDATES) / sizeof(GPS_RX_CANDIDATES[0]);
const unsigned long GPS_PIN_PROBE_INTERVAL = 1200;
const char *CELLULAR_APN = TRACKER_CELLULAR_APN;
const char *CELLULAR_APN_USER = TRACKER_CELLULAR_APN_USER;
const char *CELLULAR_APN_PASSWORD = TRACKER_CELLULAR_APN_PASSWORD;
const char *CELLULAR_ROOT_CA_FILE = "gtsr1.pem";

Adafruit_ST7735 tft(TFT_CS, TFT_DC, TFT_RST);
HardwareSerial gpsSerial(2);
HardwareSerial modemSerial(1);
TinyGPSPlus gps;
TinyGsm modem(modemSerial);
TinyGsmSecureContext cellularTlsContext(
    modem, 0, SSLAuthMode::CA_VALIDATION, SSLVersion::TLS1_2,
    CELLULAR_ROOT_CA_FILE);
TinyGsmClientSecure secureCellularClient(modem);

const char *SERVER_HOST = TRACKER_SERVER_HOST;
const char *DEVICE_API_TOKEN = TRACKER_DEVICE_API_TOKEN;
const char *SMS_PHONE_NUMBER = "+639704532257";
const char *API_PATH = "/telemetry/TRK-ESP32-001.json";
const char *DEVICE_ID = "TRK-ESP32-001";
const char *CURRENT_PLACE = "Isulan";
const char GTS_ROOT_R1_PEM[] = R"pem(-----BEGIN CERTIFICATE-----
MIIFVzCCAz+gAwIBAgINAgPlk28xsBNJiGuiFzANBgkqhkiG9w0BAQwFADBHMQsw
CQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEU
MBIGA1UEAxMLR1RTIFJvb3QgUjEwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAw
MDAwWjBHMQswCQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZp
Y2VzIExMQzEUMBIGA1UEAxMLR1RTIFJvb3QgUjEwggIiMA0GCSqGSIb3DQEBAQUA
A4ICDwAwggIKAoICAQC2EQKLHuOhd5s73L+UPreVp0A8of2C+X0yBoJx9vaMf/vo
27xqLpeXo4xL+Sv2sfnOhB2x+cWX3u+58qPpvBKJXqeqUqv4IyfLpLGcY9vXmX7w
Cl7raKb0xlpHDU0QM+NOsROjyBhsS+z8CZDfnWQpJSMHobTSPS5g4M/SCYe7zUjw
TcLCeoiKu7rPWRnWr4+wB7CeMfGCwcDfLqZtbBkOtdh+JhpFAz2weaSUKK0Pfybl
qAj+lug8aJRT7oM6iCsVlgmy4HqMLnXWnOunVmSPlk9orj2XwoSPwLxAwAtcvfaH
szVsrBhQf4TgTM2S0yDpM7xSma8ytSmzJSq0SPly4cpk9+aCEI3oncKKiPo4Zor8
Y/kB+Xj9e1x3+naH+uzfsQ55lVe0vSbv1gHR6xYKu44LtcXFilWr06zqkUspzBmk
MiVOKvFlRNACzqrOSbTqn3yDsEB750Orp2yjj32JgfpMpf/VjsPOS+C12LOORc92
wO1AK/1TD7Cn1TsNsYqiA94xrcx36m97PtbfkSIS5r762DL8EGMUUXLeXdYWk70p
aDPvOmbsB4om3xPXV2V4J95eSRQAogB/mqghtqmxlbCluQ0WEdrHbEg8QOB+DVrN
VjzRlwW5y0vtOUucxD/SVRNuJLDWcfr0wbrM7Rv1/oFB2ACYPTrIrnqYNxgFlQID
AQABo0IwQDAOBgNVHQ8BAf8EBAMCAYYwDwYDVR0TAQH/BAUwAwEB/zAdBgNVHQ4E
FgQU5K8rJnEaK0gnhS9SZizv8IkTcT4wDQYJKoZIhvcNAQEMBQADggIBAJ+qQibb
C5u+/x6Wki4+omVKapi6Ist9wTrYggoGxval3sBOh2Z5ofmmWJyq+bXmYOfg6LEe
QkEzCzc9zolwFcq1JKjPa7XSQCGYzyI0zzvFIoTgxQ6KfF2I5DUkzps+GlQebtuy
h6f88/qBVRRiClmpIgUxPoLW7ttXNLwzldMXG+gnoot7TiYaelpkttGsN/H9oPM4
7HLwEXWdyzRSjeZ2axfG34arJ45JK3VmgRAhpuo+9K4l/3wV3s6MJT/KYnAK9y8J
ZgfIPxz88NtFMN9iiMG1D53Dn0reWVlHxYciNuaCp+0KueIHoI17eko8cdLiA6Ef
MgfdG+RCzgwARWGAtQsgWSl4vflVy2PFPEz0tv/bal8xa5meLMFrUKTX5hgUvYU/
Z6tGn6D/Qqc6f1zLXbBwHSs09dR2CQzreExZBfMzQsNhFRAbd03OIozUhfJFfbdT
6u9AWpQKXCBfTkBdYiJ23//OYb2MI3jSNwLgjt7RETeJ9r/tSQdirpLsQBqvFAnZ
0E6yove+7u7Y/9waLd64NnHi/Hm3lCXRSHNboTXns5lndcEZOitHTtNCjv0xyBZm
2tIMPNuzjsmhDYAPexZ3FL//2wmUspO8IFgV6dtxQ/PeEMMA3KgqlbbC1j+Qa3bb
bP6MvPJwNQzcmRk13NfIRmPVNnGuV/u3gm3c
-----END CERTIFICATE-----
)pem";

struct TelemetrySnapshot {
  double latitude;
  double longitude;
  double speedKmh;
  uint8_t satellites;
  bool hasFix;
  bool hasDestinationCoordinates;
  double destinationLatitude;
  double destinationLongitude;
  uint32_t destinationRevision;
  char destination[64];
};

struct DestinationConfig {
  double latitude;
  double longitude;
  uint32_t revision;
  bool hasCoordinates;
  bool loaded;
  char name[64];
};

DestinationConfig destinationConfig = {0, 0, 0, false, false, "Set destination"};
QueueHandle_t telemetryQueue;
portMUX_TYPE destinationMux = portMUX_INITIALIZER_UNLOCKED;
portMUX_TYPE latestSnapshotMux = portMUX_INITIALIZER_UNLOCKED;
TelemetrySnapshot latestSnapshot = {};
bool latestSnapshotHasFix = false;

unsigned long lastDisplay = 0;
unsigned long lastSerialReport = 0;
unsigned long lastGpsPinProbe = 0;
const unsigned long DISPLAY_INTERVAL = 1000;
const unsigned long INITIAL_STATUS_DELAY = 10000;
const unsigned long SMS_RETRY_INTERVAL = 60000;
const unsigned long SMS_LOCATION_FALLBACK_INTERVAL = 60000;
const unsigned long SERIAL_REPORT_INTERVAL = 1000;
const unsigned long CONFIG_INTERVAL = 3000;
const unsigned long CELLULAR_RECONNECT_INTERVAL = 10000;
const unsigned long NETWORK_POLL_INTERVAL = 5000;
const unsigned long MODEM_AT_QUERY_TIMEOUT_MS = 2500;
const unsigned long MODEM_INIT_RETRY_INTERVAL = 15000;
const unsigned long GPS_FIX_MAX_AGE_MS = 3000;
const uint8_t GPS_MIN_SATELLITES = 4;
const double ARRIVAL_RADIUS_METERS = 100.0;
unsigned long lastConfig = 0;
uint8_t gpsRxCandidateIndex = 0;
bool gpsRxPinLocked = false;
volatile bool smsModemConnected = false;
volatile bool cellularDataConnected = false;
volatile bool cellularNetworkRegistered = false;
volatile bool cellularNetworkStatusKnown = false;
volatile bool cellularPacketNetworkRegistered = false;
volatile bool simCardReady = false;
volatile bool modemAtResponsive = false;
volatile bool modemVerboseAtReplies = false;
volatile int cellularSignalQuality = 99;
uint32_t modemUartBaudRate = 115200;
bool cellularTlsReady = false;
bool cellularSessionInitialized = false;

bool hasCurrentGpsFix() {
  return gps.location.isValid() &&
         gps.location.age() <= GPS_FIX_MAX_AGE_MS &&
         gps.speed.isValid() &&
         gps.speed.age() <= GPS_FIX_MAX_AGE_MS &&
         gps.satellites.isValid() &&
         gps.satellites.value() >= GPS_MIN_SATELLITES;
}

bool isApiHostConfigured() {
  const bool cellularHostConfigured =
      SERVER_HOST[0] != '\0' && strcmp(SERVER_HOST, "SET_PUBLIC_API_HOST") != 0;
  return cellularDataConnected && cellularHostConfigured && cellularTlsReady;
}

Client &activeApiClient() {
  return secureCellularClient;
}

const char *activeApiHost() {
  return SERVER_HOST;
}

uint16_t activeApiPort() {
  return HttpClient::kHttpsPort;
}

void probeGpsRxPin() {
  if (gpsRxPinLocked || millis() - lastGpsPinProbe < GPS_PIN_PROBE_INTERVAL) return;
  lastGpsPinProbe = millis();

  uint32_t validSentences = gps.passedChecksum();
  if (validSentences > 0) {
    gpsRxPinLocked = true;
    Serial.printf("GPS NMEA detected on GPIO %u (%lu valid sentences)\n",
                  GPS_RX_CANDIDATES[gpsRxCandidateIndex], validSentences);
    return;
  }

  gpsRxCandidateIndex = (gpsRxCandidateIndex + 1) % GPS_RX_CANDIDATE_COUNT;
  gpsSerial.end();
  gpsSerial.begin(9600, SERIAL_8N1, GPS_RX_CANDIDATES[gpsRxCandidateIndex], GPS_TX_PIN);
  Serial.printf("No valid GPS NMEA yet; checking RX GPIO %u\n",
                GPS_RX_CANDIDATES[gpsRxCandidateIndex]);
}

void copyDestination(DestinationConfig *output) {
  portENTER_CRITICAL(&destinationMux);
  *output = destinationConfig;
  portEXIT_CRITICAL(&destinationMux);
}

bool setDestination(const char *value, bool hasCoordinates, double latitude, double longitude) {
  const char *name = value != nullptr && value[0] != '\0' ? value : "Set destination";
  portENTER_CRITICAL(&destinationMux);
  bool changed = destinationConfig.loaded &&
                 (strcmp(destinationConfig.name, name) != 0 ||
                  destinationConfig.hasCoordinates != hasCoordinates ||
                  (hasCoordinates && (destinationConfig.latitude != latitude ||
                                      destinationConfig.longitude != longitude)));
  if (!destinationConfig.loaded || changed) {
    snprintf(destinationConfig.name, sizeof(destinationConfig.name), "%s", name);
    destinationConfig.latitude = hasCoordinates ? latitude : 0.0;
    destinationConfig.longitude = hasCoordinates ? longitude : 0.0;
    destinationConfig.hasCoordinates = hasCoordinates;
    destinationConfig.revision++;
  }
  destinationConfig.loaded = true;
  portEXIT_CRITICAL(&destinationMux);
  return changed;
}

bool refreshDestination(char *updatedDestination, size_t outputSize) {
  if (!isApiHostConfigured()) return false;
  HttpClient http(activeApiClient(), activeApiHost(), activeApiPort());
  http.setHttpResponseTimeout(10000);
  http.beginRequest();
  int requestResult = http.get(String("/config/") + DEVICE_ID + ".json");
  if (requestResult != 0) {
    Serial.printf("Destination request failed: %d\n", requestResult);
    http.stop();
    return false;
  }
  http.endRequest();
  int responseCode = http.responseStatusCode();
  String body = responseCode > 0 ? http.responseBody() : "";
  http.stop();
  if (responseCode == 200) {
    StaticJsonDocument<384> response;
    if (deserializeJson(response, body) == DeserializationError::Ok) {
      JsonVariant latitudeValue = response["destination_latitude"];
      JsonVariant longitudeValue = response["destination_longitude"];
      bool hasCoordinates = latitudeValue.is<double>() && longitudeValue.is<double>();
      double latitude = hasCoordinates ? latitudeValue.as<double>() : 0.0;
      double longitude = hasCoordinates ? longitudeValue.as<double>() : 0.0;
      if (hasCoordinates && (latitude < -90.0 || latitude > 90.0 ||
                             longitude < -180.0 || longitude > 180.0)) {
        hasCoordinates = false;
      }
      bool changed = setDestination(response["to"] | "Set destination",
                                    hasCoordinates, latitude, longitude);
      if (changed) {
        DestinationConfig current;
        copyDestination(&current);
        snprintf(updatedDestination, outputSize, "%s", current.name);
      }
      return changed;
    }
  } else {
    Serial.printf("Destination response: %d\n", responseCode);
  }
  return false;
}

void sendTelemetry(const TelemetrySnapshot &snapshot) {
  if (!isApiHostConfigured()) return;
  StaticJsonDocument<512> document;
  document["device_id"] = DEVICE_ID;
  document["has_fix"] = snapshot.hasFix;
  if (snapshot.hasFix) {
    document["latitude"] = snapshot.latitude;
    document["longitude"] = snapshot.longitude;
  } else {
    document["latitude"] = nullptr;
    document["longitude"] = nullptr;
  }
  document["speed_kmh"] = snapshot.speedKmh;
  document["satellites"] = snapshot.satellites;
  if (snapshot.hasDestinationCoordinates) {
    document["destination_latitude"] = snapshot.destinationLatitude;
    document["destination_longitude"] = snapshot.destinationLongitude;
  } else {
    document["destination_latitude"] = nullptr;
    document["destination_longitude"] = nullptr;
  }
  document["from"] = CURRENT_PLACE;
  document["to"] = snapshot.destination;
  document["status"] = "in_progress";
  document["priority"] = "medium";
  document["modem_responding"] = modemAtResponsive;
  document["sim_ready"] = simCardReady;
  document["network_registered"] = cellularNetworkRegistered;
  document["network_status_known"] = cellularNetworkStatusKnown;
  document["sms_ready"] = smsModemConnected;
  document["cellular_data_connected"] = cellularDataConnected;
  document["signal_quality"] = cellularSignalQuality;
  document["last_seen_at"][".sv"] = "timestamp";
  document["updated_at"][".sv"] = "timestamp";
  String payload;
  serializeJson(document, payload);

  HttpClient http(activeApiClient(), activeApiHost(), activeApiPort());
  http.setHttpResponseTimeout(10000);
  http.beginRequest();
  int requestResult = http.put(API_PATH);
  if (requestResult != 0) {
    Serial.printf("Telemetry request failed: %d\n", requestResult);
    http.stop();
    return;
  }
  http.sendHeader("Content-Type", "application/json");
  http.sendHeader("Content-Length", payload.length());
  http.beginBody();
  http.print(payload);
  http.endRequest();
  int responseCode = http.responseStatusCode();
  String responseBody = responseCode > 0 ? http.responseBody() : "";
  if (responseCode >= 200 && responseCode < 300) {
    Serial.printf("Telemetry accepted (HTTP %d): %s\n", responseCode,
                  responseBody.c_str());
  } else {
    Serial.printf("Telemetry upload failed (HTTP %d): %s\n", responseCode,
                  responseBody.length() > 0 ? responseBody.c_str() : "no HTTP response body");
  }
  http.stop();
}

SimStatus reportSimStatus() {
  const SimStatus status = modem.getSimStatus();
  if (status == SIM_READY) {
    Serial.println("SIM status: ready");
  } else if (status == SIM_LOCKED) {
    Serial.println("SIM status: PIN/PUK locked; unlock the SIM in a phone and retry");
  } else {
    Serial.println("SIM status: unavailable; check SIM seating and module power");
  }
  return status;
}

bool initializeCellularModem(bool &simReady) {
  Serial.println("Checking SIMCom A7670C modem...");
  Serial.printf("UART1 wiring: A7670C TX -> ESP32 GPIO%d (RX), A7670C RX <- ESP32 GPIO%d (TX)\n",
                MODEM_RX_PIN, MODEM_TX_PIN);
  simReady = false;
  simCardReady = false;
  modemAtResponsive = false;
  modemVerboseAtReplies = false;

  bool atResponded = false;
  bool numericAtReply = false;
  for (uint8_t index = 0; index < MODEM_BAUD_CANDIDATE_COUNT; index++) {
    const uint32_t candidateBaud = MODEM_BAUD_CANDIDATES[index];
    String modemReply;
    Serial.printf("Probing A7670C UART at %lu baud...\n",
                  static_cast<unsigned long>(candidateBaud));
    if (probeModemAt(candidateBaud, modemReply)) {
      modemUartBaudRate = candidateBaud;
      modemAtResponsive = true;
      atResponded = true;
      numericAtReply = modemReplyHasNumericSuccess(modemReply);
      Serial.printf("A7670C AT reply received at %lu baud\n",
                    static_cast<unsigned long>(modemUartBaudRate));
      break;
    }
    if (modemReply.length() > 0) {
      Serial.printf("A7670C replied at %lu baud without an OK token; raw bytes:",
                    static_cast<unsigned long>(candidateBaud));
      for (size_t byteIndex = 0; byteIndex < modemReply.length(); byteIndex++) {
        Serial.printf(" %02X", static_cast<uint8_t>(modemReply[byteIndex]));
      }
      Serial.println();
    } else {
      Serial.printf("No bytes received from A7670C at %lu baud\n",
                    static_cast<unsigned long>(candidateBaud));
    }
  }

  if (!atResponded) {
    Serial.println("A7670C modem is not responding; SIM and SMS status are unknown. Check modem power/PWRKEY, A7670C TX->ESP32 GPIO26, A7670C RX<-ESP32 GPIO27, common ground, and UART voltage");
    return false;
  }
  if (numericAtReply) {
    Serial.println("A7670C is using numeric AT result codes (ATV0); switching to verbose replies");
  }
  String bootstrapVerboseReply;
  if (!sendModemAtCommand("ATV1", bootstrapVerboseReply, 1500)) {
    Serial.printf("A7670C could not switch to verbose mode for TinyGSM init: %s\n",
                  bootstrapVerboseReply.length() > 0 ? bootstrapVerboseReply.c_str() : "<no bytes>");
    return false;
  }
  if (!modem.init()) {
    Serial.println("A7670C initialization failed");
    reportSimStatus();
    return false;
  }
  // TinyGSM's A7672x init sends ATV0 in non-debug builds. Set verbose mode
  // after modem.init(), then verify with a fresh AT command before using its
  // GPRS routines (which wait for the literal OK result).
  String verboseReply;
  if (sendModemAtCommand("ATV1", verboseReply, 1500)) {
    String verificationReply;
    modemVerboseAtReplies = sendModemAtCommand("AT", verificationReply, 1500) &&
                            verificationReply.indexOf("OK") >= 0;
    if (modemVerboseAtReplies) {
      Serial.println("A7670C verbose AT result codes verified after TinyGSM init");
    } else {
      Serial.printf("A7670C stayed in numeric result mode after ATV1; verify reply: %s\n",
                    verificationReply.length() > 0 ? verificationReply.c_str() : "<no bytes>");
    }
  } else {
    modemVerboseAtReplies = false;
    Serial.printf("A7670C did not accept ATV1 after TinyGSM init: %s\n",
                  verboseReply.length() > 0 ? verboseReply.c_str() : "<no bytes>");
  }
  simReady = reportSimStatus() == SIM_READY;
  simCardReady = simReady;
  Serial.println("A7670C initialized; checking mobile network registration separately");
  return true;
}

bool modemReplyHasNumericSuccess(const String &reply) {
  String line;
  line.reserve(16);
  for (size_t index = 0; index < reply.length(); index++) {
    const char value = reply[index];
    if (value == '\r' || value == '\n') {
      line.trim();
      if (line == "0") return true;
      line = "";
    } else if (line.length() < 32) {
      line += value;
    }
  }
  line.trim();
  return line == "0";
}

bool modemReplyIndicatesSuccess(const String &reply) {
  return reply.indexOf("OK") >= 0 || modemReplyHasNumericSuccess(reply);
}

bool sendModemAtCommand(const char *command, String &reply,
                        unsigned long timeoutMs) {
  while (modemSerial.available()) modemSerial.read();
  reply = "";
  reply.reserve(96);
  modemSerial.print(command);
  modemSerial.print("\r\n");

  const unsigned long startedAt = millis();
  while (millis() - startedAt < timeoutMs) {
    while (modemSerial.available()) {
      if (reply.length() < 128) {
        reply += static_cast<char>(modemSerial.read());
      } else {
        modemSerial.read();
      }
    }
    if (modemReplyIndicatesSuccess(reply)) return true;
    delay(1);
  }
  return modemReplyIndicatesSuccess(reply);
}

bool probeModemAt(uint32_t baudRate, String &reply) {
  modemSerial.begin(baudRate, SERIAL_8N1, MODEM_RX_PIN, MODEM_TX_PIN);
  delay(100);
  reply = "";
  reply.reserve(96);

  for (uint8_t attempt = 0; attempt < 3; attempt++) {
    while (modemSerial.available()) modemSerial.read();
    modemSerial.print("AT\r\n");
    modemSerial.flush();

    const unsigned long startedAt = millis();
    while (millis() - startedAt < 500) {
      while (modemSerial.available()) {
        const char value = static_cast<char>(modemSerial.read());
        if (reply.length() < 128) reply += value;
      }
      if (modemReplyIndicatesSuccess(reply)) return true;
      delay(1);
    }
    delay(100);
  }

  return modemReplyIndicatesSuccess(reply);
}

bool connectCellularData() {
  if (!modemVerboseAtReplies) {
    Serial.println("Cellular data connect deferred: TinyGSM requires verbose AT replies, but ATV1 is not confirmed");
    return false;
  }
  // The A7670C keeps PDP data active across an ESP32 reset.  TinyGSM must
  // still rebuild its TCP/TLS services once per ESP32 boot; otherwise the
  // modem reports data connected but rejects CCHSSLCFG/CCHOPEN.
  if (cellularSessionInitialized && modem.isGprsConnected()) return true;
  Serial.printf("Connecting to Smart cellular data with APN '%s'...\n", CELLULAR_APN);
  bool connected = modem.gprsConnect(CELLULAR_APN, CELLULAR_APN_USER, CELLULAR_APN_PASSWORD);
  cellularSessionInitialized = connected;
  if (connected) {
    Serial.println("Cellular data connected");
    cellularPacketNetworkRegistered = true;
    cellularNetworkRegistered = true;
    cellularNetworkStatusKnown = true;
  } else {
    Serial.printf("Cellular data connection failed; signal quality=%d (0-31, 99=unknown)\n",
                  modem.getSignalQuality());
    Serial.println("Verify Smart APN 'internet', data promo/balance, LTE coverage, antenna, and modem power");
    Serial.println("Network registration can succeed even when the SIM has no usable packet-data promo");
  }
  return connected;
}

bool configureCellularTls() {
  if (!modem.deleteCertificate("\"gtsr1.pem\"")) {
    Serial.println("Existing cellular TLS root certificate was not deleted; attempting install");
  }
  if (!modem.loadCertificate(CELLULAR_ROOT_CA_FILE, GTS_ROOT_R1_PEM,
                             sizeof(GTS_ROOT_R1_PEM) - 1)) {
    Serial.println("Failed to install GTS Root R1 in the A7670C modem");
    return false;
  }
  if (!cellularTlsContext.isAttached()) {
    Serial.println("Failed to attach the cellular TLS context");
    return false;
  }
  cellularTlsContext.setSSLAuthMode(SSLAuthMode::CA_VALIDATION);
  cellularTlsContext.setSSLVersion(SSLVersion::TLS1_2);
  cellularTlsContext.setCACertName(CELLULAR_ROOT_CA_FILE);
  Serial.println("A7670C native TLS is configured with GTS Root R1");
  return true;
}

String summarizeSmsModemReply(const String &reply, const char *fallback) {
  const char *errorMarkers[] = {"+CMS ERROR:", "+CME ERROR:"};
  for (const char *marker : errorMarkers) {
    int errorAt = reply.indexOf(marker);
    if (errorAt >= 0) {
      int endAt = reply.indexOf('\n', errorAt);
      String summary = reply.substring(errorAt, endAt >= 0 ? endAt : reply.length());
      summary.trim();
      return summary;
    }
  }
  if (reply.indexOf("ERROR") >= 0) return "ERROR";
  return fallback;
}

bool waitForSmsModemReply(String &reply, const char *expected,
                          unsigned long timeoutMs) {
  const unsigned long startedAt = millis();
  while (millis() - startedAt < timeoutMs) {
    while (modemSerial.available()) {
      char value = static_cast<char>(modemSerial.read());
      if (reply.length() < 512) reply += value;
      if (reply.indexOf("+CMS ERROR:") >= 0 ||
          reply.indexOf("+CME ERROR:") >= 0 || reply.indexOf("\r\nERROR") >= 0) {
        return false;
      }
      if (expected[0] == '>' && value == '>') return true;
      if (reply.indexOf(expected) >= 0 ||
          (strcmp(expected, "OK") == 0 && modemReplyHasNumericSuccess(reply))) {
        return true;
      }
    }
    delay(1);
  }
  return false;
}

bool sendSmsWithModemReply(const String &number, const String &message) {
  if (number.length() == 0 || number[0] != '+') {
    Serial.println("SMS not sent: recipient must use international +country-code format");
    return false;
  }
  if (message.length() > 160) {
    Serial.printf("SMS not sent: text-mode message is too long (%u characters)\n",
                  static_cast<unsigned>(message.length()));
    return false;
  }

  while (modemSerial.available()) modemSerial.read();
  String reply;
  reply.reserve(256);
  modemSerial.print("AT+CMGF=1\r\n");
  if (!waitForSmsModemReply(reply, "OK", 3000)) {
    Serial.printf("SMS setup reply: %s\n",
                  summarizeSmsModemReply(reply, "timeout waiting for CMGF OK").c_str());
    return false;
  }

  reply = "";
  modemSerial.print("AT+CSCS=\"GSM\"\r\n");
  if (!waitForSmsModemReply(reply, "OK", 3000)) {
    Serial.printf("SMS character-set reply: %s\n",
                  summarizeSmsModemReply(reply, "timeout waiting for CSCS OK").c_str());
    return false;
  }

  reply = "";
  modemSerial.print("AT+CMGS=\"");
  modemSerial.print(number);
  modemSerial.print("\"\r\n");
  if (!waitForSmsModemReply(reply, ">", 10000)) {
    Serial.printf("SMS prompt reply: %s\n",
                  summarizeSmsModemReply(reply, "timeout waiting for CMGS prompt").c_str());
    return false;
  }

  reply = "";
  modemSerial.print(message);
  modemSerial.write(static_cast<uint8_t>(0x1A));
  modemSerial.flush();
  const bool gotMessageReference = waitForSmsModemReply(reply, "+CMGS:", 60000);
  const bool gotFinalOk = gotMessageReference &&
                          waitForSmsModemReply(reply, "OK", 10000);
  if (!gotMessageReference || !gotFinalOk) {
    Serial.printf("SMS send modem reply: %s\n",
                  summarizeSmsModemReply(reply, "timeout waiting for +CMGS and OK").c_str());
    return false;
  }

  int referenceAt = reply.indexOf("+CMGS:");
  int referenceEnd = referenceAt >= 0 ? reply.indexOf('\n', referenceAt) : -1;
  String reference = referenceAt >= 0
      ? reply.substring(referenceAt, referenceEnd >= 0 ? referenceEnd : reply.length())
      : String("+CMGS accepted");
  reference.trim();
  Serial.printf("SMS modem accepted: %s\n", reference.c_str());
  return true;
}

bool sendStatusSms(const TelemetrySnapshot *snapshot) {
  if (strcmp(SMS_PHONE_NUMBER, "SET_PHONE_NUMBER") == 0) return false;

  String message;
  if (snapshot == nullptr || !snapshot->hasFix) {
    message = "Fleet tracker online, waiting for GPS fix. Cellular data ";
  } else {
    message = "Hello sir/ma'am, your fleet tracker is online with GPS fix. Cellular data ";
    message += cellularDataConnected ? "connected. " : "disconnected. ";
    message += "Lat=" + String(snapshot->latitude, 6);
    message += " Longitude=" + String(snapshot->longitude, 6);
    message += " Speed=" + String(snapshot->speedKmh, 1) + " km/h.";
    bool sent = sendSmsWithModemReply(String(SMS_PHONE_NUMBER), message);
    if (sent) {
      smsModemConnected = true;
      cellularNetworkRegistered = true;
    }
    Serial.printf("GPS status SMS %s\n", sent ? "sent" : "failed");
    return sent;
  }
  message += cellularDataConnected ? "connected." : "disconnected.";

  bool sent = sendSmsWithModemReply(String(SMS_PHONE_NUMBER), message);
  if (sent) {
    smsModemConnected = true;
    cellularNetworkRegistered = true;
  }
  Serial.printf("GPS status SMS %s\n", sent ? "sent" : "failed");
  return sent;
}

bool sendRouteAssignedSms(const char *destinationName) {
  if (strcmp(SMS_PHONE_NUMBER, "SET_PHONE_NUMBER") == 0) return false;
  String message = "Fleet tracker route assigned to: ";
  message += destinationName;
  bool sent = sendSmsWithModemReply(String(SMS_PHONE_NUMBER), message);
  if (sent) {
    smsModemConnected = true;
    cellularNetworkRegistered = true;
  }
  Serial.printf("Route assignment SMS %s\n", sent ? "sent" : "failed");
  return sent;
}

bool sendArrivalSms(const char *destinationName, const TelemetrySnapshot &snapshot) {
  if (strcmp(SMS_PHONE_NUMBER, "SET_PHONE_NUMBER") == 0) return false;
  String message = "Fleet tracker arrived at: ";
  message += destinationName;
  message += ". Lat=" + String(snapshot.latitude, 6);
  message += " Lon=" + String(snapshot.longitude, 6);
  bool sent = sendSmsWithModemReply(String(SMS_PHONE_NUMBER), message);
  if (sent) {
    smsModemConnected = true;
    cellularNetworkRegistered = true;
  }
  Serial.printf("Arrival SMS %s\n", sent ? "sent" : "failed");
  return sent;
}

bool sendLocationFallbackSms(const TelemetrySnapshot &snapshot) {
  if (strcmp(SMS_PHONE_NUMBER, "SET_PHONE_NUMBER") == 0 || !snapshot.hasFix) return false;

  String message = "GPS (data offline) Lat=" + String(snapshot.latitude, 6);
  message += " Lon=" + String(snapshot.longitude, 6);
  message += " Speed=" + String(snapshot.speedKmh, 1) + "km/h";
  message += " SAT=" + String(snapshot.satellites);
  bool sent = sendSmsWithModemReply(String(SMS_PHONE_NUMBER), message);
  if (sent) {
    smsModemConnected = true;
    cellularNetworkRegistered = true;
  }
  Serial.printf("Offline GPS location SMS %s\n", sent ? "sent" : "failed");
  return sent;
}

const char *registrationStatusName(int status) {
  if (status < 0) return "no registration response";
  if (status == 6) return "registered for SMS only (home)";
  if (status == 7) return "registered for SMS only (roaming)";
  if (status == 11) return "emergency bearer only";

  switch (static_cast<A7672XRegStatus>(status)) {
    case A7672XRegStatus::REG_OK_HOME: return "registered (home)";
    case A7672XRegStatus::REG_OK_ROAMING: return "registered (roaming)";
    case A7672XRegStatus::REG_SEARCHING: return "searching";
    case A7672XRegStatus::REG_DENIED: return "registration denied";
    case A7672XRegStatus::REG_UNREGISTERED: return "not registered";
    case A7672XRegStatus::REG_UNKNOWN: return "registration unknown";
    case A7672XRegStatus::REG_NO_RESULT: return "no registration response";
    default: return "unrecognized registration status";
  }
}

bool isKnownRegistrationStatus(int status) {
  if (status == 6 || status == 7 || status == 11) return true;
  switch (static_cast<A7672XRegStatus>(status)) {
    case A7672XRegStatus::REG_UNREGISTERED:
    case A7672XRegStatus::REG_SEARCHING:
    case A7672XRegStatus::REG_DENIED:
    case A7672XRegStatus::REG_OK_HOME:
    case A7672XRegStatus::REG_OK_ROAMING:
      return true;
    case A7672XRegStatus::REG_NO_RESULT:
    case A7672XRegStatus::REG_UNKNOWN:
    default:
      return false;
  }
}

bool queryModemResponse(const char *command, String &response) {
  while (modemSerial.available()) modemSerial.read();
  response = "";
  response.reserve(192);
  modemSerial.print("AT");
  modemSerial.print(command);
  modemSerial.print("\r\n");

  const unsigned long startedAt = millis();
  while (millis() - startedAt < MODEM_AT_QUERY_TIMEOUT_MS) {
    while (modemSerial.available()) {
      response += static_cast<char>(modemSerial.read());

      String trimmed = response;
      trimmed.trim();
      const int lastLineBreak = trimmed.lastIndexOf('\n');
      String finalLine = trimmed.substring(lastLineBreak + 1);
      finalLine.trim();
      if (finalLine == "OK" || finalLine == "0") return true;
      if (finalLine == "ERROR" || finalLine.startsWith("+CME ERROR:") ||
          finalLine.startsWith("+CMS ERROR:")) {
        return false;
      }
    }
    delay(1);
  }

  response.trim();
  return false;
}

int parseRegistrationStatus(const String &response) {
  const int colon = response.indexOf(':');
  if (colon < 0) {
    return -1;
  }

  String fields = response.substring(colon + 1);
  fields.trim();
  const int comma = fields.indexOf(',');
  if (comma < 0) return fields.toInt();

  String first = fields.substring(0, comma);
  String second = fields.substring(comma + 1);
  first.trim();
  second.trim();
  if (second.length() > 0 && isDigit(second[0])) return second.toInt();
  return first.toInt();
}

int queryRegistrationStatus(const char *command, String &response) {
  if (!queryModemResponse(command, response)) return -1;
  return parseRegistrationStatus(response);
}

bool isRegisteredStatus(int status) {
  return status == static_cast<int>(A7672XRegStatus::REG_OK_HOME) ||
         status == static_cast<int>(A7672XRegStatus::REG_OK_ROAMING);
}

bool isSmsRegisteredStatus(int status) {
  return isRegisteredStatus(status) || status == 6 || status == 7;
}

bool copyLatestSnapshot(TelemetrySnapshot *snapshot) {
  portENTER_CRITICAL(&latestSnapshotMux);
  bool hasFix = latestSnapshotHasFix;
  if (hasFix) *snapshot = latestSnapshot;
  portEXIT_CRITICAL(&latestSnapshotMux);
  return hasFix;
}

void networkTask(void *parameter) {
  (void)parameter;
  modemSerial.begin(115200, SERIAL_8N1, MODEM_RX_PIN, MODEM_TX_PIN);
  Serial.println("Wi-Fi disabled; A7670C cellular HTTPS is the only API path");
  Serial.printf("Cellular APN: %s\n", CELLULAR_APN);

  bool connectedLogged = false;
  unsigned long lastCellularAttempt = 0;
  unsigned long lastTlsAttempt = 0;
  unsigned long lastNetworkPoll = 0;
  const int REGISTRATION_UNREPORTED = -999;
  int lastCircuitRegistration = REGISTRATION_UNREPORTED;
  int lastPacketRegistration = REGISTRATION_UNREPORTED;
  int lastLteRegistration = REGISTRATION_UNREPORTED;
  int lastPacketAttach = REGISTRATION_UNREPORTED;
  uint8_t unknownRegistrationPolls = 0;
  unsigned long lastConfig = 0;
  unsigned long lastModemAttempt = 0;
  unsigned long lastSmsAttempt = 0;
  unsigned long lastLocationSmsAt = 0;
  unsigned long lastRouteSmsAttempt = 0;
  unsigned long lastArrivalSmsAttempt = 0;
  unsigned long statusReadyAt = 0;
  bool startupSmsSent = false;
  bool modemInitialized = false;
  bool simReady = false;
  bool gpsSmsStateKnown = false;
  bool lastGpsSmsHadFix = false;
  bool lastCellularSmsConnected = false;
  bool pendingRouteSms = false;
  bool pendingArrivalSms = false;
  bool arrivalNotified = false;
  char pendingRouteDestination[64] = "";
  char pendingArrivalDestination[64] = "";
  TelemetrySnapshot pendingArrivalSnapshot = {};

  for (;;) {
    if (!modemInitialized &&
        (lastModemAttempt == 0 || millis() - lastModemAttempt >= MODEM_INIT_RETRY_INTERVAL)) {
      lastModemAttempt = millis();
      modemInitialized = initializeCellularModem(simReady);
    }

    if (modemInitialized && !simReady &&
        (lastModemAttempt == 0 || millis() - lastModemAttempt >= MODEM_INIT_RETRY_INTERVAL)) {
      lastModemAttempt = millis();
      simReady = reportSimStatus() == SIM_READY;
      simCardReady = simReady;
    }

    if (modemInitialized && simReady &&
        (lastNetworkPoll == 0 || millis() - lastNetworkPoll >= NETWORK_POLL_INTERVAL)) {
      lastNetworkPoll = millis();
      String atHealthReply;
      if (!sendModemAtCommand("AT", atHealthReply, 1000)) {
        Serial.printf("A7670C AT health check failed; reply: %s\n",
                      atHealthReply.length() > 0 ? atHealthReply.c_str() : "<no bytes>");
        Serial.println("A7670C stopped responding; reinitializing modem");
        modemAtResponsive = false;
        modemInitialized = false;
        simReady = false;
        simCardReady = false;
        cellularNetworkRegistered = false;
        cellularNetworkStatusKnown = false;
        cellularPacketNetworkRegistered = false;
        lastCircuitRegistration = REGISTRATION_UNREPORTED;
        lastPacketRegistration = REGISTRATION_UNREPORTED;
        lastLteRegistration = REGISTRATION_UNREPORTED;
        lastPacketAttach = REGISTRATION_UNREPORTED;
        unknownRegistrationPolls = 0;
        smsModemConnected = false;
        cellularDataConnected = false;
        cellularTlsReady = false;
        cellularSessionInitialized = false;
      } else {
        cellularSignalQuality = modem.getSignalQuality();
        const bool wasRegistered = cellularNetworkRegistered;
        const bool wasPacketRegistered = cellularPacketNetworkRegistered;
        String circuitResponse;
        String packetResponse;
        String lteResponse;
        String packetAttachResponse;
        int circuitRegistration = queryRegistrationStatus("+CREG?", circuitResponse);
        int packetRegistration = queryRegistrationStatus("+CGREG?", packetResponse);
        int lteRegistration = queryRegistrationStatus("+CEREG?", lteResponse);
        const bool packetAttachReported = queryModemResponse("+CGATT?", packetAttachResponse);
        const int packetAttach = packetAttachReported
                                     ? parseRegistrationStatus(packetAttachResponse)
                                     : -1;
        if (!isKnownRegistrationStatus(circuitRegistration) &&
            !isKnownRegistrationStatus(packetRegistration) &&
            !isKnownRegistrationStatus(lteRegistration)) {
          // Use TinyGSM's built-in CREG parser as a fallback if raw AT replies
          // were unavailable or had an unexpected format.
          const int modemRegistration = static_cast<int>(modem.getRegistrationStatus());
          if (isKnownRegistrationStatus(modemRegistration)) {
            circuitRegistration = modemRegistration;
            circuitResponse = "TinyGSM registration fallback";
          }
        }
        const bool smsRegistered = isSmsRegisteredStatus(circuitRegistration) ||
                                   isSmsRegisteredStatus(packetRegistration) ||
                                   isSmsRegisteredStatus(lteRegistration);
        const bool packetRegistered = isRegisteredStatus(circuitRegistration) ||
                                      isRegisteredStatus(packetRegistration) ||
                                      isRegisteredStatus(lteRegistration) ||
                                      packetAttach == 1;
        const bool allRegistrationResponsesKnown =
            isKnownRegistrationStatus(circuitRegistration) &&
            isKnownRegistrationStatus(packetRegistration) &&
            isKnownRegistrationStatus(lteRegistration);
        if (smsRegistered) {
          smsModemConnected = true;
          cellularNetworkRegistered = true;
          cellularNetworkStatusKnown = true;
          unknownRegistrationPolls = 0;
        } else if (allRegistrationResponsesKnown) {
          smsModemConnected = false;
          cellularNetworkRegistered = packetRegistered;
          cellularNetworkStatusKnown = true;
          unknownRegistrationPolls = 0;
        } else {
          // Keep a previously confirmed SMS/network state across partial replies.
          if (unknownRegistrationPolls < 3) ++unknownRegistrationPolls;
          if (unknownRegistrationPolls >= 3 && !smsModemConnected &&
              !cellularPacketNetworkRegistered) {
            cellularNetworkRegistered = false;
            cellularNetworkStatusKnown = false;
          }
        }
        if (packetRegistered) {
          cellularPacketNetworkRegistered = true;
          cellularNetworkRegistered = true;
          cellularNetworkStatusKnown = true;
          unknownRegistrationPolls = 0;
        } else if (allRegistrationResponsesKnown) {
          cellularPacketNetworkRegistered = false;
        }
        if (packetAttach == 1) {
          cellularPacketNetworkRegistered = true;
          cellularNetworkRegistered = true;
          cellularNetworkStatusKnown = true;
        }

        if (circuitRegistration != lastCircuitRegistration ||
            packetRegistration != lastPacketRegistration ||
            lteRegistration != lastLteRegistration || packetAttach != lastPacketAttach) {
          Serial.printf("A7670C registration: CREG=%d (%s) [%s], CGREG=%d (%s) [%s], CEREG=%d (%s) [%s], CGATT=%d [%s]; signal quality=%d (0-31, 99=unknown)\n",
                        circuitRegistration,
                        registrationStatusName(circuitRegistration),
                        circuitResponse.c_str(), packetRegistration,
                        registrationStatusName(packetRegistration),
                        packetResponse.c_str(), lteRegistration,
                        registrationStatusName(lteRegistration),
                        lteResponse.c_str(), packetAttach,
                        packetAttachResponse.c_str(), cellularSignalQuality);
          lastCircuitRegistration = circuitRegistration;
          lastPacketRegistration = packetRegistration;
          lastLteRegistration = lteRegistration;
          lastPacketAttach = packetAttach;
          if (!cellularNetworkRegistered) {
            String operatorResponse;
            if (queryModemResponse("+COPS?", operatorResponse)) {
              Serial.printf("Selected mobile operator: %s\n", operatorResponse.c_str());
            } else {
              Serial.printf("Could not read selected mobile operator: %s\n",
                            operatorResponse.c_str());
            }
          }
        }
        if (cellularNetworkRegistered && !wasRegistered) {
          Serial.println(smsModemConnected
                             ? "A7670C registered for SMS; packet data status is checked separately"
                             : "A7670C packet-domain registration detected");
          statusReadyAt = millis();
          startupSmsSent = false;
          lastSmsAttempt = 0;
          TelemetrySnapshot snapshot;
          bool hasFix = copyLatestSnapshot(&snapshot);
          lastGpsSmsHadFix = hasFix;
          lastCellularSmsConnected = cellularDataConnected;
          gpsSmsStateKnown = true;
          lastLocationSmsAt = millis();
        } else if (!cellularNetworkRegistered && wasRegistered) {
          Serial.println(cellularNetworkStatusKnown
                             ? "A7670C lost mobile network registration"
                             : "Registration replies stayed unavailable; clearing the data link");
          cellularDataConnected = false;
          cellularTlsReady = false;
        }
        if (!cellularPacketNetworkRegistered && wasPacketRegistered) {
          Serial.println("A7670C lost packet-data registration; clearing the data session");
          cellularDataConnected = false;
          cellularTlsReady = false;
        }
      }
    }

    if (cellularDataConnected && !cellularTlsReady &&
        (lastTlsAttempt == 0 || millis() - lastTlsAttempt >= 15000)) {
      lastTlsAttempt = millis();
      cellularTlsReady = configureCellularTls();
    }

    TelemetrySnapshot snapshot;
    bool hasNewSnapshot = xQueueReceive(telemetryQueue, &snapshot, 0) == pdTRUE;
    bool statusStateChanged = false;
    if (hasNewSnapshot) {
      if (!gpsSmsStateKnown) {
        lastGpsSmsHadFix = snapshot.hasFix;
        gpsSmsStateKnown = true;
      } else if (snapshot.hasFix != lastGpsSmsHadFix) {
        lastGpsSmsHadFix = snapshot.hasFix;
        statusStateChanged = true;
      }

      DestinationConfig currentDestination;
      copyDestination(&currentDestination);
      if (snapshot.hasFix && currentDestination.hasCoordinates &&
          snapshot.destinationRevision == currentDestination.revision && !arrivalNotified) {
        double distanceMeters = TinyGPSPlus::distanceBetween(
            snapshot.latitude, snapshot.longitude,
            currentDestination.latitude, currentDestination.longitude);
        if (distanceMeters <= ARRIVAL_RADIUS_METERS) {
          arrivalNotified = true;
          pendingArrivalSms = true;
          snprintf(pendingArrivalDestination, sizeof(pendingArrivalDestination), "%s",
                   currentDestination.name);
          pendingArrivalSnapshot = snapshot;
          lastArrivalSmsAttempt = 0;
        }
      }

      if (isApiHostConfigured()) {
        sendTelemetry(snapshot);
      }
    }

    bool dataConnected = cellularDataConnected;
    if (gpsSmsStateKnown && dataConnected != lastCellularSmsConnected) {
      lastCellularSmsConnected = dataConnected;
      statusStateChanged = true;
    }

    if (modemInitialized && simReady && startupSmsSent && statusStateChanged) {
      TelemetrySnapshot latestSnapshotCopy;
      bool hasFix = copyLatestSnapshot(&latestSnapshotCopy);
      sendStatusSms(hasFix ? &latestSnapshotCopy : nullptr);
      lastSmsAttempt = millis();
    }

    if (modemInitialized && simReady && !startupSmsSent &&
        strcmp(SMS_PHONE_NUMBER, "SET_PHONE_NUMBER") != 0 &&
        millis() - statusReadyAt >= INITIAL_STATUS_DELAY &&
        (lastSmsAttempt == 0 || millis() - lastSmsAttempt >= SMS_RETRY_INTERVAL)) {
      TelemetrySnapshot latestSnapshotCopy;
      bool hasFix = copyLatestSnapshot(&latestSnapshotCopy);
      startupSmsSent = sendStatusSms(hasFix ? &latestSnapshotCopy : nullptr);
      lastSmsAttempt = millis();
      lastGpsSmsHadFix = hasFix;
      lastCellularSmsConnected = cellularDataConnected;
      gpsSmsStateKnown = true;
    }

    // Give the startup SMS its first send attempt before TinyGSM starts its
    // potentially slow packet-data attach sequence.
    if ((cellularPacketNetworkRegistered || smsModemConnected) &&
        (startupSmsSent || lastSmsAttempt > 0 ||
         strcmp(SMS_PHONE_NUMBER, "SET_PHONE_NUMBER") == 0) &&
        (lastCellularAttempt == 0 || millis() - lastCellularAttempt >= CELLULAR_RECONNECT_INTERVAL)) {
      lastCellularAttempt = millis();
      cellularDataConnected = connectCellularData();
    }

    if (modemInitialized && simReady && pendingRouteSms &&
        (lastRouteSmsAttempt == 0 || millis() - lastRouteSmsAttempt >= SMS_RETRY_INTERVAL)) {
      lastRouteSmsAttempt = millis();
      if (sendRouteAssignedSms(pendingRouteDestination)) pendingRouteSms = false;
    }

    if (modemInitialized && simReady && pendingArrivalSms &&
        (lastArrivalSmsAttempt == 0 || millis() - lastArrivalSmsAttempt >= SMS_RETRY_INTERVAL)) {
      lastArrivalSmsAttempt = millis();
      if (sendArrivalSms(pendingArrivalDestination, pendingArrivalSnapshot)) {
        pendingArrivalSms = false;
      }
    }

    if (cellularDataConnected) {
      lastLocationSmsAt = millis();
    } else if (modemInitialized && simReady &&
               strcmp(SMS_PHONE_NUMBER, "SET_PHONE_NUMBER") != 0 &&
               millis() - lastLocationSmsAt >= SMS_LOCATION_FALLBACK_INTERVAL) {
      TelemetrySnapshot latestSnapshotCopy;
      if (copyLatestSnapshot(&latestSnapshotCopy) && latestSnapshotCopy.hasFix) {
        lastLocationSmsAt = millis();
        sendLocationFallbackSms(latestSnapshotCopy);
      }
    }

    if (!isApiHostConfigured()) {
      connectedLogged = false;
      vTaskDelay(pdMS_TO_TICKS(100));
      continue;
    }

    if (!connectedLogged) {
      Serial.println("Telemetry API connection is ready via cellular HTTPS");
      connectedLogged = true;
      lastConfig = 0;
    }

    if (millis() - lastConfig >= CONFIG_INTERVAL) {
      lastConfig = millis();
      char updatedDestination[64];
      if (refreshDestination(updatedDestination, sizeof(updatedDestination))) {
        arrivalNotified = false;
        pendingArrivalSms = false;
        lastArrivalSmsAttempt = 0;
        if (strcmp(updatedDestination, "Set destination") != 0) {
          snprintf(pendingRouteDestination, sizeof(pendingRouteDestination), "%s",
                   updatedDestination);
          pendingRouteSms = true;
          lastRouteSmsAttempt = 0;
        } else {
          pendingRouteSms = false;
        }
      }
    }

    vTaskDelay(pdMS_TO_TICKS(100));
  }
}

void drawWaiting() {
  tft.fillRect(0, 16, 160, 64, ST7735_BLACK);
  tft.setTextColor(ST7735_YELLOW);
  tft.setCursor(2, 16);
  tft.print("GPS NO FIX");
  tft.setCursor(74, 16);
  tft.print("SAT=");
  tft.print(gps.satellites.isValid() ? gps.satellites.value() : 0);
  tft.setCursor(2, 26);
  tft.print("LAT=--");
  tft.setCursor(2, 36);
  tft.print("LON=--");
  tft.setCursor(2, 46);
  tft.print("SPEED=-- km/h");
  tft.setCursor(2, 56);
  tft.print(cellularDataConnected ? "CELL:ONLINE" :
            cellularPacketNetworkRegistered ? "DATA:WAIT" :
            smsModemConnected ? "SMS:ONLY" :
            cellularNetworkStatusKnown ? "NET:SEARCH" : "NET:CHECK");
  tft.setCursor(2, 66);
  tft.print(smsModemConnected ? "SMS:READY" :
            simCardReady ? "SMS:CHECK" : "SMS:WAIT");
}

void drawData() {
  tft.fillRect(0, 16, 160, 64, ST7735_BLACK);
  tft.setTextColor(ST7735_GREEN);
  tft.setCursor(2, 16);
  tft.print("GPS FIX SAT=");
  tft.print(gps.satellites.isValid() ? gps.satellites.value() : 0);
  tft.setCursor(2, 26);
  tft.printf("LAT=%.6f", gps.location.lat());
  tft.setCursor(2, 36);
  tft.printf("LON=%.6f", gps.location.lng());
  tft.setCursor(2, 46);
  if (gps.speed.isValid() && gps.speed.age() <= GPS_FIX_MAX_AGE_MS) {
    tft.printf("SPEED=%.2f km/h", gps.speed.kmph());
  } else {
    tft.print("SPEED=-- km/h");
  }
  tft.setCursor(2, 56);
  tft.print(cellularDataConnected ? "CELL:ONLINE" :
            cellularPacketNetworkRegistered ? "DATA:WAIT" :
            smsModemConnected ? "SMS:ONLY" :
            cellularNetworkStatusKnown ? "NET:SEARCH" : "NET:CHECK");
  tft.setCursor(2, 66);
  tft.print(smsModemConnected ? "SMS:READY" :
            simCardReady ? "SMS:CHECK" : "SMS:WAIT");
}

void testDisplayColors() {
  tft.fillScreen(ST7735_RED);
  delay(250);
  tft.fillScreen(ST7735_GREEN);
  delay(250);
  tft.fillScreen(ST7735_BLUE);
  delay(250);
  tft.fillScreen(ST7735_BLACK);
}

void reportSerialStatus() {
  if (millis() - lastSerialReport < SERIAL_REPORT_INTERVAL) return;
  lastSerialReport = millis();

  if (hasCurrentGpsFix()) {
    Serial.print("GPS FIX | LAT=");
    Serial.print(gps.location.lat(), 6);
    Serial.print(" | LON=");
    Serial.print(gps.location.lng(), 6);
    Serial.print(" | SPEED=");
    Serial.print(gps.speed.isValid() && gps.speed.age() <= GPS_FIX_MAX_AGE_MS
                     ? gps.speed.kmph()
                     : 0.0,
                 2);
    Serial.print(" km/h | SAT=");
    Serial.println(gps.satellites.isValid() ? gps.satellites.value() : 0);
  } else {
    Serial.print("GPS NO FIX | SAT=");
    Serial.print(gps.satellites.isValid() ? gps.satellites.value() : 0);
    Serial.print(" | chars=");
    Serial.print(gps.charsProcessed());
    Serial.print(" | checksum errors=");
    Serial.println(gps.failedChecksum());
  }

  if (!modemAtResponsive) {
    Serial.println("Modem status unknown: A7670C has not answered AT commands");
  } else if (cellularDataConnected) {
    Serial.println("Cellular data connected");
  } else if (cellularPacketNetworkRegistered) {
    Serial.println("Network registered; cellular data disconnected, retrying APN/promo access");
  } else if (smsModemConnected) {
    Serial.println("SMS network registered; packet-data registration is not confirmed");
  } else if (!cellularNetworkStatusKnown) {
    Serial.println("Network registration status unavailable; waiting for a valid modem reply");
  } else {
    Serial.println("Modem reports no network registration; check signal and carrier service");
  }
  if (!modemAtResponsive) {
    Serial.println("A7670C modem is not responding; SIM and SMS status are unknown");
  } else if (smsModemConnected) {
    Serial.println("A7670C SMS registration confirmed");
  } else if (simCardReady && !cellularNetworkStatusKnown) {
    Serial.println("SIM is ready; SMS will be tested by an outbound send");
  } else if (simCardReady) {
    Serial.println("SIM is ready; SMS send can be tested while registration is checked");
  } else {
    Serial.println("SIM is not ready; SMS cannot be sent");
  }
}

void setup() {
  Serial.begin(115200);
  gpsSerial.begin(9600, SERIAL_8N1, GPS_RX_CANDIDATES[0], GPS_TX_PIN);

  SPI.begin(TFT_SCK, -1, TFT_MOSI, TFT_CS);
  tft.initR(INITR_MINI160x80);
  tft.setRotation(1);
  tft.setTextWrap(false);
  testDisplayColors();
  tft.fillScreen(ST7735_BLACK);
  tft.setTextColor(ST7735_CYAN);
  tft.setCursor(2, 2);
  tft.print("GPS TRACKER");
  tft.drawFastHLine(0, 12, 160, ST7735_WHITE);
  drawWaiting();

  Serial.println("GPS tracker booted");
  telemetryQueue = xQueueCreate(1, sizeof(TelemetrySnapshot));
  if (telemetryQueue != nullptr) {
    xTaskCreate(networkTask, "network", 8192, nullptr, 1, nullptr);
  } else {
    Serial.println("Unable to create telemetry queue");
  }
}

void loop() {
  while (gpsSerial.available()) gps.encode(gpsSerial.read());
  probeGpsRxPin();
  reportSerialStatus();
  if (millis() - lastDisplay < DISPLAY_INTERVAL) return;
  lastDisplay = millis();
  bool hasFix = hasCurrentGpsFix();
  if (hasFix) drawData();
  else drawWaiting();

  TelemetrySnapshot snapshot = {};
  snapshot.hasFix = hasFix;
  snapshot.satellites = static_cast<uint8_t>(gps.satellites.isValid() ? gps.satellites.value() : 0);
  if (hasFix) {
    snapshot.latitude = gps.location.lat();
    snapshot.longitude = gps.location.lng();
    snapshot.speedKmh = gps.speed.kmph();
  }

  DestinationConfig currentDestination;
  copyDestination(&currentDestination);
  snapshot.hasDestinationCoordinates = currentDestination.hasCoordinates;
  snapshot.destinationLatitude = currentDestination.latitude;
  snapshot.destinationLongitude = currentDestination.longitude;
  snapshot.destinationRevision = currentDestination.revision;
  snprintf(snapshot.destination, sizeof(snapshot.destination), "%s", currentDestination.name);

  portENTER_CRITICAL(&latestSnapshotMux);
  latestSnapshot = snapshot;
  latestSnapshotHasFix = hasFix;
  portEXIT_CRITICAL(&latestSnapshotMux);
  if (telemetryQueue != nullptr) xQueueOverwrite(telemetryQueue, &snapshot);
}
