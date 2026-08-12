# DocChat RAG (LangChain)

React + Node (TypeScript) RAG app using **LangChain.js**, **Ollama** (`llama3.1` + `nomic-embed-text`), and **Pinecone** (free serverless).

## Stack

- **LangChain** — chunking (`RecursiveCharacterTextSplitter`), embeddings, Pinecone store, stuff-documents QA chain
- **Ollama** — local LLM + embeddings (free)
- **Pinecone** — vector DB (free tier)
- **React + Express** — UI + API

## Prerequisites

1. Ollama models:
   ```bash
   ollama pull llama3.1
   ollama pull nomic-embed-text
   ```
2. Pinecone API key: https://app.pinecone.io  
   Index `rag-docs` (768 dims, cosine) is auto-created if missing.

## Run

```bash
# Backend
cd Backend
cp .env.example .env   # set PINECONE_API_KEY
npm install
npm run dev

# Frontend
cd Frontend
npm install
npm run dev
```

- API: http://localhost:3001  
- UI: http://localhost:5173  

## Notes

- First `llama3.1` reply on CPU can take 1–3 minutes — wait for “Thinking…”.
- For faster CPU answers, set `OLLAMA_CHAT_MODEL=llama3.2:3b` in `.env`.
- LangChain packages are free/open source.
