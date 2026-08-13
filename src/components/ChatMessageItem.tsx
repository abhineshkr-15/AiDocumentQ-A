import React, { useState } from 'react';
import { Bot, User, AlertTriangle, FileText, ExternalLink, Copy, Check, Hash, Layers } from 'lucide-react';
import type { ChatMessage, Citation, UploadedDocument } from '../types';

interface ChatMessageItemProps {
  message: ChatMessage;
  documents: UploadedDocument[];
  onSelectCitation: (citation: Citation, doc: UploadedDocument) => void;
}

export const ChatMessageItem: React.FC<ChatMessageItemProps> = ({
  message,
  documents,
  onSelectCitation,
}) => {
  const [copied, setCopied] = useState(false);
  const isAssistant = message.sender === 'assistant';

  const handleCopy = () => {
    navigator.clipboard.writeText(message.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className={`py-6 px-4 md:px-8 border-b border-slate-800/50 transition-colors ${
        isAssistant ? 'bg-slate-900/40' : 'bg-transparent'
      }`}
    >
      <div className="max-w-4xl mx-auto flex gap-4">
        
        {/* Avatar */}
        <div className="shrink-0">
          {isAssistant ? (
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
              <Bot className="w-4 h-4" />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-xl bg-slate-700 text-slate-200 flex items-center justify-center border border-slate-600">
              <User className="w-4 h-4" />
            </div>
          )}
        </div>

        {/* Message Content Body */}
        <div className="flex-1 space-y-4 overflow-hidden">
          
          {/* Sender & Timestamp */}
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold text-slate-200">
              {isAssistant ? 'AI Knowledge Assistant' : 'You'}
            </span>
            <span className="text-[11px] text-slate-500 font-mono">
              {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          {/* Conflict Warning Box if any */}
          {isAssistant && message.conflicts && message.conflicts.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-2 animate-in fade-in duration-300">
              <div className="flex items-center gap-2 font-bold text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>Source Conflict Flagged Across Documents</span>
              </div>
              <div className="space-y-1.5 font-mono text-[11px]">
                {message.conflicts.map((conf, idx) => (
                  <div key={idx} className="p-2 rounded bg-amber-950/40 border border-amber-500/20">
                    <p className="font-semibold text-amber-300">Topic: {conf.topic}</p>
                    <p className="mt-0.5 text-amber-100">{conf.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Main Answer / Question Text */}
          <div className="text-sm text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
            {message.text}
          </div>

          {/* Assistant Footer Actions & Citations */}
          {isAssistant && (
            <div className="space-y-3 pt-2">
              
              {/* Copy & Grounded Status */}
              <div className="flex items-center justify-between border-t border-slate-800/80 pt-3">
                <div className="flex items-center gap-2">
                  {message.noInformationFound ? (
                    <span className="px-2.5 py-1 rounded-md bg-rose-500/10 text-rose-400 text-[11px] font-semibold border border-rose-500/20">
                      Un-grounded / Info Missing
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-400 text-[11px] font-semibold border border-emerald-500/20 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      100% Grounded in Sources
                    </span>
                  )}
                </div>

                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Answer'}</span>
                </button>
              </div>

              {/* Citations Grid */}
              {message.citations && message.citations.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Supporting Sources & Citations ({message.citations.length})
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {message.citations.map((cite, idx) => {
                      const matchedDoc = documents.find((d) => d.id === cite.docId || d.name === cite.docName);
                      return (
                        <div
                          key={idx}
                          onClick={() => matchedDoc && onSelectCitation(cite, matchedDoc)}
                          className="group p-3 rounded-xl bg-slate-950/60 hover:bg-slate-800/80 border border-slate-800 hover:border-indigo-500/40 transition-all cursor-pointer flex flex-col justify-between"
                        >
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-semibold text-indigo-300 group-hover:text-indigo-200 truncate max-w-[70%] flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              {cite.docName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 shrink-0 flex items-center gap-1">
                              {cite.pageNumber ? (
                                <>
                                  <Hash className="w-3 h-3 text-indigo-400" /> Page {cite.pageNumber}
                                </>
                              ) : (
                                <>
                                  <Layers className="w-3 h-3 text-emerald-400" /> {cite.sectionHeader}
                                </>
                              )}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-400 line-clamp-2 font-mono italic bg-slate-900/80 p-2 rounded border border-slate-800 group-hover:border-slate-700">
                            "{cite.snippet}"
                          </p>

                          <div className="mt-2 text-[10px] text-indigo-400 group-hover:underline flex items-center justify-end gap-1 font-sans">
                            <span>Inspect Source</span>
                            <ExternalLink className="w-3 h-3" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>
          )}

        </div>

      </div>
    </div>
  );
};
