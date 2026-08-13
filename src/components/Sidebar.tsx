import React, { useRef, useState } from 'react';
import { Upload, FileText, Trash2, CheckCircle2, AlertTriangle, Layers, BookOpen, RefreshCw, FolderPlus } from 'lucide-react';
import type { UploadedDocument } from '../types';
import { processUploadedFile } from '../services/documentParser';
import { getSampleDocuments } from '../data/sampleDocuments';

interface SidebarProps {
  documents: UploadedDocument[];
  onAddDocuments: (newDocs: UploadedDocument[]) => void;
  onRemoveDocument: (docId: string) => void;
  onClearAll: () => void;
  onSelectDocumentForViewer: (doc: UploadedDocument) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  documents,
  onAddDocuments,
  onRemoveDocument,
  onClearAll,
  onSelectDocumentForViewer,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setIsProcessing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const processedList: UploadedDocument[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const doc = await processUploadedFile(file);
        processedList.push(doc);
      } catch (err: any) {
        errors.push(err.message || `Failed to process ${file.name}`);
      }
    }

    if (processedList.length > 0) {
      onAddDocuments(processedList);
      setSuccessMessage(`Successfully ingested ${processedList.length} document(s)! Ready to query.`);
      setTimeout(() => setSuccessMessage(null), 4000);
    }

    if (errors.length > 0) {
      setErrorMessage(errors.join(' | '));
    }

    setIsProcessing(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileChange(e.dataTransfer.files);
  };

  const handleLoadSamples = () => {
    setIsProcessing(true);
    setErrorMessage(null);
    const samples = getSampleDocuments();
    onAddDocuments(samples);
    setSuccessMessage(`Loaded 4 sample documents (2023/2024 Handbooks & Contract Alpha/Beta)!`);
    setTimeout(() => setSuccessMessage(null), 4000);
    setIsProcessing(false);
  };

  const totalChunks = documents.reduce((sum, d) => sum + d.chunks.length, 0);

  return (
    <div className="w-80 bg-slate-900 border-r border-slate-800 flex flex-col h-full text-slate-200 select-none">
      
      {/* Header */}
      <div className="p-5 border-b border-slate-800 bg-slate-950/50 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <h1 className="font-bold text-sm text-white tracking-wide">Document Vault</h1>
            <p className="text-[11px] text-slate-400 font-medium">Knowledge Assistant Index</p>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 text-[10px] font-semibold border border-indigo-500/20">
          {documents.length} Docs
        </span>
      </div>

      {/* Main Upload Zone */}
      <div className="p-4 space-y-3">
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-indigo-500 bg-indigo-500/10 scale-[0.99]'
              : 'border-slate-700 hover:border-slate-500 bg-slate-950/40 hover:bg-slate-950/70'
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => handleFileChange(e.target.files)}
            multiple
            accept=".pdf,.txt,.md"
            className="hidden"
          />

          <div className="flex flex-col items-center justify-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-indigo-400 border border-slate-700">
              {isProcessing ? (
                <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
              ) : (
                <Upload className="w-5 h-5" />
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-200">
                {isProcessing ? 'Processing & Indexing...' : 'Click or Drag & Drop Documents'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">Supports PDF, Markdown (.md), and TXT</p>
            </div>
          </div>
        </div>

        {/* Quick Sample Loader */}
        <button
          onClick={handleLoadSamples}
          disabled={isProcessing}
          className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-300 flex items-center justify-center gap-2 transition-all hover:text-white"
        >
          <FolderPlus className="w-3.5 h-3.5 text-indigo-400" />
          Load Sample Contracts & Handbooks
        </button>

        {/* Notifications */}
        {successMessage && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs flex items-start gap-2 animate-in fade-in duration-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start gap-2 animate-in fade-in duration-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {/* Document List */}
      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1">
          <span>Loaded Files ({documents.length})</span>
          {documents.length > 0 && (
            <button
              onClick={onClearAll}
              className="text-slate-500 hover:text-rose-400 transition-colors lowercase"
            >
              clear all
            </button>
          )}
        </div>

        {documents.length === 0 ? (
          <div className="text-center py-10 px-4 text-slate-500 text-xs rounded-xl border border-slate-800/60 bg-slate-950/20">
            No documents loaded yet. Upload files or click "Load Sample" to begin testing Q&A.
          </div>
        ) : (
          documents.map((doc) => (
            <div
              key={doc.id}
              onClick={() => onSelectDocumentForViewer(doc)}
              className="group p-3 rounded-xl bg-slate-950/40 hover:bg-slate-800/60 border border-slate-800/80 hover:border-slate-700 transition-all cursor-pointer flex items-center justify-between"
            >
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="p-2 rounded-lg bg-slate-800 border border-slate-700 text-indigo-400 shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="overflow-hidden">
                  <p className="text-xs font-semibold text-slate-200 truncate group-hover:text-indigo-300 transition-colors">
                    {doc.name}
                  </p>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                    <span className="uppercase font-mono font-medium text-slate-300">{doc.type}</span>
                    <span>•</span>
                    <span className="flex items-center gap-0.5">
                      <Layers className="w-3 h-3 text-slate-500" /> {doc.chunks.length} chunks
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveDocument(doc.id);
                }}
                className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all"
                title="Remove Document"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Footer Stats */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/80 text-[11px] text-slate-400 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          Retriever Ready
        </span>
        <span className="font-mono text-slate-300">{totalChunks} total chunks</span>
      </div>

    </div>
  );
};
