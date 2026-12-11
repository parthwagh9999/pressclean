const paper = document.getElementById("paper");
const mdDrawer = document.getElementById("mdDrawer");
const mdOut = document.getElementById("mdOut");

const removedStack = [];
const blockEntries = [];
let loadedDoc = null;
let includeImages = true;
let includeYaml = true;
let styleIdx = 0;

const STYLES = [
  { cls: "", label: "Style: Editorial Serif" },
  { cls: "sans", label: "Style: Modern Sans" },
  { cls: "tech", label: "Style: Compact Tech" }
];

const MARGIN_PRESETS = {
  compact: { maxW: "860px", pad: "28px 34px" },
  normal: { maxW: "720px", pad: "48px 56px" },
  wide: { maxW: "620px", pad: "56px 68px" }
};

let toastTimer = null;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1600);
}

function getActiveMarkdown() {
  if (!loadedDoc) return "";
  const activeBlocks = blockEntries
    .filter((entry) => entry.el.style.display !== "none" && (includeImages || entry.block.type !== "image"))
    .map((entry) => entry.block);
  return window.PressCleanCore.blocksToMarkdown(
    { title: loadedDoc.title, url: loadedDoc.url, blocks: activeBlocks },
    { withYaml: includeYaml, includeImages }
  );
}

function refreshMarkdownDrawer() {
  if (mdDrawer.classList.contains("open")) {
    mdOut.textContent = getActiveMarkdown();
  }
}

function applyImageVisibility() {
  blockEntries.forEach(({ block, el }) => {
    if (block.type === "image") {
      const snipped = removedStack.includes(el);
      el.style.display = includeImages && !snipped ? "" : "none";
    }
  });
  document.getElementById("toggleImgBtn").textContent = includeImages ? "Images: On" : "Images: Off";
  refreshMarkdownDrawer();
}

function applyViewPrefs(prefs) {
  styleIdx = prefs.styleIdx ?? 0;
  paper.classList.remove("sans", "tech");
  if (STYLES[styleIdx]?.cls) paper.classList.add(STYLES[styleIdx].cls);
  document.getElementById("fontBtn").textContent = STYLES[styleIdx]?.label || STYLES[0].label;

  const fontSize = prefs.fontSize || "16.5px";
  document.getElementById("sizeSel").value = fontSize;
  document.documentElement.style.setProperty("--paper-font-size", fontSize);

  const marginKey = prefs.marginKey || "normal";
  document.getElementById("marginSel").value = marginKey;
  const preset = MARGIN_PRESETS[marginKey] || MARGIN_PRESETS.normal;
  document.documentElement.style.setProperty("--paper-max-w", preset.maxW);
  document.documentElement.style.setProperty("--paper-pad", preset.pad);
}

function saveViewPrefs() {
  chrome.storage.local.set({
    pcStudioPrefs: {
      styleIdx,
      fontSize: document.getElementById("sizeSel").value,
      marginKey: document.getElementById("marginSel").value
    }
  });
}

(async () => {
  const [{ pcDoc }, { pcYaml = true, pcImages = true, pcStudioPrefs }] = await Promise.all([
    chrome.storage.session.get("pcDoc"),
    chrome.storage.local.get(["pcYaml", "pcImages", "pcStudioPrefs"])
  ]);

  includeYaml = pcYaml;
  includeImages = pcImages;
  applyViewPrefs(pcStudioPrefs || {});

  if (!pcDoc) {
    paper.textContent = "No article loaded. Open PressClean on any article and click Open PDF & Snip Studio.";
    return;
  }
  loadedDoc = pcDoc;

  const first = (pcDoc.blocks || [])[0];
  const hasTopH1 = first && first.type === "heading" && first.level === 1 &&
    window.PressCleanCore.inlineToMarkdown(first.inline).trim().toLowerCase() === (pcDoc.title || "").trim().toLowerCase();

  if (!hasTopH1) {
    const h1 = document.createElement("h1");
    h1.textContent = pcDoc.title || "Untitled Article";
    h1.style.marginTop = "0";
    paper.appendChild(h1);
  }

  const src = document.createElement("div");
  src.style.fontSize = "12px";
  src.style.color = "#64748B";
  src.style.marginBottom = "24px";
  src.textContent = `Source: ${pcDoc.url}`;
  paper.appendChild(src);

  (pcDoc.blocks || []).forEach((b) => {
    const el = window.PressCleanCore.renderBlockElement(b);
    if (!el) return;
    el.classList.add("blk");
    el.title = "Click to snip this block out";
    el.addEventListener("click", (e) => {
      e.preventDefault();
      removedStack.push(el);
      el.style.display = "none";
      refreshMarkdownDrawer();
    });
    blockEntries.push({ block: b, el });
    paper.appendChild(el);
  });

  applyImageVisibility();
})();

document.getElementById("fontBtn").addEventListener("click", () => {
  styleIdx = (styleIdx + 1) % STYLES.length;
  paper.classList.remove("sans", "tech");
  if (STYLES[styleIdx].cls) paper.classList.add(STYLES[styleIdx].cls);
  document.getElementById("fontBtn").textContent = STYLES[styleIdx].label;
  saveViewPrefs();
});

document.getElementById("sizeSel").addEventListener("change", (e) => {
  document.documentElement.style.setProperty("--paper-font-size", e.target.value);
  saveViewPrefs();
});

document.getElementById("marginSel").addEventListener("change", (e) => {
  const preset = MARGIN_PRESETS[e.target.value] || MARGIN_PRESETS.normal;
  document.documentElement.style.setProperty("--paper-max-w", preset.maxW);
  document.documentElement.style.setProperty("--paper-pad", preset.pad);
  saveViewPrefs();
});

document.getElementById("toggleImgBtn").addEventListener("click", () => {
  includeImages = !includeImages;
  chrome.storage.local.set({ pcImages: includeImages });
  applyImageVisibility();
});

document.getElementById("undoBtn").addEventListener("click", () => {
  const el = removedStack.pop();
  if (el) {
    el.style.display = "";
    refreshMarkdownDrawer();
    toast("Restored last snipped block");
  }
});

document.getElementById("restoreAllBtn").addEventListener("click", () => {
  if (!removedStack.length) {
    toast("No snipped blocks to restore");
    return;
  }
  while (removedStack.length) {
    const el = removedStack.pop();
    el.style.display = "";
  }
  applyImageVisibility();
  toast("Restored all snipped blocks");
});

document.getElementById("resetPrefsBtn").addEventListener("click", () => {
  applyViewPrefs({ styleIdx: 0, fontSize: "16.5px", marginKey: "normal" });
  saveViewPrefs();
  toast("View preferences reset");
});

document.getElementById("mdDrawerBtn").addEventListener("click", () => {
  mdDrawer.classList.toggle("open");
  refreshMarkdownDrawer();
});

document.getElementById("copyStudioMd").addEventListener("click", async () => {
  const md = getActiveMarkdown();
  if (!md) return;
  try {
    await navigator.clipboard.writeText(md);
    toast("Copied Markdown!");
  } catch {
    toast("Clipboard write blocked");
  }
});

document.getElementById("dlStudioMd").addEventListener("click", () => {
  const md = getActiveMarkdown();
  if (!md) return;
  const url = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(loadedDoc?.title || "article").replace(/[^a-z0-9_-]/gi, "_").slice(0, 48) || "article"}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Downloaded .md file!");
});

document.getElementById("printBtn").addEventListener("click", () => window.print());
