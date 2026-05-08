export function splitIntoChunks(text: string, maxLength = 500): string[] {
  const cleaned = String(text)
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleaned) return [];

  const paragraphs = cleaned.split(/\n\n+/);

  const chunks: string[] = [];
  let current = "";

  function pushCurrent() {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  }

  function pushOversizeParagraph(paragraph: string) {
    let start = 0;
    while (start < paragraph.length) {
      chunks.push(paragraph.slice(start, start + maxLength).trim());
      start += maxLength;
    }
  }

  for (const paragraph of paragraphs) {
    if (paragraph.length > maxLength) {
      pushCurrent();
      pushOversizeParagraph(paragraph);
      continue;
    }
    const next = current ? `${current}\n\n${paragraph}` : paragraph;
    if (next.length > maxLength) {
      pushCurrent();
      current = paragraph;
    } else {
      current = next;
    }
  }

  pushCurrent();

  return chunks;
}
