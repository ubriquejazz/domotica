import time
from umqttsimple import MQTTClient
import ubinascii
import machine
import micropython
import network
import esp
esp.osdebug(None)
import gc
gc.collect()

WIFI_NETWORKS = [
    ("Flybox_3AE8", "34823743"),  # index 0
    ("TP-Link_4F3A", "5ve4kvD7"), # index 1
]
SELECTED_INDEX = 0  # change to 1 for the second network

mqtt_server = '192.168.1.104'
client_id = ubinascii.hexlify(machine.unique_id())

ssid, password = WIFI_NETWORKS[SELECTED_INDEX]
station = network.WLAN(network.STA_IF)
station.active(True)
station.connect(ssid, password)

while station.isconnected() == False:
  pass

print('Connection successful')
print(station.ifconfig())
