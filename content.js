"use strict";

if (!globalThis.__chatgptHtmlExporterLoaded) {
  globalThis.__chatgptHtmlExporterLoaded = true;

  let lastSelection = null;

  const STYLE_PROPS = [
    "color", "background-color", "font-family", "font-size", "font-weight", "font-style",
    "line-height", "letter-spacing", "text-align", "text-decoration", "white-space",
    "display", "padding", "margin", "border", "border-radius", "box-shadow",
    "list-style-type", "gap", "flex-direction", "align-items", "justify-content",
    "fill", "stroke", "stroke-width", "text-anchor"
  ];

  const SVG_STYLE_PROPS = [
    "fill", "fill-opacity", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray",
    "stroke-linecap", "stroke-linejoin", "opacity", "color", "font-family", "font-size",
    "font-weight", "font-style", "text-anchor", "dominant-baseline", "visibility", "display"
  ];

  function captureSelection() {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return;
    lastSelection = {
      ranges: Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i).cloneRange()),
      time: Date.now()
    };
  }

  document.addEventListener("contextmenu", captureSelection, true);
  document.addEventListener("selectionchange", () => {
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.rangeCount) {
      captureSelection();
    }
  }, true);

  document.addEventListener("keydown", (event) => {
    if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === "KeyE") {
      event.preventDefault();
      void triggerExportFromPage();
    }
  }, true);

  async function triggerExportFromPage() {
    const selection = window.getSelection();
    let ranges = [];
    if (selection && !selection.isCollapsed && selection.rangeCount) {
      ranges = Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i).cloneRange());
    } else if (lastSelection && Date.now() - lastSelection.time < 30000) {
      ranges = lastSelection.ranges;
    }
    try {
      const res = await buildHtml(ranges, "");
      const dl = await chrome.runtime.sendMessage({
        type: "download-html",
        html: res.html,
        title: res.title,
        saveAs: true
      });
      if (!dl?.ok) throw new Error(dl?.error || "A letöltés sikertelen");
      showNotice("HTML export elkészült.", false);
    } catch (error) {
      showNotice(error.message || String(error), true);
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "export-error") {
      showNotice(message.message);
      return;
    }
    if (message.type !== "export-html") return;

    const selection = window.getSelection();
    let ranges = [];
    if (selection && !selection.isCollapsed && selection.rangeCount) {
      ranges = Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i).cloneRange());
    } else if (lastSelection && Date.now() - lastSelection.time < 30000) {
      ranges = lastSelection.ranges;
    }

    buildHtml(ranges, message.fallbackText || "")
      .then((res) => {
        showNotice("HTML export elkészült.", false);
        sendResponse(res);
      })
      .catch((error) => {
        showNotice(error.message || String(error), true);
        sendResponse({ error: error.message || String(error) });
      });

    return true;
  });

  async function buildHtml(ranges, fallbackText) {
    const result = document.createElement("div");
    result.className = "chat-export";

    for (const range of ranges) {
      const part = document.createElement("div");
      part.className = "selection-part";
      part.append(range.cloneContents());
      if (!part.textContent.trim() && !part.querySelector("svg,img,canvas,picture")) continue;
      copyStylesAndVisuals(range, part);
      result.append(part);
    }

    result
      .querySelectorAll("script,style,link,iframe,button,nav,textarea,input,form,[hidden],.sr-only")
      .forEach((el) => el.remove());

    adaptTextToTheme(result);

    if (!result.textContent.trim() && !result.querySelector("svg,img,canvas")) {
      if (!fallbackText.trim()) {
        throw new Error("Jelölj ki egy beszélgetésrészt (szöveget, képet vagy SVG-t) az exportáláshoz");
      }
      const paragraph = document.createElement("p");
      paragraph.textContent = fallbackText;
      result.append(paragraph);
    }

    // Sanitize attributes and normalize URLs
    for (const element of result.querySelectorAll("*")) {
      for (const attribute of [...element.attributes]) {
        const lower = attribute.name.toLowerCase();
        if (/^on/i.test(attribute.name) || lower === "contenteditable" || lower === "srcdoc") {
          element.removeAttribute(attribute.name);
        }
      }
      if (element.localName === "a" && element.hasAttribute("href")) {
        try {
          element.setAttribute("href", new URL(element.getAttribute("href"), location.href).href);
        } catch (_) {
          element.removeAttribute("href");
        }
      }
      if (element.localName === "img") {
        element.removeAttribute("srcset");
        element.removeAttribute("loading");
        const src = element.getAttribute("src");
        if (src && !src.startsWith("data:")) {
          try {
            element.setAttribute("src", new URL(src, location.href).href);
          } catch (_) {
            element.removeAttribute("src");
          }
        }
      }
      if (element.localName === "svg") {
        if (!element.getAttribute("xmlns")) {
          element.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        }
      }
    }

    await embedImages(result);

    const title = document.title.replace(/\s*[-–|]\s*ChatGPT\s*$/i, "").trim() || "ChatGPT-kijelölés";
    const escape = (text) =>
      text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

    const html = `<!doctype html>
<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
  :root { color-scheme: light dark; --export-text: #24292c; --export-muted: #59645f; --export-line: #d6ddd9; --export-code-bg: rgba(127, 145, 132, .14); }
  @media (prefers-color-scheme: dark) {
    :root { --export-text: #e8edea; --export-muted: #aab9b0; --export-line: #47524c; --export-code-bg: rgba(255, 255, 255, .08); }
  }
  html, body { background: transparent; }
  body { margin: 0; padding: 32px 18px 80px; color: var(--export-text); font: 16px/1.6 system-ui, -apple-system, sans-serif; }
  main { max-width: 900px; margin: auto; }
  header { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid var(--export-line); }
  header h1 { font-size: 1.4rem; margin: 0; }
  header p { color: var(--export-muted); font-size: .86rem; margin: 6px 0 0; }
  header a { color: inherit; }
  .selection-part { overflow-wrap: anywhere; }
  svg, img, video, canvas { max-width: 100%; height: auto; }
  img { display: inline-block; }
  pre { overflow-x: auto; padding: 16px; background: var(--export-code-bg); border-radius: 8px; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
  table { border-collapse: collapse; display: block; overflow-x: auto; max-width: 100%; }
  td, th { border: 1px solid var(--export-line); padding: 6px 10px; }
</style></head><body><main>
<header><h1>${escape(title)}</h1><p>Kijelölés a ChatGPT-beszélgetésből · <a href="${escape(location.href)}">Eredeti beszélgetés</a></p></header>
${result.outerHTML}
</main></body></html>`;

    return { html, title };
  }

  function copyStylesAndVisuals(range, clone) {
    const original = range.commonAncestorContainer;
    const scope = original.nodeType === Node.ELEMENT_NODE ? original : original.parentElement;
    if (!scope) return;

    const selected = [scope, ...scope.querySelectorAll("*")].filter((el) => {
      try {
        return range.intersectsNode(el);
      } catch (_) {
        return false;
      }
    });

    let index = 0;
    const clonedElements = [...clone.querySelectorAll("*")];
    for (const target of clonedElements) {
      while (index < selected.length && selected[index].localName !== target.localName) {
        index++;
      }
      if (index >= selected.length) break;
      const source = selected[index++];

      // Preserve canvas drawings by converting to inline PNG <img>
      if (target.localName === "canvas" && source.localName === "canvas") {
        try {
          const dataUrl = source.toDataURL("image/png");
          if (dataUrl && dataUrl !== "data:,") {
            const img = document.createElement("img");
            img.src = dataUrl;
            const rect = source.getBoundingClientRect();
            if (rect.width) img.width = Math.round(rect.width);
            if (rect.height) img.height = Math.round(rect.height);
            target.replaceWith(img);
            continue;
          }
        } catch (_) {
          /* tainted canvas */
        }
      }

      // Preserve rendered dimensions on root <svg> so it doesn't collapse or explode
      if (target.localName === "svg" && source.localName === "svg") {
        const rect = source.getBoundingClientRect();
        if (!target.getAttribute("viewBox") && rect.width > 0 && rect.height > 0) {
          target.setAttribute("viewBox", `0 0 ${Math.round(rect.width)} ${Math.round(rect.height)}`);
        }
        if (!target.getAttribute("width") && rect.width > 0) {
          target.setAttribute("width", String(Math.round(rect.width)));
        }
        if (!target.getAttribute("height") && rect.height > 0) {
          target.setAttribute("height", String(Math.round(rect.height)));
        }
      }

      // Keep reference to live <img> so we can snapshot it via canvas if fetch is blocked by CORS
      if (target.localName === "img" && source.localName === "img") {
        target.__sourceImg = source;
      }

      const computed = getComputedStyle(source);
      const isSvgNode = target.namespaceURI === "http://www.w3.org/2000/svg";
      const props = isSvgNode ? SVG_STYLE_PROPS : STYLE_PROPS;
      for (const property of props) {
        const value = computed.getPropertyValue(property);
        if (value && value !== "normal" && value !== "none" && !/url\(\s*['"]?https?:/i.test(value)) {
          target.style.setProperty(property, value);
        }
      }
    }
  }

  function adaptTextToTheme(root) {
    function rgb(value) {
      const match = /^rgba?\(\s*(\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)(?:[, /]+\s*([\d.]+))?\s*\)$/.exec(value || "");
      if (!match) return null;
      return { channels: match.slice(1, 4).map(Number), alpha: match[4] === undefined ? 1 : Number(match[4]) };
    }
    for (const element of root.querySelectorAll("*")) {
      if (element.namespaceURI === "http://www.w3.org/2000/svg") continue;
      const color = rgb(element.style.color);
      if (!color || color.alpha < 0.8) continue;
      const spread = Math.max(...color.channels) - Math.min(...color.channels);
      if (spread > 28) continue;
      let painted = false;
      for (let parent = element; parent && parent !== root; parent = parent.parentElement) {
        const background = rgb(parent.style.backgroundColor);
        if (background && background.alpha > 0.5) {
          painted = true;
          break;
        }
      }
      if (painted) continue;
      const brightness = color.channels.reduce((sum, channel) => sum + channel, 0) / 3;
      element.style.color =
        (brightness >= 145 && brightness < 215) || (brightness > 75 && brightness <= 145)
          ? "var(--export-muted)"
          : "var(--export-text)";
    }
  }

  async function embedImages(result) {
    let total = 0;
    const MAX_TOTAL = 15_000_000;
    const MAX_SINGLE = 6_000_000;

    for (const img of result.querySelectorAll("img")) {
      const src = img.getAttribute("src");
      if (!src || src.startsWith("data:") || total > MAX_TOTAL) continue;

      let embedded = false;

      // 1) Try direct fetch in page context (same-origin, blob:, CORS-enabled CDNs)
      try {
        const url = new URL(src, location.href);
        const isSameOrigin = url.origin === location.origin || url.protocol === "blob:";
        const response = await fetch(url.href, {
          credentials: isSameOrigin ? "same-origin" : "omit",
          mode: isSameOrigin ? "same-origin" : "cors"
        });
        if (response.ok) {
          const blob = await response.blob();
          if (blob.type.startsWith("image/") && blob.size <= MAX_SINGLE) {
            total += blob.size;
            const dataUrl = await blobToDataUrl(blob);
            img.setAttribute("src", dataUrl);
            embedded = true;
          }
        }
      } catch (_) {
        /* fall through to background fetch */
      }

      // 2) Fallback: fetch via background service worker (bypasses CORS for external / OpenAI CDN images)
      if (!embedded && /^https?:/i.test(src)) {
        try {
          const resp = await chrome.runtime.sendMessage({ type: "fetch-image", url: src });
          if (resp?.ok && resp.dataUrl && (resp.size || 0) <= MAX_SINGLE) {
            total += resp.size || resp.dataUrl.length;
            img.setAttribute("src", resp.dataUrl);
            embedded = true;
          }
        } catch (_) {
          /* fall through to canvas fallback */
        }
      }

      // 3) Fallback: draw the live <img> onto a canvas (works when already decoded with CORS)
      if (!embedded && img.__sourceImg) {
        try {
          const live = img.__sourceImg;
          if (live.complete && live.naturalWidth > 0 && live.naturalHeight > 0) {
            const canvas = document.createElement("canvas");
            canvas.width = live.naturalWidth;
            canvas.height = live.naturalHeight;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(live, 0, 0);
            const dataUrl = canvas.toDataURL("image/png");
            if (dataUrl && dataUrl.length < MAX_SINGLE * 1.4) {
              total += dataUrl.length;
              img.setAttribute("src", dataUrl);
            }
          }
        } catch (_) {
          /* cross-origin tainted image — keep its absolute URL */
        }
      }

      delete img.__sourceImg;
    }
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function showNotice(message, isError = true) {
    const toast = document.createElement("div");
    toast.textContent = `HTML-export: ${message}`;
    Object.assign(toast.style, {
      position: "fixed",
      zIndex: "2147483647",
      right: "20px",
      bottom: "20px",
      padding: "12px 18px",
      background: isError ? "#5c2323" : "#263b32",
      color: "white",
      borderRadius: "8px",
      boxShadow: "0 6px 20px rgba(0,0,0,.28)",
      font: "14px system-ui, -apple-system, sans-serif",
      maxWidth: "360px"
    });
    document.body.append(toast);
    setTimeout(() => toast.remove(), 5000);
  }
}
