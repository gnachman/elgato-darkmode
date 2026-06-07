'use strict';

// Toggle Light/Dark Mode - Stream Deck plugin.
//
// This is a long-running plugin process. Stream Deck launches it once and it
// stays alive, connected to Stream Deck over a local WebSocket. It toggles the
// macOS appearance ONLY in response to a physical key press (a "keyDown"
// event). It must never toggle at startup: doing so was the cause of the old
// "toggles repeatedly on launch" bug, where a one-shot script flipped the
// appearance every time Stream Deck relaunched it.
//
// Implemented with a tiny dependency-free WebSocket client over a raw TCP
// socket so the plugin needs no node_modules.

const net = require('net');
const crypto = require('crypto');
const { execFile } = require('child_process');

// ---- Parse the launch arguments Stream Deck passes us ----
function argVal(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}
const port = argVal('-port');
const pluginUUID = argVal('-pluginUUID');
const registerEvent = argVal('-registerEvent');

// If we were not launched by Stream Deck, there is nothing to do.
if (!port || !pluginUUID || !registerEvent) {
  process.exit(0);
}

// ---- Minimal WebSocket client (RFC 6455, client side only) ----
const socket = net.connect(Number(port), '127.0.0.1');
let handshakeDone = false;
let buffer = Buffer.alloc(0);

socket.on('connect', () => {
  const key = crypto.randomBytes(16).toString('base64');
  socket.write(
    'GET / HTTP/1.1\r\n' +
    'Host: 127.0.0.1:' + port + '\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Key: ' + key + '\r\n' +
    'Sec-WebSocket-Version: 13\r\n\r\n'
  );
});

socket.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  if (!handshakeDone) {
    const idx = buffer.indexOf('\r\n\r\n');
    if (idx === -1) return; // wait for the full HTTP response headers
    buffer = buffer.slice(idx + 4); // strip the handshake response
    handshakeDone = true;
    // Register with Stream Deck so it starts sending us events.
    sendText(JSON.stringify({ event: registerEvent, uuid: pluginUUID }));
  }
  parseFrames();
});

socket.on('error', () => process.exit(0));
socket.on('close', () => process.exit(0));

function parseFrames() {
  while (buffer.length >= 2) {
    const b1 = buffer[1];
    const opcode = buffer[0] & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (buffer.length < 4) return;
      len = buffer.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (buffer.length < 10) return;
      len = Number(buffer.readBigUInt64BE(2));
      offset = 10;
    }
    const maskLen = masked ? 4 : 0;
    if (buffer.length < offset + maskLen + len) return; // wait for full frame

    let maskKey = null;
    if (masked) {
      maskKey = buffer.slice(offset, offset + 4);
      offset += 4;
    }
    let payload = buffer.slice(offset, offset + len);
    if (masked && maskKey) {
      const out = Buffer.allocUnsafe(payload.length);
      for (let i = 0; i < payload.length; i++) out[i] = payload[i] ^ maskKey[i & 3];
      payload = out;
    }
    buffer = buffer.slice(offset + len);

    if (opcode === 0x8) {        // close
      socket.end();
      return;
    } else if (opcode === 0x9) { // ping -> pong
      sendFrame(0x0a, payload);
    } else if (opcode === 0x1) { // text
      handleMessage(payload.toString('utf8'));
    }
    // continuation/binary/pong frames are not used by this plugin.
  }
}

function sendText(str) {
  sendFrame(0x1, Buffer.from(str, 'utf8'));
}

function sendFrame(opcode, payload) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[1] = 0x80 | len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode; // FIN + opcode
  // Client-to-server frames must be masked.
  const maskKey = crypto.randomBytes(4);
  const masked = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i++) masked[i] = payload[i] ^ maskKey[i & 3];
  socket.write(Buffer.concat([header, maskKey, masked]));
}

function handleMessage(text) {
  let msg;
  try {
    msg = JSON.parse(text);
  } catch (e) {
    return;
  }
  // Toggle only on a physical key press. Never at startup.
  if (msg && msg.event === 'keyDown') {
    toggleDarkMode();
  }
}

let toggling = false;
function toggleDarkMode() {
  if (toggling) return; // ignore presses while a toggle is in flight
  toggling = true;
  execFile(
    '/usr/bin/osascript',
    ['-e', 'tell application "System Events" to tell appearance preferences to set dark mode to not dark mode'],
    () => { toggling = false; }
  );
}
