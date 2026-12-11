const $ = (id) => document.getElementById(id);

let toastTimer = null;
function toast(msg, ms = 1800) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}

async function extractPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:|^file:/i.test(tab.url)) {
    throw new Error("INTERNAL_TAB");
  }
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const root = document.querySelector("article, main, [role='main']") || document.body;
      const SKIP_CLOSEST = "nav, header, footer, aside, form, [role='navigation'], [aria-hidden='true']";

      const isVisible = (el) => {
        if (!el || el.nodeType !== 1) return true;
        const cs = getComputedStyle(el);
        return cs.display !== "none" && cs.visibility !== "hidden";
      };

      const toAbsUrl = (raw) => {
        if (!raw) return "";
        const s = raw.trim();
        if (!s || /^javascript:/i.test(s)) return "";
        try { return new URL(s, location.href).href; } catch { return ""; }
      };

      const collectInline = (node, inCode = false) => {
        const tokens = [];
        const pushText = (v) => {
          if (!v) return;
          const clean = inCode ? v : v.replace(/\s+/g, " ");
          if (!clean) return;
          if (tokens.length && tokens[tokens.length - 1].t === "text") {
            tokens[tokens.length - 1].v += clean;
          } else {
            tokens.push({ t: "text", v: clean });
          }
        };

        node.childNodes.forEach((child) => {
          if (child.nodeType === 3) {
            pushText(child.nodeValue || "");
            return;
          }
          if (child.nodeType !== 1) return;
          const tag = child.tagName.toLowerCase();
          if (["script", "style", "noscript", "svg", "button", "input"].includes(tag)) return;
          if (!isVisible(child)) return;

          if (tag === "br") {
            tokens.push({ t: "br" });
          } else if (tag === "code") {
            const v = (child.textContent || "").trim();
            if (v) tokens.push({ t: "code", v });
          } else if (tag === "strong" || tag === "b") {
            const kids = collectInline(child);
            if (kids.length) tokens.push({ t: "strong", children: kids });
          } else if (tag === "em" || tag === "i") {
            const kids = collectInline(child);
            if (kids.length) tokens.push({ t: "em", children: kids });
          } else if (tag === "a") {
            const href = toAbsUrl(child.getAttribute("href"));
            const kids = collectInline(child);
            if (kids.length) {
              if (href) tokens.push({ t: "link", href, children: kids });
              else tokens.push(...kids);
            }
          } else {
            tokens.push(...collectInline(child, inCode));
          }
        });
        return tokens;
      };

      const hasInlineContent = (tokens) => tokens.some((t) => {
        if (t.t === "text") return t.v.trim().length > 0;
        if (t.t === "code") return (t.v || "").trim().length > 0;
        if (t.children) return hasInlineContent(t.children);
        return false;
      });

      const extractList = (listEl) => {
        const ordered = listEl.tagName.toLowerCase() === "ol";
        const items = [];
        [...listEl.children].forEach((li) => {
          if (li.tagName.toLowerCase() !== "li") return;
          const clone = li.cloneNode(true);
          const sublists = [];
          [...clone.children].forEach((ch) => {
            const t = ch.tagName.toLowerCase();
            if (t === "ul" || t === "ol") {
              sublists.push(extractList(ch));
              ch.remove();
            }
          });
          const inline = collectInline(clone);
          if (hasInlineContent(inline) || sublists.length) {
            items.push({ inline, sublists });
          }
        });
        return { type: "list", ordered, items };
      };

      const extractTable = (tableEl) => {
        const headers = [];
        const rows = [];
        const theadRow = tableEl.querySelector("thead tr");
        if (theadRow) {
          [...theadRow.children].forEach((cell) => {
            headers.push(collectInline(cell));
          });
        }
        const bodyRows = tableEl.querySelectorAll("tbody tr, tr");
        bodyRows.forEach((tr) => {
          if (theadRow && tr === theadRow) return;
          const cells = [...tr.children].filter((c) => c.tagName === "TD" || c.tagName === "TH");
          if (!cells.length) return;
          if (!headers.length && cells.every((c) => c.tagName === "TH")) {
            cells.forEach((c) => headers.push(collectInline(c)));
          } else {
            rows.push(cells.map((c) => collectInline(c)));
          }
        });
        return { type: "table", headers, rows };
      };

      const blocks = [];
      const walk = (el) => {
        if (!el || el.nodeType !== 1) return;
        const tag = el.tagName.toLowerCase();
        if (["script", "style", "noscript", "nav", "header", "footer", "aside", "form", "dialog"].includes(tag)) return;
        if (el.closest(SKIP_CLOSEST) && el !== root) return;
        if (!isVisible(el)) return;

        if (/^h[1-6]$/.test(tag)) {
          const inline = collectInline(el);
          if (hasInlineContent(inline)) {
            blocks.push({ type: "heading", level: Number(tag[1]), inline });
          }
          return;
        }
        if (tag === "p") {
          // If paragraph contains a standalone image and little text, capture both cleanly
          const imgs = el.querySelectorAll("img");
          const inline = collectInline(el);
          if (hasInlineContent(inline)) {
            blocks.push({ type: "paragraph", inline });
          }
          imgs.forEach((im) => {
            const src = toAbsUrl(im.currentSrc || im.getAttribute("src") || im.getAttribute("data-src"));
            if (src && (im.naturalWidth === 0 || im.naturalWidth >= 48)) {
              blocks.push({ type: "image", src, alt: im.alt || "", caption: "" });
            }
          });
          return;
        }
        if (tag === "blockquote") {
          const inline = collectInline(el);
          if (hasInlineContent(inline)) {
            blocks.push({ type: "blockquote", inline });
          }
          return;
        }
        if (tag === "pre") {
          const codeEl = el.querySelector("code");
          const cls = (codeEl?.className || el.className || "");
          const langMatch = cls.match(/(?:language-|lang-)([a-z0-9_+-]+)/i);
          const text = (el.innerText || el.textContent || "").replace(/\n+$/, "");
          if (text.trim()) {
            blocks.push({ type: "code", lang: langMatch ? langMatch[1] : "", text });
          }
          return;
        }
        if (tag === "ul" || tag === "ol") {
          const listBlock = extractList(el);
          if (listBlock.items.length) blocks.push(listBlock);
          return;
        }
        if (tag === "table") {
          const tbl = extractTable(el);
          if (tbl.headers.length || tbl.rows.length) blocks.push(tbl);
          return;
        }
        if (tag === "figure") {
          const im = el.querySelector("img");
          if (im) {
            const src = toAbsUrl(im.currentSrc || im.getAttribute("src") || im.getAttribute("data-src"));
            const cap = el.querySelector("figcaption")?.innerText?.trim() || "";
            if (src) blocks.push({ type: "image", src, alt: im.alt || "", caption: cap });
          }
          return;
        }
        if (tag === "img") {
          const src = toAbsUrl(el.currentSrc || el.getAttribute("src") || el.getAttribute("data-src"));
          if (src && (el.naturalWidth === 0 || el.naturalWidth >= 48)) {
            blocks.push({ type: "image", src, alt: el.alt || "", caption: "" });
          }
          return;
        }

        [...el.children].forEach(walk);
      };

      walk(root);
      const title = document.querySelector("h1")?.innerText?.trim() || document.title || "Untitled Article";
      return { title, url: location.href, blocks };
    }
  });
  return result;
}

async function loadPrefs() {
  const { pcYaml = true, pcImages = true } = await chrome.storage.local.get(["pcYaml", "pcImages"]);
  $("yamlToggle").checked = pcYaml;
  $("imgToggle").checked = pcImages;
}

$("yamlToggle").addEventListener("change", () => {
  chrome.storage.local.set({ pcYaml: $("yamlToggle").checked });
});

$("imgToggle").addEventListener("change", () => {
  chrome.storage.local.set({ pcImages: $("imgToggle").checked });
});

$("resetBtn").addEventListener("click", async () => {
  $("yamlToggle").checked = true;
  $("imgToggle").checked = true;
  await chrome.storage.local.set({ pcYaml: true, pcImages: true });
  toast("Reset export options");
});

$("studioBtn").addEventListener("click", async () => {
  try {
    const data = await extractPage();
    await chrome.storage.session.set({ pcDoc: data });
    chrome.tabs.create({ url: chrome.runtime.getURL("studio/studio.html") });
  } catch {
    toast("Cannot extract internal Chrome page");
  }
});

$("copyMdBtn").addEventListener("click", async () => {
  try {
    const data = await extractPage();
    const md = window.PressCleanCore.blocksToMarkdown(data, {
      withYaml: $("yamlToggle").checked,
      includeImages: $("imgToggle").checked
    });
    await navigator.clipboard.writeText(md);
    toast("Copied clean Markdown!");
  } catch {
    toast("Extraction unavailable on this tab");
  }
});

$("dlMdBtn").addEventListener("click", async () => {
  try {
    const data = await extractPage();
    const md = window.PressCleanCore.blocksToMarkdown(data, {
      withYaml: $("yamlToggle").checked,
      includeImages: $("imgToggle").checked
    });
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(data.title || "article").replace(/[^a-z0-9_-]/gi, "_").slice(0, 48) || "article"}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Downloaded .md file!");
  } catch {
    toast("Extraction unavailable on this tab");
  }
});

loadPrefs();
