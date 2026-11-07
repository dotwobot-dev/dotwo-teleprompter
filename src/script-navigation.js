// Shared source coordinates for Control and Talento. No script rewriting.
(function (root) {
  function getSections(text) {
    const sections = [];
    const pattern = /^(?:\uFEFF)?[ \t]{0,3}#{1,3}[ \t]+(\S[^\r\n]*?)[ \t]*\r?$/gmu;
    for (const match of String(text || "").matchAll(pattern)) {
      sections.push({
        index: sections.length,
        sourceIndex: match.index + (match[0].startsWith("\uFEFF") ? 1 : 0),
        sourceEnd: match.index + match[0].replace(/\r$/, "").length,
        title: match[1].trim()
      });
    }
    return sections;
  }

  // Keep ordinary multiline paragraphs; only headings introduce extra boundaries.
  function getBlocks(text) {
    text = String(text || "");
    const headings = new Map(getSections(text).map((section) => [section.sourceIndex, section]));
    const blocks = [];
    let start = null;
    let end = 0;
    function flush() {
      if (start !== null) blocks.push({ text: text.slice(start, end), start, end });
      start = null;
    }
    // Scan complete lines to retain exact UTF-16 offsets, including CRLF.
    const linePattern = /[^\r\n]*(?:\r\n|[\r\n]|$)/gu;
    for (const match of text.matchAll(linePattern)) {
      if (!match[0]) break;
      const line = match[0].replace(/[\r\n]+$/, "");
      const first = line.search(/\S/u);
      const section = headings.get(match.index) || headings.get(match.index + 1);
      if (first === -1) {
        flush();
      } else if (section) {
        flush();
        blocks.push({ text: section.title, start: section.sourceIndex, end: section.sourceEnd, sectionIndex: section.index });
      } else {
        if (start === null) start = match.index + first;
        end = match.index + line.length;
      }
    }
    flush();
    return blocks;
  }

  // A textarea assignment normalizes CRLF; use its actual value for native editing/input too.
  function toEditorIndex(text, sourceIndex, editorText) {
    if (text === editorText) return sourceIndex;
    return String(text || "").slice(0, sourceIndex).replace(/\r\n/g, "\n").length;
  }

  const api = { getSections, getBlocks, toEditorIndex };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.scriptNavigation = api;
})(typeof window === "object" ? window : globalThis);
