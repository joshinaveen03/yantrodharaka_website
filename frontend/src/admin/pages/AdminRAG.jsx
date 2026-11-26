import React, { useState, useEffect, useRef } from 'react';
import {
  FaRobot, FaFileUpload, FaTrashAlt, FaSearch,
  FaFileAlt, FaLayerGroup, FaCheckCircle, FaExclamationTriangle,
  FaSpinner, FaTimes, FaEye, FaQuestionCircle, FaBolt, FaKey
} from 'react-icons/fa';
import { ragApi } from '../../api/endpoints';
import './AdminRAG.css';

export default function AdminRAG() {
  const [documents, setDocuments] = useState([]);
  const [statusInfo, setStatusInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Inspection modal
  const [inspectDoc, setInspectDoc] = useState(null);
  const [inspectChunks, setInspectChunks] = useState([]);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Testing Sandbox
  const [testQuery, setTestQuery] = useState('');
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statusRes, docsRes] = await Promise.all([
        ragApi.getStatus(),
        ragApi.listDocuments(),
      ]);
      setStatusInfo(statusRes.data);
      setDocuments(docsRes.data);
    } catch (err) {
      setFeedback({ type: 'error', text: 'Failed to load knowledge base data.' });
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setUploadProgress(`Processing and indexing ${files.length} document(s)...`);

    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
      formData.append('files', files[i]);
    }

    try {
      const res = await ragApi.upload(formData);
      const newDocs = res.data;
      const chunks = newDocs.reduce((a, b) => a + (b.chunk_count || 0), 0);
      setFeedback({
        type: 'success',
        text: `Successfully indexed ${newDocs.length} file(s) into ${chunks} semantic chunks!`
      });
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.detail || 'Failed to upload and index files.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setUploading(false);
      setUploadProgress('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTimeout(() => setFeedback({ type: '', text: '' }), 6000);
    }
  };

  const handleDeleteDoc = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete "${name}" and all its indexed chunks?`)) return;
    try {
      await ragApi.deleteDocument(id);
      setFeedback({ type: 'success', text: `Document "${name}" deleted.` });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: 'Failed to delete document.' });
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('⚠️ WARNING: This will delete ALL indexed documents and knowledge chunks. Proceed?')) return;
    try {
      await ragApi.clearDocuments();
      setFeedback({ type: 'success', text: 'All knowledge base documents have been cleared.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: 'Failed to clear knowledge base.' });
    }
  };

  const handleInspect = async (doc) => {
    setInspectDoc(doc);
    setInspectLoading(true);
    try {
      const res = await ragApi.getDocumentChunks(doc.id);
      setInspectChunks(res.data);
    } catch (err) {
      alert('Failed to load chunks for inspection.');
      setInspectDoc(null);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleTestQuery = async (e) => {
    e.preventDefault();
    if (!testQuery.trim() || testLoading) return;

    setTestLoading(true);
    try {
      const res = await ragApi.query({ query: testQuery.trim(), top_k: 5 });
      setTestResult(res.data);
    } catch (err) {
      alert('Query failed.');
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <div className="admin-rag-page">
      {/* Page Title */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">
            <FaRobot /> AI Knowledge Base &amp; RAG
          </h1>
          <p className="admin-page-desc">
            Upload multiple documents (PDFs, Word .docx, Markdown, Text) to create an intelligent knowledge base for the AI Assistant.
          </p>
        </div>

        <div className="admin-header-actions">
          {documents.length > 0 && (
            <button className="btn btn-outline-danger btn-sm" onClick={handleClearAll}>
              <FaTrashAlt /> Clear Knowledge Base
            </button>
          )}
        </div>
      </div>

      {feedback.text && (
        <div className={`admin-feedback-banner ${feedback.type}`}>
          {feedback.type === 'error' ? <FaExclamationTriangle /> : <FaCheckCircle />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* ── Stat Cards ────────────────────────────────────────────── */}
      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <div className="stat-card-icon saffron">
            <FaFileAlt />
          </div>
          <div>
            <span className="stat-label">Indexed Documents</span>
            <h3 className="stat-value">{statusInfo?.total_documents || 0}</h3>
          </div>
        </div>

        <div className="admin-stat-card">
          <div className="stat-card-icon blue">
            <FaLayerGroup />
          </div>
          <div>
            <span className="stat-label">Total Text Chunks</span>
            <h3 className="stat-value">{statusInfo?.total_chunks || 0}</h3>
          </div>
        </div>

        <div className="admin-stat-card">
          <div className="stat-card-icon green">
            <FaBolt />
          </div>
          <div>
            <span className="stat-label">Active AI Engine</span>
            <h3 className="stat-value provider-badge">{statusInfo?.active_provider || 'Loading...'}</h3>
          </div>
        </div>

        <div className="admin-stat-card">
          <div className="stat-card-icon purple">
            <FaKey />
          </div>
          <div>
            <span className="stat-label">Gemini / OpenAI API</span>
            <h3 className="stat-value" style={{ fontSize: '1rem', marginTop: '4px' }}>
              {statusInfo?.gemini_configured ? (
                <span className="key-active">✅ Gemini Configured</span>
              ) : statusInfo?.openai_configured ? (
                <span className="key-active">✅ OpenAI Configured</span>
              ) : (
                <span className="key-missing">⚡ Local Semantic Mode</span>
              )}
            </h3>
          </div>
        </div>
      </div>

      {/* ── Multi-File Upload Section ──────────────────────────────── */}
      <div className="admin-card upload-section-card">
        <h2 className="admin-card-title">
          <FaFileUpload /> Upload Multiple Documents to Knowledge Base
        </h2>
        <p className="upload-help-text">
          Select or drop multiple files simultaneously. Supported formats: <strong>.pdf, .docx, .txt, .md, .csv, .json</strong>.
          The engine will extract text, segment it into overlapping semantic chunks, and make it instantly searchable.
        </p>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          multiple
          accept=".pdf,.docx,.txt,.md,.csv,.json"
          style={{ display: 'none' }}
        />

        <div
          className="admin-dropzone"
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? (
            <div className="dropzone-loading">
              <FaSpinner className="spinner-icon" />
              <h4>{uploadProgress}</h4>
              <p>Extracting text pages &amp; generating semantic chunks...</p>
            </div>
          ) : (
            <div className="dropzone-idle">
              <FaFileUpload className="dropzone-icon" />
              <h4>Click or drag &amp; drop files here to upload</h4>
              <p>Upload PDF syllabus, question banks, study notes, or brochure documents</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                Browse Multiple Files
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Indexed Documents Table ────────────────────────────────── */}
      <div className="admin-card docs-table-card">
        <div className="card-header-flex">
          <h2 className="admin-card-title">
            <FaFileAlt /> Indexed Documents ({documents.length})
          </h2>
          <button className="btn btn-sm btn-outline-saffron" onClick={loadData}>
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="admin-loading-state">
            <FaSpinner className="spinner-icon" />
            <span>Loading documents...</span>
          </div>
        ) : documents.length === 0 ? (
          <div className="admin-empty-state">
            <FaFileAlt className="empty-state-icon" />
            <p>No documents indexed in knowledge base yet.</p>
            <span>Upload your first document above to enable RAG question answering.</span>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Filename</th>
                  <th>Type</th>
                  <th>File Size</th>
                  <th>Chunks</th>
                  <th>Date Added</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <div className="doc-table-name">
                        <FaFileAlt className="doc-icon" />
                        <strong>{doc.filename}</strong>
                      </div>
                    </td>
                    <td>
                      <span className="file-type-pill">{doc.file_type?.toUpperCase() || 'TXT'}</span>
                    </td>
                    <td>{(doc.file_size / 1024).toFixed(1)} KB</td>
                    <td>
                      <span className="chunk-badge">{doc.chunk_count} chunks</span>
                    </td>
                    <td>{new Date(doc.created_at).toLocaleDateString()}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="table-actions">
                        <button
                          className="btn-action view"
                          onClick={() => handleInspect(doc)}
                          title="Inspect Chunks"
                        >
                          <FaEye /> View Chunks
                        </button>
                        <button
                          className="btn-action delete"
                          onClick={() => handleDeleteDoc(doc.id, doc.filename)}
                          title="Delete Document"
                        >
                          <FaTrashAlt />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Interactive RAG Sandbox ─────────────────────────────────── */}
      <div className="admin-card sandbox-card">
        <h2 className="admin-card-title">
          <FaQuestionCircle /> Test Knowledge Query Sandbox
        </h2>
        <p className="upload-help-text">
          Test how the RAG engine answers queries and inspect which chunks are retrieved with their similarity match scores.
        </p>

        <form onSubmit={handleTestQuery} className="sandbox-form">
          <input
            type="text"
            className="sandbox-input"
            placeholder="e.g. What is the fee for the Python crash course? What topics are covered?"
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!testQuery.trim() || testLoading}
          >
            {testLoading ? <FaSpinner className="spinner-icon" /> : 'Query RAG Engine'}
          </button>
        </form>

        {testResult && (
          <div className="sandbox-result-box">
            <div className="sandbox-result-header">
              <span className="sandbox-model-badge">Engine: {testResult.model_used}</span>
              <span className="sandbox-chunks-count">
                {testResult.sources?.length || 0} Chunks Retrieved
              </span>
            </div>

            <div className="sandbox-answer-body">
              <h4>Answer:</h4>
              <p style={{ whiteSpace: 'pre-wrap' }}>{testResult.answer}</p>
            </div>

            {testResult.sources && testResult.sources.length > 0 && (
              <div className="sandbox-sources-list">
                <h4>Retrieved Chunks &amp; Similarity Scores:</h4>
                {testResult.sources.map((s, idx) => (
                  <div key={idx} className="sandbox-source-card">
                    <div className="sandbox-source-header">
                      <span><strong>#{idx + 1} {s.filename}</strong> (Page {s.page_number || 1})</span>
                      <span className="score-badge">{Math.round(s.score * 100)}% Match</span>
                    </div>
                    <div className="sandbox-source-content">
                      "{s.excerpt}"
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Inspection Modal ────────────────────────────────────────── */}
      {inspectDoc && (
        <div className="modal-backdrop" onClick={() => setInspectDoc(null)}>
          <div className="modal-dialog-large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 className="modal-title">
                  <FaFileAlt /> Chunks for {inspectDoc.filename}
                </h3>
                <span className="modal-sub">
                  Total {inspectChunks.length} semantic chunks • {(inspectDoc.file_size / 1024).toFixed(1)} KB
                </span>
              </div>
              <button className="modal-close" onClick={() => setInspectDoc(null)}>
                <FaTimes />
              </button>
            </div>

            <div className="modal-body-scroll">
              {inspectLoading ? (
                <div className="admin-loading-state">
                  <FaSpinner className="spinner-icon" />
                  <span>Loading chunks...</span>
                </div>
              ) : inspectChunks.length === 0 ? (
                <p>No chunks found for this document.</p>
              ) : (
                <div className="chunks-grid">
                  {inspectChunks.map((chunk) => (
                    <div key={chunk.id} className="chunk-card">
                      <div className="chunk-card-header">
                        <span className="chunk-index-badge">Chunk #{chunk.chunk_index + 1}</span>
                        {chunk.page_number && (
                          <span className="chunk-page-badge">Page {chunk.page_number}</span>
                        )}
                        <span className="chunk-length-badge">{chunk.char_count} chars</span>
                      </div>
                      <div className="chunk-card-text">
                        {chunk.content}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
