import React, { useState } from 'react';
import { X, FileText, Hash, Layers } from 'lucide-react';
import type { Citation, UploadedDocument } from '../types';

interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  citation: Citation | null;
  document: UploadedDocument | null;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  isOpen,
  onClose,
  citation,
  document,
}) => {
  if (!isOpen || !document) return null;

  const [activeTab, setActiveTab] = useState<'cited' | 'full'>('cited');

  // Highlight snippet inside full text or chunk
  const renderHighlightedContent = (content: string, highlightSnippet?: string) => {
    if (!highlightSnippet) return content;

    const lowerContent = content.toLowerCase();
    const lowerSnippet = highlightSnippet.trim().toLowerCase();
    const index = lowerContent.indexOf(lowerSnippet);

    if (index === -1) {
      // Fallback term matching
      const words = highlightSnippet.split(/\s+/).filter((w) => w.length > 4);
      if (words.length === 0) return content;
      
      const regex = new RegExp(`(${words.join('|')})`, 'gi');
      const parts = content.split(regex);
      return parts.map((part, i) =>
        words.some((w) => w.toLowerCase() === part.toLowerCase()) ? (
          <mark key={i} className="bg-amber-300 dark:bg-amber-500/40 text-amber-950 dark:text-amber-100 font-semibold px-1 rounded">
            {part}
          </mark>
        ) : (
          part
        )
      );
    }

    const before = content.substring(0, index);
    const matched = content.substring(index, index + highlightSnippet.length);
    const after = content.substring(index + highlightSnippet.length);

    return (
      <>
        {before}
        <mark className="bg-amber-300 dark:bg-amber-500/50 text-amber-950 dark:text-amber-100 font-bold px-1.5 py-0.5 rounded border-l-4 border-amber-500 shadow-sm animate-pulse">
          {matched}
        </mark>
        {after}
      </>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-slate-100">
        
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-white flex items-center gap-2">
                {document.name}
              </h3>
              <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                <span className="uppercase font-mono font-medium px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                  {document.type}
                </span>
                {citation?.pageNumber && (
                  <span className="flex items-center gap-1 text-indigo-400 font-medium">
                    <Hash className="w-3.5 h-3.5" /> Page {citation.pageNumber}
                  </span>
                )}
                {citation?.sectionHeader && (
                  <span className="flex items-center gap-1 text-emerald-400 font-medium">
                    <Layers className="w-3.5 h-3.5" /> Section: {citation.sectionHeader}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Tabs */}
            <div className="flex bg-slate-800 p-1 rounded-lg border border-slate-700">
              <button
                onClick={() => setActiveTab('cited')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                  activeTab === 'cited'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Cited Passage
              </button>
              <button
                onClick={() => setActiveTab('full')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                  activeTab === 'full'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Full Document
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto flex-1 font-mono text-sm leading-relaxed whitespace-pre-wrap bg-slate-950/30">
          {activeTab === 'cited' && citation ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs flex items-center justify-between">
                <span>📍 Currently highlighting cited evidence passage retrieved for AI response</span>
                {citation.relevanceScore && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                    Relevance Score: {citation.relevanceScore.toFixed(1)}
                  </span>
                )}
              </div>

              <div className="p-6 rounded-xl bg-slate-900 border border-slate-800 shadow-inner">
                {renderHighlightedContent(citation.snippet, citation.snippet)}
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 shadow-inner">
              {renderHighlightedContent(document.fullText, citation?.snippet)}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between text-xs text-slate-400">
          <div>
            Total Chunks: <span className="font-semibold text-slate-200">{document.chunks.length}</span> | File Size: <span className="font-semibold text-slate-200">{(document.size / 1024).toFixed(1)} KB</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors font-sans text-xs font-semibold"
          >
            Close Inspector
          </button>
        </div>

      </div>
    </div>
  );
};
