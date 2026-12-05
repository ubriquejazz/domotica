# Tank level

Measures the water level of the garage tank (6000 L) with an ultrasonic sensor and shows it on a web dashboard.

![](fig/garaje.png)

```
 sensor ─▶ MSP430 ──RS485──▶ RP2040 ──USB──▶ Raspberry Pi ──MQTT──▶ Web dashboard
                     (measures every 4 s)               (paho_main.py)  (broker)  (html/)
```

| Folder | What it does |
|--------|--------------|
| `msp430/` | C firmware: measures, computes the litres and sends one line of text every 4 s |
| `mpyhon/` | RP2040 (MicroPython): receives over RS485 and forwards over USB |
| `paho_main.py` | Raspberry Pi: reads the USB port and publishes to MQTT |
| `html/` | Dashboard: subscribes to the broker over WebSockets (port 8083) and connects by itself on load |
| `hardware/` | Notes and schematics: MPPT, 3V3 regulator, MAX3485, ultrasonic sensors ([readme](hardware/readme.md)) |

The dashboard and the broker runs on an RPi4 (set up like the UAH IoT project).

## Getting started

Dependencies on the Raspberry Pi: `pip install paho-mqtt pyserial`.

To start `paho_main.py` at boot (`crontab -e`):

```
@reboot sleep 30; cd /path_to_code/; /usr/bin/python3 paho_main.py
```

The `sleep 30` gives the WiFi time to come up before connecting to the broker. To run it by hand: `python3 paho_main.py`, inside `screen` if you want to leave it running in the background (`Ctrl+a D` to detach, `screen -r` to come back).

## Configuration

- `config.json` (Raspberry Pi): `mqtt_server`, `mqtt_user`, `mqtt_pass`, `topic_temp`. Optional: `tank_liters` (capacity in litres, 6000 by default).
- `html/config.js` (browser): the same broker details. Any browser that opens the dashboard receives this file, so use a **read-only** broker account, different from the one `paho_main.py` uses.

## Serial protocol

The MSP430 sends one line per measurement (4800 baud, 8N1); the RP2040 forwards it unchanged over USB and `paho_main.py` turns it into JSON:

| Line | Meaning | Published JSON |
|------|---------|----------------|
| `D: 52cm \| H: 168cm \| V: 5275L` | valid measurement | `{"litros": 5275, "pct": 88, "count": n}` |
| `D: LLENO \| V: 6000L` | dead zone (< 20 cm): full | `{"litros": 6000, "pct": 100, "count": n}` |
| `ERR: sin eco` | the sensor does not answer | `{"error": "ERR: sin eco", "count": n}` |

- A sensor failure is **never** read as a full tank: the dashboard shows "Error de sensor" (sensor error).
- If no message arrives for 30 s (`STALE_MS` in `html/functions.js`), the dashboard shows "Sin datos" (no data) instead of the last level, which is no longer reliable.
- Any other line (debug counter, `[ERROR]` from the RP2040) is ignored.

## Other options

- No Raspberry Pi or WiFi: show the level locally with the RP2040 and an LCD (`USE_LCD` in `mpyhon/main.py`).
- Home Assistant: this [esphome](https://esphome.io/components/sensor/jsn_sr04t/) component works with the SR04M-2 ultrasonic sensor.

