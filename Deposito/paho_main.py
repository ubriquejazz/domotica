import json
import os
import re
import sys
import time

import paho.mqtt.client as mqtt
import serial

HERE = os.path.dirname(os.path.abspath(__file__))

# Puerto serie de la RP2040 (por USB suele ser /dev/ttyACM0)
SER_PORT = "/dev/ttyACM0"
BAUD_RATE = 115200
CLIENT_ID = "RPi_e0d3738fd6ed"
RETRY_S = 5

# Formato de linea que llega de la RP2040 (ver readme.md, "Protocolo serie"):
#   "D: 52cm | H: 168cm | V: 5275L"   medida correcta
#   "D: LLENO | V: 6000L"             deposito lleno
#   "ERR: sin eco"                    el sensor no responde
RE_LITROS = re.compile(r"V:\s*(\d+)\s*L")


def load_config():
    try:
        with open(os.path.join(HERE, "config.json"), "r") as f:
            return json.load(f)
    except FileNotFoundError:
        print("Error: config.json not found (copy config.example.json)!")
        sys.exit(1)


def parse_line(line, tank_l):
    """Devuelve el dict a publicar, o None si la linea no es una medida."""
    m = RE_LITROS.search(line)
    if m:
        litros = min(int(m.group(1)), tank_l)
        return {"litros": litros, "pct": round(litros * 100 / tank_l)}
    if line.startswith("ERR"):
        return {"error": line}
    return None  # contador de debug, "Cicles:", [ERROR] de la RP2040...


def make_client(config):
    try:  # paho-mqtt >= 2.0 exige indicar la version de la API de callbacks
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, CLIENT_ID)
    except AttributeError:  # paho-mqtt 1.x
        client = mqtt.Client(CLIENT_ID)
    if config.get("mqtt_user") and config.get("mqtt_pass"):
        client.username_pw_set(config["mqtt_user"], config["mqtt_pass"])
    return client


def main():
    config = load_config()
    topic_pub = config["topic_temp"]  # p.ej. "home/tanque/ciclos"
    tank_l = config.get("tank_liters", 6000)

    client = make_client(config)
    # connect_async + loop_start: si el broker aun no esta disponible
    # (arranque de la RPi) paho reintenta solo, sin abortar el programa.
    client.connect_async(config["mqtt_server"], 1883)
    client.loop_start()

    ser = None
    count = 0
    try:
        while True:
            try:
                if ser is None:
                    ser = serial.Serial(SER_PORT, BAUD_RATE, timeout=1)
                    print("Leyendo datos de la RP2040...")
                raw = ser.readline()  # bloquea hasta 1 s (timeout)
            except (serial.SerialException, OSError) as e:
                print(f"Puerto serie {SER_PORT}: {e}; reintento en {RETRY_S}s")
                if ser is not None:
                    ser.close()
                    ser = None
                time.sleep(RETRY_S)
                continue

            if not raw:
                continue
            line = raw.decode("utf-8", errors="replace").strip()
            payload = parse_line(line, tank_l)
            if payload is None:
                continue

            payload["count"] = count
            client.publish(topic_pub, json.dumps(payload))
            print("Sent to Web Dashboard:", payload)
            count += 1
    except KeyboardInterrupt:
        print("Cerrando programa...")
    finally:
        if ser is not None:
            ser.close()
        client.loop_stop()


if __name__ == "__main__":
    main()
