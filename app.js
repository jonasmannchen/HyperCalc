"use strict";

const display = document.querySelector("#display");
const previous = document.querySelector("#previous");
const calculator = document.querySelector("#calculator");
const vault = document.querySelector("#vault");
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
  if (current === "5555") unlock();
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
function unlock() {
  calculator.hidden = true;
  vault.hidden = false;
  document.querySelector("#file").focus();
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
    if (current === "5555") unlock();
  }
});

document.addEventListener("keydown", (event) => {
  if (vault.hidden) {
    if (/^\d$/.test(event.key)) enterDigit(event.key);
    else if (["+", "-", "*", "/"].includes(event.key)) enterOperator(({ "-": "−", "*": "×", "/": "÷" })[event.key] || event.key);
    else if (event.key === "Enter" || event.key === "=") document.querySelector('[data-action="equals"]').click();
    else if (event.key === ".") document.querySelector('[data-action="decimal"]').click();
    else if (event.key === "Escape") document.querySelector('[data-action="clear"]').click();
  }
});

document.querySelector("#back").addEventListener("click", () => {
  vault.hidden = true;
  calculator.hidden = false;
  current = "0"; stored = null; pending = null; replaceCurrent = false; previous.textContent = ""; render();
  document.querySelector("#passphrase").value = "";
  document.querySelector("#confirm").value = "";
  document.querySelector("#file").value = "";
  document.querySelector("#file-label").textContent = "Foto auswählen";
  document.querySelector("#status").textContent = "";
});

document.querySelector("#file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  document.querySelector("#file-label").textContent = file ? `${file.name} · ${formatBytes(file.size)}` : "Foto auswählen";
});

const MAGIC = new TextEncoder().encode("HYPEREDF");
const VERSION = 1;
const ITERATIONS = 600000;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function extensionOf(filename) {
  const match = /\.([a-zA-Z0-9]{1,16})$/.exec(filename);
  return match ? `.${match[1].toLowerCase()}` : "";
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
async function deriveKey(passphrase, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, material,
    { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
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
  status.textContent = "Wird lokal verschlüsselt …";
  try {
    const extension = new TextEncoder().encode(extensionOf(file.name));
    if (extension.length > 255) throw new Error("Die Dateiendung ist zu lang.");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const header = makeHeader(salt, iv, extension);
    const key = await deriveKey(passphrase, salt);
    const data = await file.arrayBuffer();
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: header, tagLength: 128 }, key, data);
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

function updateClock() {
  document.querySelector("#clock").textContent = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" }).format(new Date());
}
updateClock();
setInterval(updateClock, 30_000);
render();
