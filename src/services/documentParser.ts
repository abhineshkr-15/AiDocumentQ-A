import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { DocumentChunk, DocumentType, UploadedDocument } from '../types';

// Set up PDF worker using local bundled Vite URL (100% offline & reliable)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export interface ParsedPage {
  pageNum: number;
  text: string;
}

export interface ParsedSection {
  header: string;
  text: string;
  startLine: number;
  endLine: number;
}

export interface ParsedDocument {
  fullText: string;
  pages?: ParsedPage[];
  sections?: ParsedSection[];
}

/**
 * Extracts text from PDF files page-by-page preserving page numbers
 */
export async function parsePDFFile(file: File): Promise<ParsedDocument> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdfDoc = await loadingTask.promise;

  const pages: ParsedPage[] = [];
  let fullTextParts: string[] = [];

  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item: any) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    pages.push({
      pageNum,
      text: pageText,
    });
    fullTextParts.push(`--- Page ${pageNum} ---\n` + pageText);
  }

  return {
    fullText: fullTextParts.join('\n\n'),
    pages,
  };
}

/**
 * Extracts sections from Markdown and Plain Text files
 */
export function parseTextOrMarkdown(text: string): ParsedDocument {
  const lines = text.split(/\r?\n/);
  const sections: ParsedSection[] = [];
  let currentHeader = 'Overview / General';
  let currentTextLines: string[] = [];
  let startLine = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headerMatch = line.match(/^#{1,4}\s+(.+)$/) || line.match(/^([A-Z0-9\.\s]{3,40}):$/);

    if (headerMatch) {
      if (currentTextLines.length > 0) {
        sections.push({
          header: currentHeader,
          text: currentTextLines.join('\n').trim(),
          startLine,
          endLine: i,
        });
      }
      currentHeader = headerMatch[1].trim();
      currentTextLines = [];
      startLine = i + 1;
    } else {
      currentTextLines.push(line);
    }
  }

  if (currentTextLines.length > 0) {
    sections.push({
      header: currentHeader,
      text: currentTextLines.join('\n').trim(),
      startLine,
      endLine: lines.length,
    });
  }

  return {
    fullText: text,
    sections: sections.length > 0 ? sections : [{ header: 'Main Content', text: text.trim(), startLine: 1, endLine: lines.length }],
  };
}

/**
 * Splits document content into retrievable chunks with rich metadata
 */
export function chunkDocument(
  docId: string,
  docName: string,
  parsed: ParsedDocument,
  type: DocumentType,
  chunkSize: number = 500,
  chunkOverlap: number = 80
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let chunkCounter = 0;

  if (type === 'pdf' && parsed.pages && parsed.pages.length > 0) {
    for (const page of parsed.pages) {
      if (!page.text.trim()) continue;
      const pageChunks = splitTextIntoSegments(page.text, chunkSize, chunkOverlap);
      pageChunks.forEach((segment) => {
        chunks.push({
          id: `${docId}_c${++chunkCounter}`,
          docId,
          docName,
          content: segment,
          chunkIndex: chunkCounter,
          pageNumber: page.pageNum,
          sectionHeader: `Page ${page.pageNum}`,
        });
      });
    }
  } else if (parsed.sections && parsed.sections.length > 0) {
    for (const section of parsed.sections) {
      if (!section.text.trim()) continue;
      const sectionChunks = splitTextIntoSegments(section.text, chunkSize, chunkOverlap);
      sectionChunks.forEach((segment) => {
        chunks.push({
          id: `${docId}_c${++chunkCounter}`,
          docId,
          docName,
          content: segment,
          chunkIndex: chunkCounter,
          sectionHeader: section.header,
          startLine: section.startLine,
          endLine: section.endLine,
        });
      });
    }
  } else {
    const rawChunks = splitTextIntoSegments(parsed.fullText, chunkSize, chunkOverlap);
    rawChunks.forEach((segment) => {
      chunks.push({
        id: `${docId}_c${++chunkCounter}`,
        docId,
        docName,
        content: segment,
        chunkIndex: chunkCounter,
        sectionHeader: 'General',
      });
    });
  }

  return chunks;
}

/**
 * Sliding window text segmenter with sentence boundaries
 */
function splitTextIntoSegments(text: string, maxChars: number, overlap: number): string[] {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return [cleaned];
  }

  const sentences = cleaned.split(/(?<=[.?!])\s+/);
  const segments: string[] = [];
  let currentSegment = '';

  for (const sentence of sentences) {
    if ((currentSegment + ' ' + sentence).length <= maxChars) {
      currentSegment += (currentSegment ? ' ' : '') + sentence;
    } else {
      if (currentSegment) {
        segments.push(currentSegment);
      }
      if (sentence.length > maxChars) {
        let subStart = 0;
        while (subStart < sentence.length) {
          const subEnd = Math.min(subStart + maxChars, sentence.length);
          segments.push(sentence.substring(subStart, subEnd));
          subStart += maxChars - overlap;
        }
        currentSegment = '';
      } else {
        currentSegment = sentence;
      }
    }
  }

  if (currentSegment.trim()) {
    segments.push(currentSegment.trim());
  }

  return segments;
}

/**
 * Main ingestion handler for user uploaded files
 */
export async function processUploadedFile(file: File): Promise<UploadedDocument> {
  const extension = file.name.split('.').pop()?.toLowerCase();
  let type: DocumentType = 'txt';

  if (extension === 'pdf') {
    type = 'pdf';
  } else if (extension === 'md') {
    type = 'md';
  } else if (extension === 'txt') {
    type = 'txt';
  } else {
    throw new Error(`Unsupported file type ".${extension}". Please upload a PDF, TXT, or MD file.`);
  }

  const docId = `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let parsed: ParsedDocument;

  try {
    if (type === 'pdf') {
      parsed = await parsePDFFile(file);
    } else {
      const textContent = await file.text();
      parsed = parseTextOrMarkdown(textContent);
    }
  } catch (err: any) {
    throw new Error(`Failed to parse ${file.name}: ${err.message || 'Unreadable file content.'}`);
  }

  const chunks = chunkDocument(docId, file.name, parsed, type);

  return {
    id: docId,
    name: file.name,
    type,
    size: file.size,
    uploadedAt: new Date(),
    pageCount: parsed.pages ? parsed.pages.length : undefined,
    sectionCount: parsed.sections ? parsed.sections.length : undefined,
    chunks,
    fullText: parsed.fullText,
  };
}
