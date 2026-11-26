"""
RAG (Retrieval-Augmented Generation) Service:
- Multi-format document text extraction (PDF, DOCX, TXT, MD, CSV, JSON)
- Recursive sliding-window chunking with sentence boundary preservation
- Hybrid BM25 & Semantic keyword retrieval ranking
- Generative answer synthesis via Google Gemini API / OpenAI API,
  with intelligent Local Semantic Extractive fallback when no API key is provided.
"""

import io
import re
import math
import logging
import zipfile
import xml.etree.ElementTree as ET
from typing import List, Tuple, Dict, Any, Optional

import httpx
from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

STOPWORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are",
    "aren't", "as", "at", "be", "because", "been", "before", "being", "below", "between", "both",
    "but", "by", "can", "cannot", "could", "did", "do", "does", "doing", "down", "during", "each",
    "few", "for", "from", "further", "had", "has", "have", "having", "he", "her", "here", "hers",
    "herself", "him", "himself", "his", "how", "i", "if", "in", "into", "is", "isn't", "it", "its",
    "itself", "let's", "me", "more", "most", "my", "myself", "no", "nor", "not", "of", "off", "on",
    "once", "only", "or", "other", "ought", "our", "ours", "ourselves", "out", "over", "own", "same",
    "she", "should", "so", "some", "such", "than", "that", "the", "their", "theirs", "them",
    "themselves", "then", "there", "these", "they", "this", "those", "through", "to", "too", "under",
    "until", "up", "very", "was", "we", "were", "what", "when", "where", "which", "while", "who",
    "whom", "why", "with", "would", "you", "your", "yours", "yourself", "yourselves"
}


# ── 1. Document Text Extraction ────────────────────────────────────────────────
def extract_text_from_file(filename: str, content: bytes) -> List[Tuple[int, str]]:
    """
    Extracts text from various file formats.
    Returns a list of (page_number, text) tuples.
    """
    ext = filename.lower().split(".")[-1] if "." in filename else ""
    pages: List[Tuple[int, str]] = []

    # 1. PDF
    if ext == "pdf":
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(content))
            for idx, page in enumerate(reader.pages):
                txt = page.extract_text() or ""
                txt = clean_text(txt)
                if txt:
                    pages.append((idx + 1, txt))
        except Exception as e:
            logger.warning(f"pypdf extraction failed on {filename}: {e}. Trying fallback text extractor.")
            # Fallback simple regex extraction of stream text
            try:
                raw_text = content.decode("utf-8", errors="ignore")
                matches = re.findall(r"\(([^\(\)]+)\)\s*Tj", raw_text)
                if matches:
                    pages.append((1, clean_text(" ".join(matches))))
            except Exception:
                pass

    # 2. DOCX (Word Document) - Pure Python via standard zipfile & XML
    elif ext == "docx":
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as z:
                xml_content = z.read("word/document.xml")
                tree = ET.fromstring(xml_content)
                ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
                paragraphs = []
                for p in tree.iter(f"{{{ns['w']}}}p"):
                    texts = [t.text for t in p.iter(f"{{{ns['w']}}}t") if t.text]
                    if texts:
                        paragraphs.append("".join(texts))
                extracted = clean_text("\n\n".join(paragraphs))
                if extracted:
                    pages.append((1, extracted))
        except Exception as e:
            logger.warning(f"DOCX extraction failed on {filename}: {e}")

    # 3. Plain Text / Code / Markdown / CSV / JSON
    else:
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            try:
                text = content.decode("latin-1")
            except Exception:
                text = ""

        cleaned = clean_text(text)
        if cleaned:
            pages.append((1, cleaned))

    return pages


def clean_text(text: str) -> str:
    """Normalize whitespace and remove unprintable characters."""
    if not text:
        return ""
    text = re.sub(r"\r\n|\r", "\n", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


# ── 2. Sentence-Aware Chunking ─────────────────────────────────────────────────
def chunk_document_pages(
    pages: List[Tuple[int, str]],
    chunk_size: int = 700,
    chunk_overlap: int = 120,
) -> List[Dict[str, Any]]:
    """
    Chunks document pages into overlapping segments while respecting sentence boundaries.
    """
    chunks = []
    chunk_index = 0

    for page_num, page_text in pages:
        if not page_text:
            continue

        # Split into sentences or lines
        sentences = re.split(r"(?<=[.!?\n])\s+", page_text)
        current_chunk_sentences: List[str] = []
        current_length = 0

        for sent in sentences:
            sent = sent.strip()
            if not sent:
                continue

            sent_len = len(sent)
            if current_length + sent_len > chunk_size and current_chunk_sentences:
                chunk_str = " ".join(current_chunk_sentences)
                chunks.append({
                    "chunk_index": chunk_index,
                    "content": chunk_str,
                    "page_number": page_num,
                    "char_count": len(chunk_str),
                })
                chunk_index += 1

                # Retain overlap sentences
                overlap_sentences: List[str] = []
                overlap_len = 0
                for s in reversed(current_chunk_sentences):
                    if overlap_len + len(s) <= chunk_overlap:
                        overlap_sentences.insert(0, s)
                        overlap_len += len(s)
                    else:
                        break

                current_chunk_sentences = overlap_sentences + [sent]
                current_length = sum(len(s) for s in current_chunk_sentences) + len(current_chunk_sentences)
            else:
                current_chunk_sentences.append(sent)
                current_length += sent_len + 1

        if current_chunk_sentences:
            chunk_str = " ".join(current_chunk_sentences)
            chunks.append({
                "chunk_index": chunk_index,
                "content": chunk_str,
                "page_number": page_num,
                "char_count": len(chunk_str),
            })
            chunk_index += 1

    return chunks


# ── 3. Hybrid BM25 & Semantic Search ───────────────────────────────────────────
def tokenize(text: str) -> List[str]:
    """Tokenize and lower-case words, filtering punctuation and short terms."""
    words = re.findall(r"\b[a-zA-Z0-9_\-]{2,}\b", text.lower())
    return [w for w in words if w not in STOPWORDS]


def search_chunks(
    query: str,
    chunks: List[Any],
    top_k: int = 5,
) -> List[Tuple[Any, float]]:
    """
    Computes BM25 + phrase similarity scores across all candidate chunks.
    Returns sorted list of (chunk_obj, score) up to top_k.
    """
    if not chunks or not query.strip():
        return []

    q_tokens = tokenize(query)
    if not q_tokens:
        q_tokens = query.lower().split()

    doc_tokens_list = [tokenize(c.content) for c in chunks]
    num_docs = len(chunks)
    avg_dl = sum(len(d) for d in doc_tokens_list) / max(num_docs, 1)

    # Document frequency for query terms
    df: Dict[str, int] = {}
    for token in set(q_tokens):
        df[token] = sum(1 for doc in doc_tokens_list if token in doc)

    # BM25 parameters
    k1 = 1.5
    b = 0.75

    scored: List[Tuple[Any, float]] = []
    clean_query = query.lower().strip()

    for idx, chunk in enumerate(chunks):
        doc_tokens = doc_tokens_list[idx]
        dl = len(doc_tokens)
        bm25_score = 0.0

        tf_map: Dict[str, int] = {}
        for token in doc_tokens:
            tf_map[token] = tf_map.get(token, 0) + 1

        for token in q_tokens:
            if token in tf_map:
                n = df.get(token, 0)
                # IDF
                idf = math.log(1.0 + (num_docs - n + 0.5) / (n + 0.5))
                # TF with length normalization
                tf = tf_map[token]
                num = tf * (k1 + 1.0)
                den = tf + k1 * (1.0 - b + b * (dl / max(avg_dl, 1.0)))
                bm25_score += idf * (num / max(den, 0.0001))

        # Exact phrase and n-gram overlap boost
        chunk_lower = chunk.content.lower()
        if clean_query in chunk_lower:
            bm25_score += 4.0
        else:
            # Check for 2-word phrase matches
            words = clean_query.split()
            for i in range(len(words) - 1):
                bigram = f"{words[i]} {words[i+1]}"
                if bigram in chunk_lower:
                    bm25_score += 1.2

        if bm25_score > 0:
            scored.append((chunk, bm25_score))

    # Sort descending
    scored.sort(key=lambda x: x[1], reverse=True)

    # Normalize top score to a friendly percentage (0.0 to 1.0)
    if scored:
        max_score = scored[0][1]
        results = [
            (c, round(min(s / max(max_score, 1.0), 1.0), 3))
            for c, s in scored[:top_k]
        ]
        return results

    return []


# ── 4. Answer Generation (Gemini / OpenAI / Local Synthesizer) ──────────────────
async def generate_rag_answer(
    query: str,
    ranked_chunks: List[Tuple[Any, float]],
    custom_instruction: Optional[str] = None,
) -> Tuple[str, str]:
    """
    Synthesizes an answer using either:
    1. Google Gemini API (if GEMINI_API_KEY is configured)
    2. OpenAI API (if OPENAI_API_KEY is configured)
    3. Smart Local Extractive Synthesizer (Zero-cost, built-in fallback)
    """
    settings = get_settings()

    # Build context string with source citations
    context_parts = []
    for idx, (chunk, score) in enumerate(ranked_chunks):
        doc_name = getattr(chunk, "document", None)
        filename = doc_name.filename if doc_name else "Document"
        page_str = f"Page {chunk.page_number}" if chunk.page_number else "Page 1"
        context_parts.append(
            f"--- [Source #{idx+1}: {filename} ({page_str}) | Relevance: {int(score*100)}%] ---\n{chunk.content}"
        )

    context_text = "\n\n".join(context_parts) if context_parts else "No specific documents found."

    # ── Option A: Google Gemini API ───────────────────────────────────────────
    if settings.GEMINI_API_KEY:
        try:
            gemini_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={settings.GEMINI_API_KEY}"
            prompt = f"""You are the official AI Knowledge Assistant for Yantrodharaka Coaching Center & STEM Academy.
Your role is to provide polite, highly accurate, and helpful answers based on the uploaded knowledge base context.

CONTEXT FROM UPLOADED DOCUMENTS:
{context_text}

USER QUESTION:
{query}

INSTRUCTIONS:
1. If the answer is found in the context, answer clearly with structured formatting (bullet points where appropriate).
2. Cite the source document name and page number at the end of relevant points.
3. If the context does not contain the answer, answer gracefully using general knowledge about Yantrodharaka (coaching in Python, AI, Generative AI, STEM & Robotics, contact: +91 94832 08991 / robo.yantrodharaka2026@gmail.com) and invite the user to contact the institute.
4. Keep the tone inspiring, professional, and encouraging.
"""
            async with httpx.AsyncClient(timeout=25.0) as client:
                res = await client.post(
                    gemini_url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 800},
                    },
                )
                if res.status_code == 200:
                    data = res.json()
                    candidates = data.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        if parts:
                            return parts[0].get("text", "").strip(), "gemini-1.5-flash"
        except Exception as e:
            logger.error(f"Gemini API call failed: {e}. Falling back to local synthesizer.")

    # ── Option B: OpenAI API ──────────────────────────────────────────────────
    if settings.OPENAI_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                res = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {"role": "system", "content": "You are Yantrodharaka AI Assistant. Answer accurately using the provided context."},
                            {"role": "user", "content": f"Context:\n{context_text}\n\nQuestion: {query}"},
                        ],
                        "temperature": 0.2,
                        "max_tokens": 700,
                    },
                )
                if res.status_code == 200:
                    data = res.json()
                    answer = data["choices"][0]["message"]["content"]
                    return answer.strip(), "gpt-4o-mini"
        except Exception as e:
            logger.error(f"OpenAI API call failed: {e}. Falling back to local synthesizer.")

    # ── Option C: Smart Local Semantic Synthesizer (No API key needed) ────────
    return synthesize_local_answer(query, ranked_chunks), "local-semantic-rag"


def synthesize_local_answer(query: str, ranked_chunks: List[Tuple[Any, float]]) -> str:
    """
    Constructs a fluent, informative answer directly from the highest-ranked text segments
    when no external LLM API key is configured.
    """
    if not ranked_chunks:
        # General response when no documents match
        lower_q = query.lower()
        if any(w in lower_q for w in ["hi", "hello", "hey", "who are you", "what can you do"]):
            return (
                "👋 **Hello! Welcome to Yantrodharaka AI Assistant.**\n\n"
                "I can answer questions based on the documents and study materials uploaded to our knowledge base. "
                "You can ask me about courses, syllabus, schedules, workshops, fees, or upload new files in the admin portal to expand my knowledge!\n\n"
                "📞 **Need human help?** Call us at **+91 94832 08991** or email **robo.yantrodharaka2026@gmail.com**."
            )
        return (
            "I couldn't find specific information regarding your question in the currently uploaded documents.\n\n"
            "💡 **Suggestions:**\n"
            "- Upload or ask an administrator to add relevant PDF, DOCX, or text files in the **Admin AI Knowledge** portal.\n"
            "- For course admissions and direct inquiries, feel free to contact us at **+91 94832 08991**."
        )

    # Extract sentences with highest keyword density from the top chunks
    q_words = set(tokenize(query))
    top_chunk, top_score = ranked_chunks[0]

    extracted_points = []
    seen_texts = set()

    for chunk, score in ranked_chunks:
        doc_name = getattr(chunk, "document", None)
        fname = doc_name.filename if doc_name else "Uploaded Document"
        page_info = f" (Page {chunk.page_number})" if chunk.page_number else ""

        # Find sentences inside chunk that match query keywords
        sentences = re.split(r"(?<=[.!?\n])\s+", chunk.content)
        scored_sentences = []
        for s in sentences:
            s_clean = s.strip()
            if len(s_clean) < 20 or s_clean in seen_texts:
                continue
            s_tokens = set(tokenize(s_clean))
            overlap = len(q_words.intersection(s_tokens))
            if overlap > 0 or len(sentences) == 1:
                scored_sentences.append((s_clean, overlap))
                seen_texts.add(s_clean)

        scored_sentences.sort(key=lambda x: x[1], reverse=True)
        for s_text, _ in scored_sentences[:2]:
            extracted_points.append(f"• {s_text} *[{fname}{page_info}]*")

    if not extracted_points:
        # Take leading excerpt
        doc_name = getattr(top_chunk, "document", None)
        fname = doc_name.filename if doc_name else "Document"
        extracted_points.append(f"• {top_chunk.content[:280]}... *[{fname}]*")

    points_str = "\n".join(extracted_points[:5])

    return (
        f"Based on the uploaded documents in our knowledge base, here is what was found regarding **\"{query}\"**:\n\n"
        f"{points_str}\n\n"
        f"---\n"
        f"*(Answered via Built-in Semantic RAG. Set `GEMINI_API_KEY` in `backend/.env` to enable full Generative AI natural language synthesis.)*"
    )
