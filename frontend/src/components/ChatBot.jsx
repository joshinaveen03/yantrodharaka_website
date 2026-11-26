import React, { useState, useEffect, useRef } from 'react';
import {
  FaRobot, FaPaperPlane, FaTimes, FaExpandAlt,
  FaCompressAlt, FaTrashAlt, FaPaperclip, FaBookOpen,
  FaCheckCircle, FaSpinner, FaFileAlt, FaChevronDown, FaChevronUp
} from 'react-icons/fa';
import { ragApi } from '../api/endpoints';
import './ChatBot.css';

const QUICK_PROMPTS = [
  'What courses are offered at Yantrodharaka?',
  'Tell me about the Python Crash Course',
  'What is the fee and payment method?',
  'Who is the lead trainer & mentor?',
  'What STEM and AI workshops are available?'
];

export default function ChatBot() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      sender: 'bot',
      text: '👋 **Hello! I am Yantrodharaka AI Assistant.**\n\nI can answer your questions based on our knowledge base and any documents you or our faculty upload. Ask me anything, or attach files below to query them!',
      sources: [],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [statusInfo, setStatusInfo] = useState({ total_documents: 0, active_provider: 'Knowledge Base' });
  const [expandedSources, setExpandedSources] = useState({});

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  // Fetch RAG status on mount or when opening
  useEffect(() => {
    if (isOpen) {
      ragApi.getStatus()
        .then(res => setStatusInfo(res.data))
        .catch(() => {});
    }
  }, [isOpen]);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  const toggleSourceView = (msgId) => {
    setExpandedSources(prev => ({
      ...prev,
      [msgId]: !prev[msgId]
    }));
  };

  const handleSend = async (customText = null) => {
    const textToSend = typeof customText === 'string' ? customText : input;
    if (!textToSend.trim() || loading) return;

    const userMsg = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    if (!customText) setInput('');
    setLoading(true);

    try {
      const res = await ragApi.query({ query: textToSend.trim() });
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
        text: '⚠️ **Unable to get response.**\nPlease check your internet connection or try again. You can also contact support at **+91 94832 08991**.',
        sources: [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: Date.now().toString(),
        sender: 'bot',
        text: '💬 **Chat history cleared.** How can I assist you now?',
        sources: [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  // Multiple file upload directly inside chat
  const handleFileUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setUploadStatus(`Indexing ${files.length} document(s)...`);

    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      formData.append('files', files[i]);
    }

    try {
      const res = await ragApi.upload(formData);
      const docs = res.data;
      const totalChunks = docs.reduce((acc, d) => acc + (d.chunk_count || 0), 0);

      const successMsg = {
        id: Date.now().toString(),
        sender: 'bot',
        text: `📄 **Successfully indexed ${docs.length} file(s)!**\n` +
              docs.map(d => `• **${d.filename}** (${d.chunk_count} chunks)`).join('\n') +
              `\n\nTotal **${totalChunks} text chunks** are now searchable. You can ask me questions about them right away!`,
        sources: [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages(prev => [...prev, successMsg]);
      setUploadStatus('');

      // Refresh status info
      ragApi.getStatus()
        .then(r => setStatusInfo(r.data))
        .catch(() => {});
    } catch (err) {
      const errText = err.response?.data?.detail || 'Failed to upload and parse documents.';
      const failMsg = {
        id: Date.now().toString(),
        sender: 'bot',
        text: `❌ **Document Upload Error:** ${errText}\nPlease verify that the files are valid PDF, DOCX, TXT, MD, or CSV.`,
        sources: [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, failMsg]);
      setUploadStatus('');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Simple Markdown-like renderer
  const renderFormattedText = (rawText) => {
    if (!rawText) return null;
    const lines = rawText.split('\n');

    return lines.map((line, idx) => {
      // Bold rendering
      const parts = line.split(/(\*\*[^*]+\*\*)/g);
      const formattedParts = parts.map((part, pIdx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={pIdx}>{part.slice(2, -2)}</strong>;
        }
        return part;
      });

      // Bullet lists
      if (line.trim().startsWith('•') || line.trim().startsWith('- ')) {
        return (
          <div key={idx} className="chat-bullet-line">
            <span className="bullet-dot">›</span>
            <span>{formattedParts}</span>
          </div>
        );
      }

      // Horizontal separator
      if (line.trim() === '---') {
        return <hr key={idx} className="chat-divider" />;
      }

      return (
        <div key={idx} className="chat-text-line">
          {formattedParts}
        </div>
      );
    });
  };

  return (
    <div className={`chatbot-container ${isOpen ? 'active' : ''}`}>
      {/* Floating Launcher Trigger */}
      {!isOpen && (
        <button
          className="chatbot-launcher"
          onClick={() => setIsOpen(true)}
          aria-label="Open AI Assistant"
          title="Open Yantrodharaka AI Assistant"
        >
          <div className="launcher-icon-wrap">
            <FaRobot className="launcher-robot-icon" />
            <span className="launcher-pulse" />
          </div>
          <span className="launcher-text">Ask AI Assistant</span>
          {statusInfo.total_documents > 0 && (
            <span className="launcher-badge" title={`${statusInfo.total_documents} docs indexed`}>
              {statusInfo.total_documents} Docs
            </span>
          )}
        </button>
      )}

      {/* Chat Window Panel */}
      {isOpen && (
        <div className={`chatbot-window ${isExpanded ? 'expanded' : ''}`}>
          {/* Header */}
          <div className="chatbot-header">
            <div className="chatbot-header-info">
              <div className="chatbot-avatar-circle">
                <FaRobot />
                <span className="online-indicator" />
              </div>
              <div>
                <h4 className="chatbot-title">Yantrodharaka AI</h4>
                <div className="chatbot-subtitle">
                  <span className="rag-dot" />
                  <span>
                    RAG Active ({statusInfo.total_documents} Docs, {statusInfo.total_chunks || 0} Chunks)
                  </span>
                </div>
              </div>
            </div>

            <div className="chatbot-header-actions">
              <button
                className="chat-action-btn"
                onClick={handleClearChat}
                title="Clear conversation"
              >
                <FaTrashAlt />
              </button>
              <button
                className="chat-action-btn"
                onClick={() => setIsExpanded(!isExpanded)}
                title={isExpanded ? 'Minimize' : 'Expand full-height'}
              >
                {isExpanded ? <FaCompressAlt /> : <FaExpandAlt />}
              </button>
              <button
                className="chat-action-btn close-btn"
                onClick={() => setIsOpen(false)}
                title="Close chat"
              >
                <FaTimes />
              </button>
            </div>
          </div>

          {/* Quick Prompts Bar */}
          <div className="chatbot-quick-bar">
            {QUICK_PROMPTS.map((prompt, i) => (
              <button
                key={i}
                className="quick-chip"
                onClick={() => handleSend(prompt)}
                disabled={loading || uploading}
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Upload Status Banner */}
          {uploading && (
            <div className="chat-upload-banner">
              <FaSpinner className="spinner-icon" />
              <span>{uploadStatus}</span>
            </div>
          )}

          {/* Messages Container */}
          <div className="chatbot-messages">
            {messages.map((msg) => (
              <div key={msg.id} className={`chat-message-row ${msg.sender}`}>
                {msg.sender === 'bot' && (
                  <div className="chat-msg-avatar">
                    <FaRobot />
                  </div>
                )}

                <div className="chat-bubble-wrap">
                  <div className={`chat-bubble ${msg.sender}`}>
                    {renderFormattedText(msg.text)}

                    {/* Source Citations Drawer */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="chat-sources-container">
                        <button
                          className="sources-toggle-btn"
                          onClick={() => toggleSourceView(msg.id)}
                        >
                          <FaBookOpen />
                          <span>
                            {msg.sources.length} Referenced Source{msg.sources.length > 1 ? 's' : ''}
                          </span>
                          {expandedSources[msg.id] ? <FaChevronUp /> : <FaChevronDown />}
                        </button>

                        {expandedSources[msg.id] && (
                          <div className="sources-list-dropdown">
                            {msg.sources.map((src, sIdx) => (
                              <div key={sIdx} className="source-item-card">
                                <div className="source-header">
                                  <span className="source-filename">
                                    <FaFileAlt /> {src.filename}
                                  </span>
                                  {src.page_number && (
                                    <span className="source-page">Page {src.page_number}</span>
                                  )}
                                  <span className="source-score">
                                    {Math.round(src.score * 100)}% Match
                                  </span>
                                </div>
                                <div className="source-excerpt">
                                  "{src.excerpt}"
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="chat-msg-meta">
                    <span>{msg.timestamp}</span>
                    {msg.model && <span className="model-tag">{msg.model}</span>}
                  </div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="chat-message-row bot">
                <div className="chat-msg-avatar">
                  <FaRobot />
                </div>
                <div className="chat-bubble bot typing-bubble">
                  <div className="typing-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                  <span className="typing-text">Searching knowledge base...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input & Upload Bar */}
          <div className="chatbot-input-bar">
            {/* Hidden multi-file input */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              multiple
              accept=".pdf,.docx,.txt,.md,.csv,.json"
              style={{ display: 'none' }}
            />

            <button
              type="button"
              className="chat-attach-btn"
              onClick={() => fileInputRef.current?.click()}
              title="Attach documents (PDF, DOCX, TXT, MD, CSV)"
              disabled={loading || uploading}
            >
              <FaPaperclip />
            </button>

            <textarea
              className="chat-textarea"
              placeholder="Ask a question or request knowledge..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={loading || uploading}
            />

            <button
              type="button"
              className={`chat-send-btn ${input.trim() ? 'active' : ''}`}
              onClick={() => handleSend()}
              disabled={!input.trim() || loading || uploading}
              title="Send message (Enter)"
            >
              <FaPaperPlane />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
