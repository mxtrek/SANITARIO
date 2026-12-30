import type jsPDF from 'jspdf';

export interface PdfTextRun {
  text: string;
  bold?: boolean;
}

/**
 * Draws a single plain-text line justified across `maxW`, except when `isLastLine` is true
 * (or when there is only one word / excessive gap stretching would hurt legibility).
 */
export function drawJustifiedPlainLine(
  doc: jsPDF,
  rawLine: string,
  x: number,
  y: number,
  maxW: number,
  isLastLine: boolean
): void {
  const trimmed = rawLine.trim();
  if (!trimmed) return;

  if (isLastLine) {
    doc.text(trimmed, x, y);
    return;
  }

  const words = trimmed.split(/\s+/);
  if (words.length <= 1) {
    doc.text(trimmed, x, y);
    return;
  }

  const wordsW = words.reduce((sum, w) => sum + doc.getTextWidth(w), 0);
  const extraSpace = maxW - wordsW;
  const gaps = words.length - 1;
  const gapW = extraSpace / gaps;

  // Guard against awkward stretching if a single massive token forced an early wrap
  const spaceW = doc.getTextWidth(' ');
  if (extraSpace <= 0 || gapW > Math.max(spaceW * 4.5, 6.5)) {
    doc.text(trimmed, x, y);
    return;
  }

  let curX = x;
  for (let i = 0; i < words.length; i++) {
    doc.text(words[i], curX, y);
    curX += doc.getTextWidth(words[i]) + gapW;
  }
}

interface WordToken {
  word: string;
  bold: boolean;
  width: number;
}

/**
 * Renders a multi-run (normal + bold) paragraph with true word-spacing justification on all
 * lines except the final line of the paragraph.
 */
export function drawJustifiedRuns(
  doc: jsPDF,
  runs: PdfTextRun[],
  opts: {
    x: number;
    maxW: number;
    pdfFont: string;
    fontSize: number;
    lineH: number;
    getY: () => number;
    setY: (nextY: number) => void;
    ensureLineSpace: (needed: number) => void;
    afterGap?: number;
  }
): void {
  const { x, maxW, pdfFont, fontSize, lineH, getY, setY, ensureLineSpace, afterGap = 0 } = opts;

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(fontSize);
  const baseSpaceW = doc.getTextWidth(' ');

  // Tokenize runs into words, keeping punctuation attached to adjacent words across run boundaries
  const words: WordToken[] = [];
  let glueToPrev = false;

  for (const run of runs) {
    if (!run.text) continue;
    doc.setFont(pdfFont, run.bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);

    const startsWithSpace = /^\s/.test(run.text);
    const endsWithSpace = /\s$/.test(run.text);
    const parts = run.text.trim().split(/\s+/).filter(Boolean);

    if (parts.length === 0) {
      glueToPrev = false;
      continue;
    }

    parts.forEach((p, idx) => {
      const w = doc.getTextWidth(p);
      if (idx === 0 && !startsWithSpace && glueToPrev && words.length > 0) {
        // Visually glue directly after previous word (e.g. bold word followed by "." or ",")
        words.push({ word: `\u0000${p}`, bold: Boolean(run.bold), width: w });
      } else {
        words.push({ word: p, bold: Boolean(run.bold), width: w });
      }
    });

    glueToPrev = !endsWithSpace;
  }

  // Group glued tokens into atomic chunks so punctuation never wraps to a new line
  interface Chunk {
    tokens: WordToken[];
    totalWidth: number;
  }
  const chunks: Chunk[] = [];
  for (const tok of words) {
    if (tok.word.startsWith('\u0000') && chunks.length > 0) {
      const cleanTok: WordToken = { ...tok, word: tok.word.slice(1) };
      const last = chunks[chunks.length - 1];
      last.tokens.push(cleanTok);
      last.totalWidth += cleanTok.width;
    } else {
      const cleanTok: WordToken = {
        ...tok,
        word: tok.word.startsWith('\u0000') ? tok.word.slice(1) : tok.word,
      };
      chunks.push({ tokens: [cleanTok], totalWidth: cleanTok.width });
    }
  }

  // Wrap chunks into lines
  const lines: Chunk[][] = [];
  let curLine: Chunk[] = [];
  let curW = 0;

  for (const ch of chunks) {
    const needed = curLine.length === 0 ? ch.totalWidth : baseSpaceW + ch.totalWidth;
    if (curLine.length > 0 && curW + needed > maxW) {
      lines.push(curLine);
      curLine = [ch];
      curW = ch.totalWidth;
    } else {
      curLine.push(ch);
      curW += needed;
    }
  }
  if (curLine.length > 0) lines.push(curLine);

  // Render lines justified (except the final line)
  lines.forEach((line, lineIdx) => {
    const isLast = lineIdx === lines.length - 1;
    ensureLineSpace(lineH + 1);
    const curY = getY();

    const chunksW = line.reduce((sum, c) => sum + c.totalWidth, 0);
    const gaps = line.length - 1;
    let gapW = baseSpaceW;
    if (!isLast && gaps > 0) {
      const computed = (maxW - chunksW) / gaps;
      if (computed > baseSpaceW * 0.6 && computed <= Math.max(baseSpaceW * 4.5, 6.5)) {
        gapW = computed;
      }
    }

    let curX = x;
    line.forEach((ch, ci) => {
      for (const tok of ch.tokens) {
        doc.setFont(pdfFont, tok.bold ? 'bold' : 'normal');
        doc.setFontSize(fontSize);
        doc.setTextColor(0, 0, 0);
        doc.text(tok.word, curX, curY);
        curX += tok.width;
      }
      if (ci < line.length - 1) {
        curX += gapW;
      }
    });

    setY(curY + lineH);
  });

  if (afterGap > 0) {
    setY(getY() + afterGap);
  }
}
