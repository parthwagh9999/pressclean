// Shared Markdown & DOM rendering helpers for PressClean (popup + studio)
(function (global) {
  function inlineToMarkdown(tokens) {
    if (!Array.isArray(tokens)) return "";
    return tokens.map((tok) => {
      if (tok.t === "text") return tok.v || "";
      if (tok.t === "br") return "  \n";
      if (tok.t === "code") return "`" + (tok.v || "").replace(/`/g, "\\`") + "`";
      if (tok.t === "strong") {
        const inner = inlineToMarkdown(tok.children).trim();
        return inner ? `**${inner}**` : "";
      }
      if (tok.t === "em") {
        const inner = inlineToMarkdown(tok.children).trim();
        return inner ? `*${inner}*` : "";
      }
      if (tok.t === "link") {
        const inner = inlineToMarkdown(tok.children).trim() || tok.href;
        return tok.href ? `[${inner}](${tok.href})` : inner;
      }
      return "";
    }).join("").replace(/[ \t]+\n/g, "\n").replace(/ {2,}/g, " ").trim();
  }

  function listToMarkdown(items, ordered, depth = 0) {
    const indent = "  ".repeat(depth);
    return (items || []).map((item, idx) => {
      const marker = ordered ? `${idx + 1}.` : "-";
      const text = inlineToMarkdown(item.inline);
      let out = `${indent}${marker} ${text}`;
      if (item.sublists && item.sublists.length) {
        const sub = item.sublists.map((sl) => listToMarkdown(sl.items, sl.ordered, depth + 1)).join("\n");
        if (sub) out += "\n" + sub;
      }
      return out;
    }).join("\n");
  }

  function tableToMarkdown(block) {
    const headers = (block.headers || []).map((cell) => inlineToMarkdown(cell).replace(/\|/g, "\\|") || " ");
    const rows = (block.rows || []).map((row) => row.map((cell) => inlineToMarkdown(cell).replace(/\|/g, "\\|") || " "));
    const colCount = Math.max(headers.length, ...rows.map((r) => r.length), 1);
    const padRow = (r) => Array.from({ length: colCount }, (_, i) => r[i] || " ");
    const hRow = headers.length ? padRow(headers) : padRow([]);
    const sep = Array.from({ length: colCount }, () => "---");
    const lines = [
      `| ${hRow.join(" | ")} |`,
      `| ${sep.join(" | ")} |`,
      ...rows.map((r) => `| ${padRow(r).join(" | ")} |`)
    ];
    return lines.join("\n");
  }

  function blocksToMarkdown(data, opts = {}) {
    const withYaml = opts.withYaml !== false;
    const includeImages = opts.includeImages !== false;
    const title = (data?.title || "Untitled").trim();
    const yaml = withYaml
      ? `---\ntitle: "${title.replace(/"/g, "'")}"\nsource: ${data.url || ""}\nclipped: ${new Date().toISOString().slice(0, 10)}\n---\n\n`
      : "";

    const blocks = (data?.blocks || []).filter((b) => includeImages || b.type !== "image");
    const first = blocks[0];
    const hasTopH1 = first && first.type === "heading" && first.level === 1 &&
      inlineToMarkdown(first.inline).trim().toLowerCase() === title.toLowerCase();

    const parts = blocks.map((b) => {
      if (b.type === "heading") {
        const prefix = "#".repeat(Math.min(6, Math.max(1, b.level || 2)));
        return `${prefix} ${inlineToMarkdown(b.inline)}`;
      }
      if (b.type === "paragraph") return inlineToMarkdown(b.inline);
      if (b.type === "blockquote") {
        const txt = inlineToMarkdown(b.inline);
        return txt.split("\n").map((l) => `> ${l}`).join("\n");
      }
      if (b.type === "code") {
        const lang = (b.lang || "").replace(/[^a-z0-9_+-]/gi, "");
        return "```" + lang + "\n" + (b.text || "") + "\n```";
      }
      if (b.type === "list") return listToMarkdown(b.items, b.ordered, 0);
      if (b.type === "table") return tableToMarkdown(b);
      if (b.type === "image") {
        const alt = (b.alt || "Image").replace(/[\[\]]/g, "");
        const imgLine = `![${alt}](${b.src})`;
        return b.caption ? `${imgLine}\n*${b.caption}*` : imgLine;
      }
      return "";
    }).filter(Boolean);

    const header = hasTopH1 ? "" : `# ${title}\n\n`;
    return `${yaml}${header}${parts.join("\n\n")}\n`;
  }

  function appendInlineTokens(parent, tokens) {
    (tokens || []).forEach((tok) => {
      if (tok.t === "text") {
        parent.appendChild(document.createTextNode(tok.v || ""));
      } else if (tok.t === "br") {
        parent.appendChild(document.createElement("br"));
      } else if (tok.t === "code") {
        const code = document.createElement("code");
        code.textContent = tok.v || "";
        parent.appendChild(code);
      } else if (tok.t === "strong") {
        const s = document.createElement("strong");
        appendInlineTokens(s, tok.children);
        parent.appendChild(s);
      } else if (tok.t === "em") {
        const em = document.createElement("em");
        appendInlineTokens(em, tok.children);
        parent.appendChild(em);
      } else if (tok.t === "link") {
        const a = document.createElement("a");
        a.href = tok.href || "#";
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        appendInlineTokens(a, tok.children);
        parent.appendChild(a);
      }
    });
  }

  function renderBlockElement(b) {
    if (b.type === "heading") {
      const h = document.createElement(`h${Math.min(6, Math.max(1, b.level || 2))}`);
      appendInlineTokens(h, b.inline);
      return h;
    }
    if (b.type === "paragraph") {
      const p = document.createElement("p");
      appendInlineTokens(p, b.inline);
      return p;
    }
    if (b.type === "blockquote") {
      const q = document.createElement("blockquote");
      appendInlineTokens(q, b.inline);
      return q;
    }
    if (b.type === "code") {
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      code.textContent = b.text || "";
      pre.appendChild(code);
      return pre;
    }
    if (b.type === "list") {
      const buildList = (items, ordered) => {
        const listEl = document.createElement(ordered ? "ol" : "ul");
        (items || []).forEach((item) => {
          const li = document.createElement("li");
          appendInlineTokens(li, item.inline);
          (item.sublists || []).forEach((sl) => {
            li.appendChild(buildList(sl.items, sl.ordered));
          });
          listEl.appendChild(li);
        });
        return listEl;
      };
      return buildList(b.items, b.ordered);
    }
    if (b.type === "table") {
      const table = document.createElement("table");
      if (b.headers && b.headers.length) {
        const thead = document.createElement("thead");
        const tr = document.createElement("tr");
        b.headers.forEach((cell) => {
          const th = document.createElement("th");
          appendInlineTokens(th, cell);
          tr.appendChild(th);
        });
        thead.appendChild(tr);
        table.appendChild(thead);
      }
      if (b.rows && b.rows.length) {
        const tbody = document.createElement("tbody");
        b.rows.forEach((row) => {
          const tr = document.createElement("tr");
          row.forEach((cell) => {
            const td = document.createElement("td");
            appendInlineTokens(td, cell);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
      }
      return table;
    }
    if (b.type === "image") {
      const fig = document.createElement("figure");
      const img = document.createElement("img");
      img.src = b.src;
      img.alt = b.alt || "";
      fig.appendChild(img);
      if (b.caption) {
        const cap = document.createElement("figcaption");
        cap.textContent = b.caption;
        fig.appendChild(cap);
      }
      return fig;
    }
    return null;
  }

  global.PressCleanCore = {
    inlineToMarkdown,
    blocksToMarkdown,
    renderBlockElement
  };
})(typeof window !== "undefined" ? window : globalThis);
