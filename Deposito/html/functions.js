var client = null;
var userDisconnected = false;   // true tras pulsar "Desconectar": no reconectar
var reconnectTimer = null;

var MAX_LOG_LINES = 50;         // el log no puede crecer sin limite (kiosk 24/7)
var RECONNECT_MS = 5000;

// Watchdog: the MSP430 measures every ~4 s. If no message arrives for
// STALE_MS (MSP430, RS485, RP2040, RPi script or broker down) the last level
// is NOT valid any more, so show "Sin datos" instead of a stale number.
var STALE_MS = 30000;
var lastDataAt = Date.now();    // reset by every valid message and on page load
var dataStale = false;          // true while "Sin datos" is being shown

// Append a line to the message log. Uses textContent (never innerHTML) so
// topics/payloads coming from the broker cannot inject markup, and keeps
// only the last MAX_LOG_LINES lines.
function log(text) {
    var messagesDiv = document.getElementById("messages");
    var span = document.createElement("span");
    span.textContent = text;
    messagesDiv.appendChild(span);
    messagesDiv.appendChild(document.createElement("br"));
    while (messagesDiv.childNodes.length > MAX_LOG_LINES * 2) {  // span + br
        messagesDiv.removeChild(messagesDiv.firstChild);
    }
}

function setStatus(color, text) {
    var status = document.getElementById("boilerStatus");
    status.style.color = color;
    status.innerText = text;
}

function scheduleReconnect() {
    if (userDisconnected || reconnectTimer) return;
    reconnectTimer = setTimeout(function () {
        reconnectTimer = null;
        startConnect();
    }, RECONNECT_MS);
}

// Called by the "Conectar" button and automatically on page load
function startConnect() {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    if (client && client.isConnected()) return;
    userDisconnected = false;

    setStatus("#f1c40f", "● Conectando..."); // Yellow

    // Generate a random client ID (enough entropy to avoid collisions, which
    // make the broker drop the older client)
    var clientID = "clientID-" + Math.random().toString(16).slice(2, 10);
    var port = "8083";
    var host = window.APP_CONFIG.mqtt_server;

    log('Connecting to: ' + host + ' on port: ' + port);
    log('Using the following client value: ' + clientID);

    // Initialize new Paho client connection, callback handlers
    client = new Paho.MQTT.Client(host, Number(port), clientID);
    client.onConnectionLost = onConnectionLost;
    client.onMessageArrived = onMessageArrived;

    // Connect the client, if successful, call onConnect function
    client.connect({
        userName: window.APP_CONFIG.mqtt_user,
        password: window.APP_CONFIG.mqtt_pass,
        onSuccess: onConnect,
        onFailure: onConnectFailure,
    //    keepAliveInterval: 30, // Sends a ping every 30 seconds
    //    timeout: 3,            // Gives up on after 3 seconds
    });
}

function subscribe(topic) {
    client.subscribe(topic);
    log('Subscribing to: ' + topic);
}

// Called when the client connects
function onConnect() {
    setStatus("#2ecc71", "● Conectado"); // Green

    subscribe(window.APP_CONFIG.topic_temp);
    // TODO: Add more subscribers
}

// Called when the first connection attempt fails (e.g. broker still booting)
function onConnectFailure(responseObject) {
    setStatus("#e74c3c", "● Desconectado"); // Red
    log('ERROR: ' + (responseObject && responseObject.errorMessage));
    scheduleReconnect();
}

// Called when the client loses its connection
function onConnectionLost(responseObject) {
    setStatus("#e74c3c", "● Desconectado"); // Red

    log('ERROR: Connection lost');
    if (responseObject.errorCode !== 0) {
        log('ERROR: ' + responseObject.errorMessage);
    }
    scheduleReconnect();
}

function debug_response(topic, value) {
    log(new Date().toLocaleString() + ": " + topic + '  | ' + value);
}

// Called when a message arrives
function onMessageArrived(message) {
    var topic = message.destinationName;
    var value = message.payloadString;
    debug_response(topic, value);
    var topicRecibido = topic.toString();
    if (topicRecibido === window.APP_CONFIG.topic_temp) {
        var lectura;
        try {
            lectura = JSON.parse(value);
        } catch (e) {
            console.error("Payload no es JSON:", value);
            log('ERROR: payload no es JSON');
            return;
        }
        lastDataAt = Date.now();    // any valid message proves the chain is alive
        dataStale = false;
        document.getElementById("timestamp").textContent = lectura.count;
        if (lectura.error) {
            showSensorError(lectura.error);
        } else {
            updateLevel(lectura.pct, lectura.litros);
        }
    }
    // TODO: Add more subscribers
    else {
        console.log("Topic desconocido: " + topicRecibido);
    }
}

// Called when the disconnection button is pressed
function startDisconnect() {
    userDisconnected = true;
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    log('Disconnected');
    if (client && client.isConnected()) {
        client.disconnect();
    }
}

// The sensor reported it cannot measure: never show a stale/"full" level
function showSensorError(msg) {
    document.getElementById("temperatura").textContent = "Error de sensor";
    document.getElementById("temp").style.width = "0px";
    log('SENSOR: ' + msg);
}

// pct: 0..100, litros: optional
function updateLevel(pct, litros) {
    var levelNum = parseFloat(pct);
    if (isNaN(levelNum)) {
        console.error("Invalid value received:", pct);
        return;
    }
    levelNum = Math.max(0, Math.min(100, levelNum));

    var text = levelNum + " %";
    if (litros !== undefined) {
        text += " (" + litros + " L)";
    }
    document.getElementById("temperatura").textContent = text;

    var color_R = Math.round((levelNum / 100.0) * 255);
    var color_B = Math.round(((100.0 - levelNum) / 100.0) * 255);
    document.getElementById("temp").style.backgroundColor = "rgb(" + color_R + ", 0, " + color_B + ")";

    // Update the progress bar width
    document.getElementById("temp").style.width = levelNum + "px";
}

// No valid message for STALE_MS: replace the (now unreliable) level
function showNoData() {
    document.getElementById("temperatura").textContent = "Sin datos";
    document.getElementById("temp").style.width = "0px";
    log('SIN DATOS: ningun mensaje en ' + (STALE_MS / 1000) + ' s');
}

// Runs every second; acts once per outage (dataStale avoids repeated log lines)
function checkStale() {
    if (!dataStale && Date.now() - lastDataAt > STALE_MS) {
        dataStale = true;
        showNoData();
    }
}

// Kiosk: connect without waiting for a click after every reboot
window.addEventListener("load", function () {
    lastDataAt = Date.now();
    setInterval(checkStale, 1000);
    startConnect();
});
