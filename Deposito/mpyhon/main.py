from machine import UART, Pin
from lcd1602 import LCD
import utime

USE_LCD = 0
DBG_MODE = 0   # 1: solo parpadea el LED e imprime un contador (sin RS485)
DBG_SEC = 10 # seconds

# El MSP430 envia una linea por medida (ver msp430/funciones.c, process_meas):
#   "D: 52cm | H: 168cm | V: 5275L"   medida correcta
#   "D: LLENO | V: 6000L"             zona muerta del sensor: deposito lleno
#   "ERR: sin eco"                    el sensor no responde (NO es "lleno")
# Aqui se reenvia tal cual por USB; paho_main.py (RPi) la interpreta.

def process(line_bytes):
    try:
        # Decode bytes to a regular string and strip whitespace/newlines
        line_str = line_bytes.decode('utf-8').strip()
    except UnicodeError:
        print(f"[ERROR] Datos corruptos recibidos en UART: {line_bytes}")
        return
    try:
        if USE_LCD: lcd.write(0,1, line_str)
        print(line_str)
    except Exception as e:
        # Cualquier otro error inesperado va solo a la PC
        print(f"[ERROR] Critico: {str(e)}")

uart = UART(0, baudrate=4800, tx=Pin(0), rx=Pin(1))
led = Pin("LED", Pin.OUT)

de = Pin(16, Pin.OUT)
de.off() # active-HIGH

re = Pin(17, Pin.OUT)
re.off() # active-LOW

if USE_LCD:
    lcd = LCD() # Pin 6 and 7
    lcd.write(0,0, "Cicles:")
else:
    print("Cicles:")

buffer = b"" # Byte buffer to accumulate incoming characters
cnt = 0
while True:
    if DBG_MODE:
        led.toggle()
        utime.sleep_ms(DBG_SEC * 1000)
        print(cnt)
        cnt += 1

    else:
        if uart.any():
            buffer += uart.read()
            # Procesar cada linea completa; el resto se queda en el buffer
            while b'\n' in buffer:
                line, buffer = buffer.split(b'\n', 1)
                if line.strip():
                    process(line)
            if len(buffer) > 256:   # sin salto de linea: ruido en el bus
                buffer = b""
        utime.sleep_ms(10)
