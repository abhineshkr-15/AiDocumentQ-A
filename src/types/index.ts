export type DocumentType = 'pdf' | 'txt' | 'md';

export interface DocumentChunk {
  id: string;
  docId: string;
  docName: string;
  content: string;
  chunkIndex: number;
  pageNumber?: number;       // For PDFs
  sectionHeader?: string;    // For MD/TXT sections
  startLine?: number;
  endLine?: number;
}

export interface UploadedDocument {
  id: string;
  name: string;
  type: DocumentType;
  size: number;
  uploadedAt: Date;
  pageCount?: number;
  sectionCount?: number;
  chunks: DocumentChunk[];
  fullText: string;
  rawContent?: ArrayBuffer | string;
}

export interface Citation {
  chunkId: string;
  docId: string;
  docName: string;
  snippet: string;
  pageNumber?: number;
  sectionHeader?: string;
  relevanceScore: number;
}

export interface ConflictDetail {
  topic: string;
  sources: {
    docName: string;
    value: string;
    citation: Citation;
  }[];
  explanation: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  citations?: Citation[];
  conflicts?: ConflictDetail[];
  scopeDocId?: string;       // Document filter scoped for this query
  isGrounded?: boolean;      // True if answer is strictly grounded in retrieved chunks
  noInformationFound?: boolean; // True if documents do not contain answer
}

export type SearchScope = 'all' | string; // 'all' or specific docId

export interface AIConfig {
  provider: 'gemini' | 'local';
  apiKey: string;
  model: string;
}
