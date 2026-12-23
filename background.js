"use strict";

const MENU_ID = "export-chatgpt-html";
const CHATGPT_PATTERNS = ["https://chatgpt.com/*", "https://chat.openai.com/*"];

function registerMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create(
      {
        id: MENU_ID,
        title: "Kijelölés mentése HTML-ként (SVG-vel és képekkel)",
        contexts: ["selection", "page", "image"],
        documentUrlPatterns: CHATGPT_PATTERNS
      },
      () => {
        void chrome.runtime.lastError;
      }
    );
  });
}

chrome.runtime.onInstalled.addListener(registerMenu);
chrome.runtime.onStartup.addListener(registerMenu);
registerMenu();

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;
  void runExport(tab.id, info.selectionText || "");
});

chrome.action.onClicked.addListener((tab) => {
  if (!tab?.id) return;
  void runExport(tab.id, "");
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "export-selection-html") return;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id) void runExport(tab.id, "");
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "fetch-image" && message.url) {
    (async () => {
      const response = await fetch(message.url, { credentials: "include" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const contentType = response.headers.get("content-type") || "image/png";
      if (!contentType.startsWith("image/") && !contentType.includes("svg")) {
        throw new Error(`Not an image: ${contentType}`);
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > 6_000_000) throw new Error("Image too large");
      const bytes = new Uint8Array(buffer);
      const chunkSize = 0x8000;
      let binary = "";
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const mime = contentType.split(";")[0].trim();
      sendResponse({ ok: true, dataUrl: `data:${mime};base64,${btoa(binary)}`, size: buffer.byteLength });
    })().catch((error) => {
      sendResponse({ ok: false, error: error?.message || String(error) });
    });
    return true;
  }

  if (message?.type !== "download-html" || !message.html) return;
  (async () => {
    const dataUrl = htmlToDataUrl(message.html);
    const filename = buildFilename(message.title);
    const downloadId = await chrome.downloads.download({
      url: dataUrl,
      filename,
      conflictAction: "uniquify",
      saveAs: message.saveAs !== false
    });
    sendResponse({ ok: true, downloadId, filename });
  })().catch((error) => {
    console.error("HTML-export:", error);
    sendResponse({ ok: false, error: error?.message || String(error) });
  });
  return true;
});

async function runExport(tabId, fallbackText) {
  try {
    const result = await requestExportFromTab(tabId, fallbackText);
    if (!result?.html) {
      throw new Error(result?.error || "Nincs exportálható kijelölés");
    }

    const dataUrl = htmlToDataUrl(result.html);
    const filename = buildFilename(result.title);

    await chrome.downloads.download({
      url: dataUrl,
      filename,
      conflictAction: "uniquify",
      saveAs: true
    });
  } catch (error) {
    console.error("HTML-export:", error);
    try {
      await chrome.tabs.sendMessage(tabId, {
        type: "export-error",
        message: error?.message || String(error)
      });
    } catch (_) {
      /* Tab closed or unavailable */
    }
  }
}

async function requestExportFromTab(tabId, fallbackText) {
  const payload = { type: "export-html", fallbackText };
  try {
    return await chrome.tabs.sendMessage(tabId, payload);
  } catch (err) {
    const msg = err?.message || "";
    const noReceiver =
      msg.includes("Receiving end does not exist") ||
      msg.includes("Could not establish connection");
    if (!noReceiver) throw err;

    // Content script wasn't loaded (e.g. tab was open before install/reload) — inject it now
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content.js"]
    });
    return await chrome.tabs.sendMessage(tabId, payload);
  }
}

function htmlToDataUrl(html) {
  const bytes = new TextEncoder().encode(html);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return "data:text/html;charset=utf-8;base64," + btoa(binary);
}

function buildFilename(title) {
  const date = new Date().toISOString().slice(0, 10);
  const slug = (title || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return slug ? `ChatGPT-${slug}-${date}.html` : `ChatGPT-kijeloles-${date}.html`;
}
