# ESP32 Cellular GPS Tracker

The sketch reads a NEO-6M GPS on UART2, updates the ST7735 display, and sends GPS telemetry directly to Firebase Realtime Database over an A7670C SIM module's cellular data connection. It uses TinyGSM's A7672X-compatible command profile. Wi-Fi is not used. Cellular traffic uses HTTPS; SMS remains a separate SIM service. GPS parsing runs independently from the network task, and a one-item queue keeps the latest snapshot for upload after reconnection.

## Configure and Run

1. Confirm that the module is a SIMCom A7670C, the SIM has an active data plan, and cellular coverage is available. For Smart/TNT, the default APN is `internet` with blank username and password. If your carrier gives you a different APN, define `TRACKER_CELLULAR_APN` (and, if required, `TRACKER_CELLULAR_APN_USER` / `TRACKER_CELLULAR_APN_PASSWORD`) in the ignored `firmware_secrets.h`.
2. Set `TRACKER_SERVER_HOST` in the ignored `GPS_Display_ESP32/firmware_secrets.h` to `trucking-system--jcasama-ts-default-rtdb.asia-southeast1.firebasedatabase.app`. The checked-in sketch writes to `/telemetry/TRK-ESP32-001.json` and reads `/config/TRK-ESP32-001.json`.
3. No Cloudflare tunnel, localhost API, or bearer token is required for the Firebase path. Set the cellular APN required by the SIM carrier, then compile and upload the sketch.
4. Keep the Firebase rules restricted to the known `TRK-ESP32-001` device path if the device ID changes.
5. Set `SMS_PHONE_NUMBER` in international format if SMS alerts are wanted. If cellular data is down but the SIM is registered, the tracker sends GPS coordinates by SMS every minute as a fallback. This consumes SMS balance (up to 1,440 messages per day if data stays down all day). SMS fallback does not update the web dashboard; dashboard tracking still needs mobile data.
6. The online dashboard reads the same Firebase records and checks telemetry every second. The tracker checks for route changes about every three seconds.
7. Close Serial Monitor before uploading. Select the ESP32 board and port, upload the sketch, then reopen Serial Monitor at 115200 baud. Serial output reports modem UART baud probes and raw reply bytes, CREG/CGREG/CEREG/CGATT replies, SMS modem replies (including `+CMS ERROR`), cellular signal, HTTP response codes, and GPS status. If all UART probes fail, the firmware reports SIM/SMS status as unknown and lists the expected UART pins instead of incorrectly saying the SIM is unready.

The firmware writes SIM readiness, network registration, SMS readiness, cellular data state, signal quality, and a Firebase server timestamp alongside each GPS snapshot. The dashboard polls that record every second to show live modem health. SMS can confirm carrier service even when a registration query is missing; in that case the firmware still tries the configured APN.

On each ESP32 boot, the sketch initializes TinyGSM's complete packet-data and TLS session once even if the A7670C retained an active PDP context across the reset. This prevents the modem from reporting data connected while its `CCHSTART`/`CCHSSLCFG` service is uninitialized, which otherwise appears as HTTP error `-1`. HTTPS certificate validation uses the embedded Google Trust Services Root R1 certificate required by the Firebase regional endpoint, while DNS comes from the carrier-assigned data context.

Use the dashboard map destination picker to assign a route to the vehicle linked to this device ID. Firebase saves the destination even before the tracker sends its first GPS fix; the tracker then reads the same saved name and coordinates every three seconds. The dashboard uses server-saved destination coordinates ahead of stale browser-cached values. The tracker sends a route-assigned SMS and sends one arrival SMS when a valid GPS fix enters the 100 m destination radius. Location fixes are accepted only while newer than `GPS_FIX_MAX_AGE_MS` and with at least `GPS_MIN_SATELLITES` satellites. Change these settings alongside `CONFIG_INTERVAL`, `ARRIVAL_RADIUS_METERS`, `INITIAL_STATUS_DELAY`, and `SMS_RETRY_INTERVAL` in the sketch. SMS timing still depends on modem registration and carrier delivery.

The sketch never joins Wi-Fi. It checks SIM readiness separately from network and packet-data registration using `CREG`, `CGREG`, `CEREG`, and `CGATT`. It recognizes SIMCom's SMS-only registration status separately from packet-data registration, so an SMS-capable SIM is not incorrectly reported as completely offline. The display uses `SMS:CHECK` while it probes SMS, `SMS:ONLY` for SMS-only registration, `NET:SEARCH` when registration is absent, `DATA:WAIT` when packet data is registered but the PDP session is down, and `CELL:ONLINE` when cellular data is connected. SMS send attempts are not blocked by a missing registration reply; an accepted outbound SMS confirms the SMS path. When data is down, the tracker attempts a GPS location SMS every minute and pauses fallback texts after data reconnects. Serial output includes the raw registration replies, packet attach status, selected operator, and signal quality. A data promo is needed for dashboard internet access; it does not by itself mean the APN/PDP session is active. Telemetry is sampled about once per second and only reports a GPS fix when both location and speed samples are fresh (within three seconds) and at least four satellites are reported. GPS fix acquisition, mobile coverage, TLS setup, and carrier/server latency mean delivery cannot be guaranteed with zero delay.

## NEO-6M Wiring

- GPS TX to ESP32 GPIO 16 (GPS RX)
- GPS RX to ESP32 GPIO 17 (GPS TX)
- GPS GND to ESP32 GND
- GPS power to the voltage supported by the specific GPS breakout board

The GPS uses UART2 at 9600 baud. Keep GPS signal voltage within the ESP32's 3.3 V GPIO limits.

## A7670C SIM Module Wiring

- A7670C TX to ESP32 GPIO 26 (modem UART RX)
- A7670C RX to ESP32 GPIO 27 (modem UART TX)
- A7670C GND to ESP32 GND
- A7670C VIN to a separate supply at the voltage specified for the carrier board

The sketch uses modem UART1 at 115200 baud. Do not power the modem from the ESP32 3.3 V output; LTE attach and data transmission need a stable supply capable of the carrier board's peak current. Confirm the carrier board accepts 3.3 V UART or use a level shifter. Use its documented power-key behavior and do not guess the power-enable wiring. Attach the LTE antenna, insert the SIM in the correct orientation, and ensure the SIM PIN is disabled or already unlocked. Network activity runs separately from the GPS parsing loop.

## ST7735 Wiring

- TFT CS to ESP32 GPIO 4
- TFT DC to ESP32 GPIO 2
- TFT RST to ESP32 GPIO 15
- TFT SCK to ESP32 GPIO 18
- TFT MOSI/SDA to ESP32 GPIO 23
- TFT GND to ESP32 GND
- TFT power to the voltage supported by the specific display breakout board

## Upload Troubleshooting

Errors such as `Serial data stream stopped` or `No more data to read from the serial port` occur during communication with the ESP32 ROM bootloader, before the sketch runs.

1. Select the correct ESP32 board and CP210x port. Use **Upload Speed** 115200; try 57600 if necessary.
2. Close Serial Monitor and Plotter. Temporarily disconnect the TFT and GPS, then connect the ESP32 directly using a known-good USB data cable.
3. Upload. When `Connecting...` appears, hold **BOOT** and release it when writing begins. If needed, keep BOOT held and tap **EN/RESET** once.
4. If upload still fails, try another USB port/cable and verify the CP210x driver and board selection. Reconnect peripherals after a minimal sketch uploads successfully.

## Arduino Libraries

- TinyGSM
- SSLClient
- ArduinoHttpClient
- Adafruit GFX Library
- Adafruit ST7735 and ST7789 Library
- Adafruit BusIO
- ArduinoJson
- TinyGPSPlus
