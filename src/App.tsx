import { useState } from 'react';
import type { UploadedDocument, Citation } from './types';
import { Sidebar } from './components/Sidebar';
import { ChatWindow } from './components/ChatWindow';
import { DocumentViewerModal } from './components/DocumentViewerModal';

export function App() {
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(null);
  const [selectedDocForViewer, setSelectedDocForViewer] = useState<UploadedDocument | null>(null);
  const [isViewerOpen, setIsViewerOpen] = useState(false);

  const handleAddDocuments = (newDocs: UploadedDocument[]) => {
    setDocuments((prev) => {
      const existingNames = new Set(prev.map((d) => d.name));
      const filteredNew = newDocs.filter((d) => !existingNames.has(d.name));
      return [...prev, ...filteredNew];
    });
  };

  const handleRemoveDocument = (docId: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleClearAll = () => {
    setDocuments([]);
  };

  const handleSelectCitation = (citation: Citation, doc: UploadedDocument) => {
    setSelectedCitation(citation);
    setSelectedDocForViewer(doc);
    setIsViewerOpen(true);
  };

  const handleSelectDocumentForViewer = (doc: UploadedDocument) => {
    setSelectedCitation(null);
    setSelectedDocForViewer(doc);
    setIsViewerOpen(true);
  };

  return (
    <div className="flex h-screen w-screen bg-slate-950 overflow-hidden text-slate-100 font-sans">
      <Sidebar
        documents={documents}
        onAddDocuments={handleAddDocuments}
        onRemoveDocument={handleRemoveDocument}
        onClearAll={handleClearAll}
        onSelectDocumentForViewer={handleSelectDocumentForViewer}
      />

      <ChatWindow
        documents={documents}
        onSelectCitation={handleSelectCitation}
      />

      <DocumentViewerModal
        isOpen={isViewerOpen}
        onClose={() => setIsViewerOpen(false)}
        citation={selectedCitation}
        document={selectedDocForViewer}
      />
    </div>
  );
}

export default App;
