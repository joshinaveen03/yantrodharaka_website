# Yantrodharaka Online Coaching Center & STEM Academy

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%200.111-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/Frontend-React%2019%20+%20Vite-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Docker](https://img.shields.io/badge/Container-Docker-2496ED?logo=docker&logoColor=white)](https://www.docker.com)
[![Render](https://img.shields.io/badge/Deploy-Render%20Free%20Tier-46E3B7?logo=render&logoColor=white)](https://render.com)
[![AI/RAG](https://img.shields.io/badge/AI-RAG%20%2B%20Gemini-FF7A00?logo=google&logoColor=white)](https://ai.google.dev)

A comprehensive, full-stack educational and coaching platform featuring course enrollments, protected study materials, event schedules, photo gallery, online fee payment receipts, admin management, and an **AI Knowledge Assistant with RAG (Retrieval-Augmented Generation)** allowing students and administrators to upload multiple documents (PDF, Word, Text, Markdown) and ask questions answered with source citations.

---

## 🌟 Key Features

- **🤖 AI Knowledge Assistant & RAG Engine**:
  - **Multi-File Upload & Indexing**: Upload multiple PDFs, Word documents (`.docx`), Markdown, Text, or CSV files simultaneously.
  - **Sentence-Aware Chunker**: Automatically slices documents into semantic overlapping chunks with page tracking.
  - **Hybrid BM25 & Semantic Search**: Highly accurate keyword-density and phrase-matching retrieval.
  - **Dual-Mode Answer Generation**:
    - **Generative Mode**: Direct integration with Google Gemini (`gemini-1.5-flash`) or OpenAI (`gpt-4o-mini`).
    - **Built-in Local Semantic Mode**: Works 100% locally out-of-the-box with **zero API key required** and zero extra costs!
  - **Floating Chatbot Widget**: Instant, interactive assistance across every public page with in-chat file attachments and source citation drawer.
  - **Dedicated Full-Page Assistant (`/assistant`)**: Filter questions across specific documents or all indexed files.
  - **Admin Knowledge Manager (`/admin/rag`)**: Multi-file dropzone, chunk inspection modal, system stats, and interactive testing sandbox.
- **📚 Academic & Coaching Modules**:
  - Live announcements and notifications with PDF attachments.
  - Course catalog (Python Programming, STEM & AI Experiential Labs, Arduino & Robotics).
  - Study materials library with password-protected folders and student access requests.
  - Photo gallery showcasing labs, student projects, and workshops.
- **💳 Payment & Enquiry System**:
  - Online course fee payments with auto-generated downloadable receipts.
  - Contact enquiry forms with instant admin notification counters.
- **🔐 Protected Admin Portal**:
  - Role-protected admin dashboard with real-time stats and management tools for all content.

---

## 🏗️ Project Architecture (Unified Single Service)

```text
yantrodharaka/
├── frontend/                 # React 19 + Vite SPA
│   ├── src/
│   │   ├── admin/            # Admin portal & pages (AdminRAG, AdminDashboard, etc.)
│   │   ├── components/       # Reusable UI (Navbar, Footer, Floating ChatBot widget)
│   │   ├── pages/            # Public pages (Home, AIAssistant, Courses, Materials, etc.)
│   │   └── api/              # Axios client & centralized REST endpoints
│   └── dist/                 # Production static build
├── backend/                  # Python FastAPI Backend
│   ├── app/
│   │   ├── api/              # API routers (rag, auth, courses, materials, etc.)
│   │   ├── core/             # Configuration, Database engine, and JWT security
│   │   ├── models/           # SQLAlchemy models (RAGDocument, RAGChunk, AdminUser, etc.)
│   │   ├── schemas/          # Pydantic validation schemas
│   │   └── services/         # Document parsers (PDF, DOCX, TXT) & RAG retrieval engine
│   └── requirements.txt      # Python dependencies
├── Dockerfile                # Multi-stage production container (Node build + Python runtime)
├── render.yaml               # 1-Click Render Blueprint deployment configuration
└── README.md
```

The application is structured as a **Unified Full-Stack App**:
In production, FastAPI serves the compiled React Single Page Application (`dist/`) directly while handling `/api/...` routes from the same port and host. This eliminates CORS complexities and allows deployment on a **single free instance**.

---

## 🚀 Deploying to Free Domain on Render (`.onrender.com`)

Render allows you to host the entire web application for **free** under a custom `*.onrender.com` subdomain.

### Prerequisites:
1. Ensure your latest changes are pushed to GitHub:
   ```powershell
   git add .
   git commit -m "Deploy latest changes"
   git push origin main
   ```
2. Have a free account on **[Render.com](https://render.com)**.

---

### Deployment Method 1: 1-Click via Render Blueprint (Recommended)

Render reads [render.yaml](file:///d:/Personal/yantrodharaka/render.yaml) from your GitHub repository and sets up the Docker web service automatically:

1. Log in to your **[Render Dashboard](https://dashboard.render.com)**.
2. Click the **"New +"** button at the top-right and select **"Blueprint"**.
3. Connect your GitHub repository: `roboyantrodharaka2026-prog/robo.Yantrodharaka2026`.
4. Render will detect `render.yaml`:
   - **Service Name**: `yantrodharaka`
   - **Runtime**: `Docker`
   - **Health Check Path**: `/health`
5. Under **Environment Variables**:
   - `ADMIN_PASSWORD`: Type your chosen secure password for the Admin portal.
   - `JWT_SECRET_KEY`: Automatically generated by Render.
   - `GEMINI_API_KEY`: *(Optional)* Enter your Google Gemini API key if you want generative answers, or leave it blank to use the built-in Local Semantic RAG.
6. Click **"Apply"**.

Render will build the multi-stage Docker container in the cloud (compiling React assets and preparing the Python environment). Once finished, Render gives you a **free live URL**:
```text
https://yantrodharaka.onrender.com
```

---

### Deployment Method 2: Manual Web Service Setup on Render

If you prefer setting up the Web Service manually:

1. In Render Dashboard, click **New +** → **Web Service**.
2. Connect your GitHub repository: `roboyantrodharaka2026-prog/robo.Yantrodharaka2026`.
3. Fill in the service settings:
   - **Name**: `yantrodharaka` (or your preferred name; this determines your free `*.onrender.com` URL)
   - **Region**: Singapore / Oregon / Frankfurt (select closest to your audience)
   - **Branch**: `main`
   - **Runtime**: **Docker**
   - **Dockerfile Path**: `./Dockerfile`
   - **Instance Type**: **Free**
4. Under **Environment Variables**, add:

   | Key | Value | Notes |
   |---|---|---|
   | `DATABASE_URL` | `sqlite:///./yantrodharaka.db` | Or external PostgreSQL connection string |
   | `JWT_SECRET_KEY` | *(Click "Generate")* | 32+ character random secret |
   | `JWT_ALGORITHM` | `HS256` | Token algorithm |
   | `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Token lifetime |
   | `FRONTEND_ORIGIN` | `*` | Allowed CORS origins |
   | `ADMIN_EMAIL` | `admin@yantrodharaka.in` | Admin login email |
   | `ADMIN_PASSWORD` | `<your-secure-password>` | Admin login password |
   | `STORAGE_BACKEND` | `local` | Upload storage provider |
   | `GEMINI_API_KEY` | `<optional-gemini-key>` | Enables generative AI responses |

5. Click **"Create Web Service"**.

---

### 💡 Production Notes on Render Free Tier

1. **Free Tier Sleep/Wakeup Cycle**:
   - Render's free Web Services automatically sleep after 15 minutes of inactivity.
   - On the first visit after sleep, the container takes ~30–50 seconds to warm up and spin up. Subsequent requests are fast.
2. **Database Persistence**:
   - The default `sqlite:///./yantrodharaka.db` stores data inside the container. Because Render's free container disks are ephemeral, SQLite data resets if the instance is redeployed.
   - **For permanent persistence**, create a free managed PostgreSQL database (e.g. on Render, [Neon.tech](https://neon.tech), or [Supabase](https://supabase.com)), and simply paste its connection string into `DATABASE_URL`:
     ```text
     DATABASE_URL=postgresql://user:password@ep-host.neon.tech/yantrodharaka?sslmode=require
     ```
     FastAPI will automatically create tables and persist all documents, materials, and payments forever.

---

## 💻 Local Development Setup

You can run the application on your computer using either two terminals (with hot-reloading) or via Docker.

### Method 1: Two-Terminal Development (Fastest for coding)

#### Terminal 1: Backend (FastAPI)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```
> *If PowerShell execution policy blocks the script, run: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned`*

- **Backend API**: `http://localhost:8000`
- **Interactive Swagger Docs**: `http://localhost:8000/api/docs`

#### Terminal 2: Frontend (React Vite)
```powershell
cd frontend
npm install
npm run dev
```
- **Frontend App**: `http://localhost:5173`

---

### Method 2: Docker Local Build & Run

Run the entire unified full-stack system inside Docker:

```powershell
# 1. Build the Docker image
docker build -t yantrodharaka:latest .

# 2. Run the container
docker run -d -p 8000:8000 --name yantrodharaka-app yantrodharaka:latest
```

Open **`http://localhost:8000`** in your browser.

---

## 🤖 Using the AI Knowledge Base & RAG System

### 1. Uploading Multiple Documents (Admin)
1. Go to `https://<your-render-app>.onrender.com/admin/login` (or `http://localhost:5173/admin/login` locally).
2. Click **AI Knowledge / RAG** in the sidebar.
3. Drag & drop or select multiple files:
   - Supported formats: **`.pdf`**, **`.docx`** (Word), **`.txt`**, **`.md`**, **`.csv`**, **`.json`**.
4. The system will extract text, segment it into overlapping chunks, and display the chunk count.
5. Use **"View Chunks"** to inspect the segmented text or use the **Test Sandbox** to test questions.

### 2. Asking Questions (Students & Visitors)
- **Floating Chatbot Widget**: Click the floating **"Ask AI Assistant"** button on the bottom-right corner of any page.
  - Includes quick prompt chips.
  - Supports **attaching files directly inside the chat window** via the paperclip icon.
  - Includes an expandable **"Referenced Sources"** drawer showing source document, page number, match score, and excerpt.
- **Dedicated AI Page**: Open `/assistant` in the navigation bar to filter questions across specific documents.

### 3. Adding an LLM API Key (Optional)
To switch from Local Semantic RAG to Google Gemini Generative AI:
- In `backend/.env` (locally) or Render Environment Variables (production), add:
  ```env
  GEMINI_API_KEY=your_gemini_api_key_here
  ```
- Obtain a free API key at [Google AI Studio](https://aistudio.google.com/).

---

## 🔑 Default Credentials & Access Endpoints

- **Public Website**: `/`
- **AI Assistant**: `/assistant`
- **Admin Login**: `/admin/login`
  - **Default Email**: `admin@yantrodharaka.in`
  - **Default Password**: `ChangeMe@2025!` *(or whatever you configure in `ADMIN_PASSWORD`)*
- **API Documentation**: `/api/docs` (Swagger UI) & `/api/redoc`
- **Health Check**: `/health`

---

## 📜 License

Created for **Yantrodharaka Online Coaching Center & STEM Academy**. All rights reserved.
#   r o b o . Y a n t r o d h a r a k a 2 0 2 6  
 