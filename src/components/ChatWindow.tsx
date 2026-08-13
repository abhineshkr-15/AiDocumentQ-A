import React, { useState, useRef, useEffect } from 'react';
import { Send, Filter, Settings, Trash2, Bot, Sparkles, Key, Check } from 'lucide-react';
import type { AIConfig, ChatMessage, Citation, SearchScope, UploadedDocument } from '../types';
import { ChatMessageItem } from './ChatMessageItem';
import { generateGroundedAnswer } from '../services/qaEngine';

interface ChatWindowProps {
  documents: UploadedDocument[];
  onSelectCitation: (citation: Citation, doc: UploadedDocument) => void;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({ documents, onSelectCitation }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [scopeDocId, setScopeDocId] = useState<SearchScope>('all');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  
  const [aiConfig, setAiConfig] = useState<AIConfig>({
    provider: 'local',
    apiKey: '',
    model: 'gemini-2.5-flash',
  });

  const chatEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isGenerating]);

  const handleSend = async (overrideQuery?: string) => {
    const queryToUse = overrideQuery || inputText;
    if (!queryToUse.trim() || isGenerating) return;

    if (documents.length === 0) {
      alert('Please upload at least one document or click "Load Sample Contracts & Handbooks" in the sidebar first.');
      return;
    }

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_user`,
      sender: 'user',
      text: queryToUse.trim(),
      timestamp: new Date(),
      scopeDocId: scopeDocId === 'all' ? undefined : scopeDocId,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!overrideQuery) setInputText('');
    setIsGenerating(true);

    try {
      const response = await generateGroundedAnswer(
        queryToUse.trim(),
        documents,
        messages,
        scopeDocId,
        aiConfig
      );

      const assistantMsg: ChatMessage = {
        id: `msg_${Date.now()}_assistant`,
        sender: 'assistant',
        text: response.text,
        timestamp: new Date(),
        citations: response.citations,
        conflicts: response.conflicts,
        isGrounded: response.isGrounded,
        noInformationFound: response.noInformationFound,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `msg_${Date.now()}_error`,
        sender: 'assistant',
        text: `Error processing question: ${err.message || 'Unknown error occurred.'}`,
        timestamp: new Date(),
        noInformationFound: true,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const samplePrompts = [
    "What is the refund window?",
    "Which of these contracts has the longer notice period?",
    "In the 2024 handbook only, what is the leave policy?",
    "Summarise payment terms across all documents",
  ];

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 text-slate-100 relative">
      
      {/* Top Header Bar */}
      <div className="h-16 px-6 border-b border-slate-800 bg-slate-900/80 backdrop-blur-md flex items-center justify-between z-10">
        
        {/* Scope Dropdown */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs">
            <Filter className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-slate-400 font-medium">Scope:</span>
            <select
              value={scopeDocId}
              onChange={(e) => setScopeDocId(e.target.value)}
              className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-slate-900 text-slate-200">
                All Documents ({documents.length})
              </option>
              {documents.map((d) => (
                <option key={d.id} value={d.id} className="bg-slate-900 text-slate-200">
                  📄 {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          
          {/* Settings Button */}
          <button
            onClick={() => setShowSettingsModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-300 transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-indigo-400" />
            <span>Engine: {aiConfig.provider === 'gemini' ? 'Gemini API' : 'Local Hybrid'}</span>
          </button>

          {/* Clear Chat */}
          {messages.length > 0 && (
            <button
              onClick={() => setMessages([])}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="Clear Session Conversation"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

      </div>

      {/* Main Conversation Stream */}
      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-16 px-6 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600/10 text-indigo-400 border border-indigo-500/20 flex items-center justify-center mx-auto shadow-inner">
              <Bot className="w-8 h-8" />
            </div>

            <div>
              <h2 className="text-xl font-bold text-white">Ask Anything About Your Documents</h2>
              <p className="text-sm text-slate-400 mt-2 max-w-md mx-auto leading-relaxed">
                Upload your PDFs, Markdown files, or Plain Text contracts. The assistant will answer strictly from your uploaded files, cite exact pages/sections, and flag conflicting policies.
              </p>
            </div>

            {/* Quick Prompts */}
            <div className="space-y-2 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Example Questions To Try:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-left">
                {samplePrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(prompt)}
                    className="p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-xs text-slate-300 hover:text-white transition-all flex items-center justify-between group"
                  >
                    <span>"{prompt}"</span>
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div>
            {messages.map((msg) => (
              <ChatMessageItem
                key={msg.id}
                message={msg}
                documents={documents}
                onSelectCitation={onSelectCitation}
              />
            ))}

            {isGenerating && (
              <div className="py-6 px-8 bg-slate-900/40 border-b border-slate-800/50">
                <div className="max-w-4xl mx-auto flex gap-4 items-center">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center animate-pulse">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-indigo-400 font-medium font-mono">
                    <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
                    Retrieving passages & checking cross-document conflicts...
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
        )}
      </div>

      {/* Question Input Controls Footer */}
      <div className="p-4 border-t border-slate-800 bg-slate-900/60 backdrop-blur-md">
        <div className="max-w-4xl mx-auto relative">
          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              documents.length === 0
                ? 'Load or upload documents first...'
                : 'Ask a question in plain English (e.g. "What is the refund window?")...'
            }
            disabled={isGenerating}
            rows={2}
            className="w-full pl-4 pr-12 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-all resize-none"
          />

          <button
            onClick={() => handleSend()}
            disabled={!inputText.trim() || isGenerating}
            className="absolute right-3 top-3 p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:hover:bg-indigo-600 text-white transition-all shadow-md shadow-indigo-500/20"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-md p-6 text-slate-100 space-y-5">
            
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-indigo-400" />
                AI QA Engine Settings
              </h3>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="text-slate-400 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Select Intelligence Provider:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setAiConfig({ ...aiConfig, provider: 'local' })}
                    className={`p-3 rounded-xl border text-xs font-medium text-left transition-all ${
                      aiConfig.provider === 'local'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <p className="font-bold">Local Hybrid Engine</p>
                    <p className="text-[10px] text-slate-400 mt-1">100% offline local TF-IDF & pattern synthesis</p>
                  </button>

                  <button
                    onClick={() => setAiConfig({ ...aiConfig, provider: 'gemini' })}
                    className={`p-3 rounded-xl border text-xs font-medium text-left transition-all ${
                      aiConfig.provider === 'gemini'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <p className="font-bold">Google Gemini API</p>
                    <p className="text-[10px] text-slate-400 mt-1">Direct LLM synthesis via Gemini Flash</p>
                  </button>
                </div>
              </div>

              {aiConfig.provider === 'gemini' && (
                <div className="space-y-2 animate-in fade-in duration-200">
                  <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-indigo-400" />
                    Gemini API Key:
                  </label>
                  <input
                    type="password"
                    value={aiConfig.apiKey}
                    onChange={(e) => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
                    placeholder="Enter your Gemini API key..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <p className="text-[10px] text-slate-400">
                    Your key is stored only in local memory and used strictly for grounded context generation.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                Save & Continue
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
