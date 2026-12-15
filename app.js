"use strict";

const display = document.querySelector("#display");
const previous = document.querySelector("#previous");
const calculator = document.querySelector("#calculator");
const encryptor = document.querySelector("#encryptor");
const decryptor = document.querySelector("#decryptor");
let current = "0";
let stored = null;
let pending = null;
let replaceCurrent = false;

function render() { display.value = current; display.textContent = current; }
function calculate(a, b, op) {
  if (op === "+") return a + b;
  if (op === "−") return a - b;
  if (op === "×") return a * b;
  if (op === "÷") return b === 0 ? NaN : a / b;
  return b;
}
function enterDigit(digit) {
  if (replaceCurrent) { current = digit; replaceCurrent = false; }
  else if (current === "0") current = digit;
  else if (current.replace("-", "").length < 12) current += digit;
  render();
  if (current === "5555") unlock("encryptor");
  if (current === "6161") unlock("decryptor");
}
function enterOperator(op) {
  const value = Number(current);
  if (pending && !replaceCurrent) {
    const result = calculate(stored, value, pending);
    current = Number.isFinite(result) ? String(Number(result.toPrecision(10))) : "Error";
    render();
  }
  stored = Number(current);
  pending = op;
  replaceCurrent = true;
  previous.textContent = `${current} ${op}`;
}
function unlock(target) {
  calculator.hidden = true;
  encryptor.hidden = target !== "encryptor";
  decryptor.hidden = target !== "decryptor";
  document.querySelector(target === "encryptor" ? "#file" : "#edf-file").focus();
}
document.querySelector("#keys").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.digit !== undefined) enterDigit(button.dataset.digit);
  else if (button.dataset.op) enterOperator(button.dataset.op);
  else if (button.dataset.action === "clear") { current = "0"; stored = null; pending = null; previous.textContent = ""; render(); }
  else if (button.dataset.action === "sign") { current = String(Number(current) * -1); render(); }
  else if (button.dataset.action === "percent") { current = String(Number(current) / 100); render(); }
  else if (button.dataset.action === "decimal" && !current.includes(".")) { current += "."; render(); }
  else if (button.dataset.action === "equals" && pending) {
    const result = calculate(stored, Number(current), pending);
    current = Number.isFinite(result) ? String(Number(result.toPrecision(10))) : "Error";
    pending = null; replaceCurrent = true; previous.textContent = ""; render();
    if (current === "5555") unlock("encryptor");
    if (current === "6161") unlock("decryptor");
  }
});

document.addEventListener("keydown", (event) => {
  if (!calculator.hidden) {
    if (/^\d$/.test(event.key)) enterDigit(event.key);
    else if (["+", "-", "*", "/"].includes(event.key)) enterOperator(({ "-": "−", "*": "×", "/": "÷" })[event.key] || event.key);
    else if (event.key === "Enter" || event.key === "=") document.querySelector('[data-action="equals"]').click();
    else if (event.key === ".") document.querySelector('[data-action="decimal"]').click();
    else if (event.key === "Escape") document.querySelector('[data-action="clear"]').click();
  }
});

function returnToCalculator() {
  encryptor.hidden = true;
  decryptor.hidden = true;
  calculator.hidden = false;
  current = "0"; stored = null; pending = null; replaceCurrent = false; previous.textContent = ""; render();
  document.querySelector("#passphrase").value = "";
  document.querySelector("#confirm").value = "";
  document.querySelector("#file").value = "";
  document.querySelector("#file-label").textContent = "Foto auswählen";
  document.querySelector("#status").textContent = "";
  document.querySelector("#decrypt-key").value = "";
  document.querySelector("#edf-file").value = "";
  document.querySelector("#edf-file-label").textContent = "EDF-Datei auswählen";
  document.querySelector("#decrypt-status").textContent = "";
}
document.querySelector("#encryptor-back").addEventListener("click", returnToCalculator);
document.querySelector("#decryptor-back").addEventListener("click", returnToCalculator);

document.querySelector("#file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  document.querySelector("#file-label").textContent = file ? `${file.name} · ${formatBytes(file.size)}` : "Foto auswählen";
});

const MAGIC = new TextEncoder().encode("HYPEREDF");
const VERSION = 2;
const ITERATIONS = 600000;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function extensionOf(filename) {
  const match = /\.([a-zA-Z0-9]{1,16})$/.exec(filename);
  return match ? `.${match[1]}` : "";
}
function randomDownloadName() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const name = new Set();
  while (name.size < 7) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    for (const byte of bytes) {
      if (byte < 208) name.add(alphabet[byte % alphabet.length]);
      if (name.size === 7) break;
    }
  }
  return Array.from(name).join("");
}
async function readFileBuffer(file) {
  try {
    return await file.arrayBuffer();
  } catch (arrayBufferError) {
    try {
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error || arrayBufferError);
        reader.onabort = () => reject(new Error("Lesen abgebrochen"));
        reader.readAsArrayBuffer(file);
      });
    } catch {
      throw new Error("Die ausgewählte Datei konnte nicht gelesen werden. Bitte wähle sie erneut aus und starte die Verschlüsselung noch einmal.");
    }
  }
}
async function deriveKey(passphrase, salt, usage = "encrypt") {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, material,
    { name: "AES-GCM", length: 256 }, false, [usage]);
}
function makeHeader(salt, iv, extensionBytes) {
  const header = new Uint8Array(8 + 1 + 4 + 16 + 12 + 2 + extensionBytes.length);
  const view = new DataView(header.buffer);
  header.set(MAGIC, 0);
  view.setUint8(8, VERSION);
  view.setUint32(9, ITERATIONS, false);
  header.set(salt, 13);
  header.set(iv, 29);
  view.setUint16(41, extensionBytes.length, false);
  header.set(extensionBytes, 43);
  return header;
}

document.querySelector("#encrypt-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = document.querySelector("#file").files[0];
  const passphrase = document.querySelector("#passphrase").value;
  const confirmation = document.querySelector("#confirm").value;
  const status = document.querySelector("#status");
  const submit = document.querySelector("#submit");
  status.className = "status";
  if (!file) return;
  if (!file.type.startsWith("image/")) { status.textContent = "Bitte wähle eine Bilddatei aus."; status.classList.add("error"); return; }
  if (passphrase.length < 3) { status.textContent = "Der Key muss mindestens 3 Zeichen lang sein."; status.classList.add("error"); return; }
  if (passphrase !== confirmation) { status.textContent = "Die Keys stimmen nicht überein."; status.classList.add("error"); return; }
  if (!crypto?.subtle) { status.textContent = "Sichere Verschlüsselung ist in diesem Browser nicht verfügbar. Öffne die Seite über HTTPS."; status.classList.add("error"); return; }

  submit.disabled = true;
  status.textContent = "Datei wird lokal eingelesen …";
  try {
    const extension = new TextEncoder().encode(extensionOf(file.name));
    if (extension.length > 255) throw new Error("Die Dateiendung ist zu lang.");
    // Read the browser file reference before the slower password-based key derivation.
    const data = await readFileBuffer(file);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const header = makeHeader(salt, iv, extension);
    status.textContent = "Key wird abgeleitet und Datei verschlüsselt …";
    const key = await deriveKey(passphrase, salt);
    const originalName = new TextEncoder().encode(file.name);
    if (originalName.length > 4096) throw new Error("Der Dateiname ist zu lang.");
    const payload = new Uint8Array(2 + originalName.length + data.byteLength);
    new DataView(payload.buffer).setUint16(0, originalName.length, false);
    payload.set(originalName, 2);
    payload.set(new Uint8Array(data), 2 + originalName.length);
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: header, tagLength: 128 }, key, payload);
    const output = new Blob([header, ciphertext], { type: "application/octet-stream" });
    const url = URL.createObjectURL(output);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${randomDownloadName()}.edf`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    status.textContent = `Fertig. ${anchor.download} wurde heruntergeladen.`;
    document.querySelector("#passphrase").value = "";
    document.querySelector("#confirm").value = "";
  } catch (error) {
    status.textContent = `Verschlüsselung fehlgeschlagen: ${error.message}`;
    status.classList.add("error");
  } finally {
    submit.disabled = false;
  }
});

document.querySelector("#edf-file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  document.querySelector("#edf-file-label").textContent = file ? `${file.name} · ${formatBytes(file.size)}` : "EDF-Datei auswählen";
});

document.querySelector("#decrypt-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = document.querySelector("#edf-file").files[0];
  const passphrase = document.querySelector("#decrypt-key").value;
  const status = document.querySelector("#decrypt-status");
  const submit = document.querySelector("#decrypt-submit");
  status.className = "status";
  if (!file) return;
  if (!crypto?.subtle) { status.textContent = "Sichere Entschlüsselung ist nicht verfügbar. Öffne die Seite über HTTPS."; status.classList.add("error"); return; }

  submit.disabled = true;
  status.textContent = "Wird lokal entschlüsselt …";
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fixedHeaderLength = 43;
    if (bytes.length < fixedHeaderLength + 16 || MAGIC.some((byte, index) => bytes[index] !== byte)) {
      throw new Error("Das ist keine gültige HyperCalc-EDF-Datei.");
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const version = view.getUint8(8);
    const iterations = view.getUint32(9, false);
    const extensionLength = view.getUint16(41, false);
    const headerLength = fixedHeaderLength + extensionLength;
    if (![1, VERSION].includes(version) || iterations !== ITERATIONS || extensionLength > 255 || bytes.length < headerLength + 16) {
      throw new Error("Das EDF-Format oder seine Parameter werden nicht unterstützt.");
    }
    const extension = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(fixedHeaderLength, headerLength));
    if (extension && !/^\.[a-zA-Z0-9]{1,16}$/.test(extension)) throw new Error("Die Dateiendung im EDF-Header ist ungültig.");
    const salt = bytes.slice(13, 29);
    const iv = bytes.slice(29, 41);
    const header = bytes.slice(0, headerLength);
    const key = await deriveKey(passphrase, salt, "decrypt");
    const plaintext = new Uint8Array(await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: header, tagLength: 128 }, key, bytes.slice(headerLength)
    ));

    let restoredBytes = plaintext;
    let restoredName = `wiederhergestellt${extension}`;
    if (version === 2) {
      if (plaintext.length < 2) throw new Error("Der entschlüsselte Dateiinhalt ist ungültig.");
      const nameLength = new DataView(plaintext.buffer, plaintext.byteOffset, plaintext.byteLength).getUint16(0, false);
      if (!nameLength || nameLength > 4096 || plaintext.length < 2 + nameLength) throw new Error("Der gespeicherte Dateiname ist ungültig.");
      const originalName = new TextDecoder("utf-8", { fatal: true }).decode(plaintext.subarray(2, 2 + nameLength));
      restoredName = originalName.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, "") || `wiederhergestellt${extension}`;
      restoredBytes = plaintext.subarray(2 + nameLength);
    }

    const url = URL.createObjectURL(new Blob([restoredBytes], { type: "application/octet-stream" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = restoredName;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    status.textContent = `Fertig. ${restoredName} wurde heruntergeladen.`;
    document.querySelector("#decrypt-key").value = "";
  } catch (error) {
    status.textContent = error.name === "OperationError"
      ? "Key falsch oder EDF-Datei beschädigt. Es wurde keine Datei heruntergeladen."
      : `Entschlüsselung fehlgeschlagen: ${error.message}`;
    status.classList.add("error");
  } finally {
    submit.disabled = false;
  }
});

function updateClock() {
  document.querySelector("#clock").textContent = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" }).format(new Date());
}
updateClock();
setInterval(updateClock, 30_000);
render();
