# Water level

| Aguas arriba (20 mA) | Aguas abajo (200 mA) |
|----------------------|----------------------|
| Módulo **MAX3485** @ 3V3  | Módulo **MAX485** @ 5V |
| half duplex, DE = RE# active high for TX | full duplex, DE active high, RE# active low |

![](fig/garaje.png)

- Step-down a 5V (USB) de DollaTek:
  - **Entrada:** Conectado directamente a los 24V de tu batería.
  - **USB:** hacia la **Raspberry Pi** 
  - **Bornas:** 
    - RP2040: **VBUS** (o VSYS) de placa, el regulador interno se encargará de bajar esos 5V a los 3.3V 
    - El controlador PCF8574, el cual es un Expansor de IOs controlado por I2C. 

## Alternatives

Opcion 1 - Sin raspberry ni WiFi pero con LCD

- RP040 para poder mostrar el nivel en local

Opcion 2 - home-assistant

- Este [esphome](https://esphome.io/components/sensor/jsn_sr04t/) es para el ultrasonido SR04M-2

## Design

Raspberry Zero2W con un cliente Kiosk. Raspberry RPi4 configurada como el proyecto de IoT de la UAH:

- ESP32 con MPython https://esphome.io/components/pipsolar/
- RP2040 tunnel con sensor ultrasonico

## Implementation

- Aguas arriba: [codigo](https://github.com/ubriquejazz/micros/blob/master/MSP430/deposito/main_lpm.c) en repositorio de micros/MSP430
- Aguas abajo: Baterias Pb Acido Tudor 24V @ 90Ah * 2 = 1080 Wh.

| Concepto | Potencia |
|--------|-----------|
| RS485 transceiver | 0,5 W |
| DollaTek buck converter | 0,1 W |
| RP2040 + Pantalla LCD | 5V * 0.2A = 1W |
| TP-Link Flybox_3AE8 | 12V * 0.1A = 2W |

#### MQTT client (paho_main.py on RPi)

```
crontab -e
@reboot sleep 30; cd /path_to_code/; /usr/bin/python3 paho_main.py
```

Suponemos que en esos 30s le ha dado tiempo de iniciar el interfaz WiFi, antes de lanzar los clientes MQTT. Si no, vamos a lanzar el siguiente comando:
```
cd /path_to_code; screen
python3 paho_main.py
```
You can detach from the screen session by pressing `Ctrl+a D`. To come back, use `screen -r` 

#### MQTT client (html/functions.js on RPi)

Paho is web browser based and uses WebSockets to connect to broker (also in the same RPi4)

#### Configuración

`config.json` (RPi) y `html/config.js` (navegador) llevan las credenciales MQTT y **no se suben a git**. Se crean a partir de los ejemplos:

```
cp config.example.json config.json
cp html/config.example.js html/config.js
```

`html/config.js` se sirve a cualquier navegador que abra el dashboard: usa ahí una cuenta del broker **de solo lectura** (suscripción a `topic_temp`), distinta de la que usa `paho_main.py`.

#### Protocolo serie

El MSP430 envía una línea por medida (4800 baud, 8N1, bit-banging); la RP2040 la reenvía tal cual por USB y `paho_main.py` la convierte en JSON:

| Línea | Significado | JSON publicado |
|-------|-------------|----------------|
| `D: 52cm \| H: 168cm \| V: 5275L` | medida correcta | `{"litros": 5275, "pct": 88, "count": n}` |
| `D: LLENO \| V: 6000L` | zona muerta (< 20 cm): lleno | `{"litros": 6000, "pct": 100, "count": n}` |
| `ERR: sin eco` | el sensor no responde | `{"error": "ERR: sin eco", "count": n}` |

Un fallo del sensor **nunca** se interpreta como depósito lleno; el dashboard muestra "Error de sensor". Si no llega ningún mensaje en 30 s (`STALE_MS` en `html/functions.js`; el MSP430 mide cada ~4 s) el dashboard muestra "Sin datos" en vez del último nivel, que ya no es fiable. Cualquier otra línea (contador de debug, `[ERROR]` de la RP2040) se ignora. La capacidad (`tank_liters`, por defecto 6000) se puede cambiar en `paho_main.py`.

## Referencias

- DIY or BUY aleman: [video](https://www.youtube.com/watch?v=jriRW4rGQp4&t=224s)
- I2C LCD [library](https://github.com/DIYables/DIYables_MicroPython_LCD_I2C) for ESP32, Pico, etc.

- MPPT regulador de panel solar de 6V para batería de litio 3,7V 4,2V [CN3791](https://www.laskakit.cz/user/related_files/dse-cn3791.pdf)