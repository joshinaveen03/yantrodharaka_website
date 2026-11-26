import React, { useState, useEffect, useRef } from 'react';
import {
  FaRobot, FaPaperPlane, FaFileUpload, FaFileAlt,
  FaBookOpen, FaTrashAlt, FaSpinner, FaCheckCircle,
  FaSearch, FaLayerGroup, FaChevronDown, FaChevronUp, FaInfoCircle
} from 'react-icons/fa';
import { ragApi } from '../api/endpoints';
import './AIAssistant.css';

const QUICK_QUESTIONS = [
  'What courses and certifications does Yantrodharaka offer?',
  'Tell me about the Python Crash Course syllabus, dates, and fees.',
  'What hands-on experiments are in the STEM & AI Lab?',
  'How do I register and complete fee payments?',
  'What are the timings and platform for live classes?'
];

export default function AIAssistant() {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'bot',
      text: '🤖 **Welcome to the Yantrodharaka AI Knowledge Assistant!**\n\nI am connected to our RAG knowledge base. You can ask me questions about courses, curriculums, events, or policies. You can also upload your own documents on the left to ask questions directly about them!',
      sources: [],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [statusInfo, setStatusInfo] = useState({ total_documents: 0, total_chunks: 0, active_provider: 'Knowledge Base' });
  const [expandedSources, setExpandedSources] = useState({});
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    document.title = 'AI Knowledge Assistant – Yantrodharaka';
    loadStatusAndDocs();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const loadStatusAndDocs = async () => {
    try {
      const [statusRes, docsRes] = await Promise.all([
        ragApi.getStatus(),
        ragApi.listDocuments()
      ]);
      setStatusInfo(statusRes.data);
      setDocuments(docsRes.data);
    } catch (err) {
      console.error('Failed to load RAG info:', err);
    }
  };

  const handleDocToggle = (docId) => {
    setSelectedDocIds(prev =>
      prev.includes(docId) ? prev.filter(id => id !== docId) : [...prev, docId]
    );
  };

  const handleSelectAllDocs = () => {
    if (selectedDocIds.length === documents.length) {
      setSelectedDocIds([]);
    } else {
      setSelectedDocIds(documents.map(d => d.id));
    }
  };

  const handleSend = async (customQuery = null) => {
    const q = typeof customQuery === 'string' ? customQuery : input;
    if (!q.trim() || loading) return;

    const userMsg = {
      id: Date.now().toString(),
      sender: 'user',
      text: q.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    if (!customQuery) setInput('');
    setLoading(true);

    try {
      const payload = {
        query: q.trim(),
        document_ids: selectedDocIds.length > 0 ? selectedDocIds : undefined
      };
      const res = await ragApi.query(payload);
      const data = res.data;

      const botMsg = {
        id: (Date.now() + 1).toString(),
        sender: 'bot',
        text: data.answer,
        sources: data.sources || [],
        model: data.model_used,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, botMsg]);
    } catch (err) {
      const errorMsg = {
        id: (Date.now() + 1).toString(),
        sender: 'bot',
        text: '⚠️ **Unable to fetch response.** Please verify that your query is clear, or retry in a moment.',
        sources: [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setFeedback({ type: 'info', text: `Indexing ${files.length} document(s)...` });

    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      formData.append('files', files[i]);
    }

    try {
      const res = await ragApi.upload(formData);
      const newDocs = res.data;
      setFeedback({
        type: 'success',
        text: `Indexed ${newDocs.length} file(s) into Knowledge Base successfully!`
      });
      await loadStatusAndDocs();

      const notifMsg = {
        id: Date.now().toString(),
        sender: 'bot',
        text: `📁 **Uploaded and indexed ${newDocs.length} file(s):**\n` +
              newDocs.map(d => `• **${d.filename}** (${d.chunk_count} chunks)`).join('\n') +
              `\n\nYou can now ask questions about these files directly!`,
        sources: [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, notifMsg]);
    } catch (err) {
      const detail = err.response?.data?.detail || 'Upload failed.';
      setFeedback({ type: 'error', text: detail });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTimeout(() => setFeedback({ type: '', text: '' }), 5000);
    }
  };

  const toggleSource = (msgId) => {
    setExpandedSources(prev => ({ ...prev, [msgId]: !prev[msgId] }));
  };

  return (
    <div className="ai-page-wrapper">
      <div className="ai-container">
        {/* Page Header */}
        <div className="ai-page-header">
          <div className="ai-title-wrap">
            <div className="ai-robot-badge">
              <FaRobot />
            </div>
            <div>
              <h1 className="ai-main-title">AI Knowledge Assistant</h1>
              <p className="ai-subtitle">
                Ask questions answered directly from our course documents, curriculums, and uploaded materials using RAG.
              </p>
            </div>
          </div>

          <div className="ai-status-pill">
            <span className="ai-status-dot" />
            <span>{statusInfo.active_provider}</span>
            <span className="ai-doc-count">
              {statusInfo.total_documents} Docs ({statusInfo.total_chunks || 0} Chunks)
            </span>
          </div>
        </div>

        {feedback.text && (
          <div className={`ai-alert-banner ${feedback.type}`}>
            {feedback.type === 'error' ? <FaInfoCircle /> : <FaCheckCircle />}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="ai-workspace-grid">
          {/* ── Left Sidebar: Documents & Upload ────────────────── */}
          <aside className="ai-docs-sidebar">
            <div className="sidebar-card upload-box">
              <h3 className="sidebar-card-title">
                <FaFileUpload /> Upload Documents
              </h3>
              <p className="sidebar-desc">
                Attach PDFs, Word (.docx), Markdown, or Text files to expand the knowledge base.
              </p>

              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                multiple
                accept=".pdf,.docx,.txt,.md,.csv,.json"
                style={{ display: 'none' }}
              />

              <button
                className="btn btn-outline-saffron btn-block"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? (
                  <>
                    <FaSpinner className="spinner-icon" /> Indexing Files...
                  </>
                ) : (
                  <>
                    <FaFileUpload /> Select Multiple Files
                  </>
                )}
              </button>
            </div>

            <div className="sidebar-card docs-list-card">
              <div className="docs-list-header">
                <h3 className="sidebar-card-title">
                  <FaLayerGroup /> Knowledge Sources ({documents.length})
                </h3>
                {documents.length > 0 && (
                  <button
                    className="select-all-btn"
                    onClick={handleSelectAllDocs}
                  >
                    {selectedDocIds.length === documents.length ? 'Clear Selection' : 'Select All'}
                  </button>
                )}
              </div>

              {documents.length === 0 ? (
                <div className="no-docs-empty">
                  <FaBookOpen className="empty-icon" />
                  <p>No documents uploaded yet.</p>
                  <span>Upload PDFs or notes above to query them!</span>
                </div>
              ) : (
                <div className="docs-scroll-list">
                  {documents.map((doc) => {
                    const isChecked = selectedDocIds.includes(doc.id);
                    return (
                      <div
                        key={doc.id}
                        className={`doc-item-row ${isChecked ? 'selected' : ''}`}
                        onClick={() => handleDocToggle(doc.id)}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                        />
                        <div className="doc-item-details">
                          <span className="doc-item-name" title={doc.filename}>
                            <FaFileAlt /> {doc.filename}
                          </span>
                          <span className="doc-item-chunks">
                            {doc.chunk_count} chunk{doc.chunk_count !== 1 ? 's' : ''} • {(doc.file_size / 1024).toFixed(1)} KB
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedDocIds.length > 0 && (
                <div className="filter-badge">
                  Filtered to <strong>{selectedDocIds.length}</strong> selected document(s)
                </div>
              )}
            </div>
          </aside>

          {/* ── Right Column: Interactive Chat ───────────────────── */}
          <main className="ai-chat-main">
            {/* Quick Questions */}
            <div className="ai-quick-questions">
              <span className="quick-label">Suggested Inquiries:</span>
              <div className="quick-chips-wrap">
                {QUICK_QUESTIONS.map((q, idx) => (
                  <button
                    key={idx}
                    className="ai-quick-btn"
                    onClick={() => handleSend(q)}
                    disabled={loading || uploading}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Message Stream */}
            <div className="ai-messages-window">
              {messages.map((msg) => (
                <div key={msg.id} className={`ai-msg-block ${msg.sender}`}>
                  {msg.sender === 'bot' && (
                    <div className="ai-avatar-icon">
                      <FaRobot />
                    </div>
                  )}

                  <div className="ai-msg-body">
                    <div className={`ai-bubble ${msg.sender}`}>
                      <div className="ai-bubble-text">
                        {msg.text.split('\n').map((line, lIdx) => {
                          const boldParts = line.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) => {
                            if (part.startsWith('**') && part.endsWith('**')) {
                              return <strong key={pIdx}>{part.slice(2, -2)}</strong>;
                            }
                            return part;
                          });

                          if (line.trim().startsWith('•') || line.trim().startsWith('- ')) {
                            return (
                              <div key={lIdx} className="ai-bullet">
                                <span className="ai-dot">›</span>
                                <span>{boldParts}</span>
                              </div>
                            );
                          }
                          if (line.trim() === '---') {
                            return <hr key={lIdx} className="ai-hr" />;
                          }
                          return <div key={lIdx} className="ai-line">{boldParts}</div>;
                        })}
                      </div>

                      {/* Source Citations */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="ai-sources-section">
                          <button
                            className="ai-sources-header-btn"
                            onClick={() => toggleSource(msg.id)}
                          >
                            <FaBookOpen />
                            <span>
                              {msg.sources.length} Referenced Source{msg.sources.length > 1 ? 's' : ''}
                            </span>
                            {expandedSources[msg.id] ? <FaChevronUp /> : <FaChevronDown />}
                          </button>

                          {expandedSources[msg.id] && (
                            <div className="ai-sources-dropdown">
                              {msg.sources.map((src, sIdx) => (
                                <div key={sIdx} className="ai-source-box">
                                  <div className="ai-source-top">
                                    <span className="source-title">
                                      <FaFileAlt /> {src.filename}
                                    </span>
                                    {src.page_number && (
                                      <span className="source-badge">Page {src.page_number}</span>
                                    )}
                                    <span className="source-match">
                                      {Math.round(src.score * 100)}% Match
                                    </span>
                                  </div>
                                  <div className="source-preview">
                                    "{src.excerpt}"
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="ai-msg-footer">
                      <span>{msg.timestamp}</span>
                      {msg.model && <span className="ai-model-tag">{msg.model}</span>}
                    </div>
                  </div>
                </div>
              ))}

              {loading && (
                <div className="ai-msg-block bot">
                  <div className="ai-avatar-icon">
                    <FaRobot />
                  </div>
                  <div className="ai-bubble bot ai-loading-bubble">
                    <div className="ai-dot-pulse">
                      <span /><span /><span />
                    </div>
                    <span>Analyzing documents & synthesizing response...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Chat Input Bar */}
            <div className="ai-input-container">
              <textarea
                className="ai-chat-input"
                placeholder={
                  selectedDocIds.length > 0
                    ? `Ask a question regarding the ${selectedDocIds.length} selected document(s)...`
                    : 'Ask any question across all indexed knowledge documents (Enter to send)...'
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                rows={2}
                disabled={loading || uploading}
              />

              <button
                className={`ai-submit-btn ${input.trim() ? 'active' : ''}`}
                onClick={() => handleSend()}
                disabled={!input.trim() || loading || uploading}
                title="Send query"
              >
                <FaPaperPlane />
              </button>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
