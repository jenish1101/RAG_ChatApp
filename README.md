# DocChat — RAG with Hugging Face + Pinecone

React + Node (TypeScript) RAG app. Upload documents, ask questions, get answers grounded strictly in what you uploaded — powered by **Hugging Face's free Inference API** (embeddings + chat) and **Pinecone** (free serverless vector DB).

## Stack

- **LangChain-style chunking** (`RecursiveCharacterTextSplitter`) + a thin custom layer over `@huggingface/inference` for embeddings and streaming chat completions
- **Hugging Face Inference API** — free-tier embeddings (`BAAI/bge-base-en-v1.5`) and chat (`Qwen/Qwen2.5-7B-Instruct` by default)
- **Pinecone** — vector DB (free serverless tier)
- **React + Express** — UI + API, streamed over SSE

## Features

- **Streaming answers** — responses appear token-by-token instead of a buffered wait
- **Reranking** — retrieved chunks are re-scored by the chat model for relevance before being used as context, on top of raw cosine similarity
- **Multi-chat with folders** — separate conversation threads with auto-generated (or manually renamed) titles, organized into collapsible folders, switch/delete freely
- **Conversation memory** — follow-up questions like "what about the second one?" resolve correctly within a chat
- **Per-chat document scope** — restrict a chat's search to specific uploaded documents instead of always searching everything
- **Export a conversation** — download any chat as a Markdown file, including cited sources
- **Settings** — optional personal profile (name/about), plus a personal Hugging Face token/model/provider that overrides the app's default when set
- **Greeting detection** — "hi" / "thanks" get a short reply instead of a document dump
- **Dual-query retrieval** — short lookups ("tell me about X", "who is X") are searched both as typed and with the question-wrapper stripped, so the embedding isn't diluted by filler words when hunting for a proper noun in a large document

## Prerequisites

1. A free Hugging Face access token: https://hf.co/settings/tokens (read access is enough)
2. A free Pinecone API key: https://app.pinecone.io — index `rag-docs` (768 dims, cosine) is auto-created if missing

## Run

```bash
# Backend
cd Backend
cp .env.example .env   # set HF_TOKEN and PINECONE_API_KEY
npm install
npm run dev

# Frontend
cd Frontend
npm install
npm run dev
```

- API: http://localhost:3001
- UI: http://localhost:5173

## Project structure

Both apps follow a layered structure, one file per concern:

```
Backend/src/
  server.ts            # bootstrap: mkdir uploads/data, listen, Pinecone warm-up
  app.ts                # Express app: middleware, health check, route mounting
  config/                # env-backed settings (models, chunking/retrieval tuning, paths)
  routes/                # thin Express routers → controllers
  controllers/            # request/response glue (parsing, status codes, SSE writes)
  middleware/             # upload (multer) and error-handling middleware
  services/
    rag.service.ts         # orchestrates ingest + answer streaming
    retrieval.service.ts    # hybrid scoring, dual-query search, diversity, LLM rerank
    prompt.service.ts       # system/user prompt construction, greeting + history logic
    huggingface.service.ts  # HF Inference client (embeddings, chat, streaming)
    pinecone.service.ts     # Pinecone index lifecycle
    document-parser.service.ts   # PDF/DOCX/TXT/CSV/MD text extraction
    document-store.service.ts    # document metadata persistence (data/documents.json)
  utils/                  # shared pure helpers (term extraction, text similarity)
  types/                  # shared TypeScript interfaces

Frontend/src/
  main.tsx / App.tsx     # entry point + top-level composition
  api/                    # fetch calls to the backend (documents, streaming chat)
  storage/                # IndexedDB persistence (chat sessions, folders, settings)
  hooks/                  # stateful logic (useChats, useFolders, useDocuments, useSettings, useChatStream)
  components/
    layout/ documents/ chat/ sidebar/ settings/ common/
  types/                  # shared TypeScript interfaces
  utils/                  # export-to-Markdown, formatting helpers
  styles/                 # App.css, index.css
```

## Notes

- Free-tier Hugging Face inference can take a little while on a cold start — the assistant streams in as soon as tokens arrive.
- You can override the chat model and/or bring your own Hugging Face token per-browser via the Settings (gear icon) — leave blank to use the app's defaults from `Backend/.env`.
- Switching the embedding model requires a Pinecone index with a matching vector dimension — `HF_EMBED_MODEL`'s default (`BAAI/bge-base-en-v1.5`) is 768-dim, matching the auto-created index.
