Here's an updated list, focused on real gaps now that the app has documents + multi-chat + Hugging Face + settings in place:

---

Biggest functional gap

Actual conversation memory. You now have separate chat threads in the UI, but each question inside a thread is still answered in isolation — askQuestion() doesn't receive prior messages, so "what about the second one?" has no idea what "the second one" refers to. This is the one I'd prioritize; everything else is polish by comparison.
Retrieval/answer quality

---

Streaming responses. Still fully buffered — the typing dots hide a wait rather than showing real progress. SSE streaming would make long HF cold-starts feel much faster.
Reranking after vector search to sharpen precision beyond raw cosine similarity.
Per-chat document scope — let a chat search only specific uploaded docs instead of always searching everything.
Settings, now that it exists

---

Model picker dropdown instead of free-text model name in Settings — a short curated list of known-good ungated HF chat models avoids typos and 404s from invalid model IDs.
Provider selection (hf-inference vs auto vs a specific provider) exposed in Settings — currently only configurable via backend .env.

---

Rate-limit awareness — HF free tier has caps; surfacing a friendly "rate limited, try again in a bit" instead of a raw error would help.
Chat/document UX

---

Export a conversation (markdown or plain text download) — natural now that chats are persistent, named threads.
Pin chats to the top of the list instead of pure recency sort, for a chat you keep coming back to.
In-answer citation markers ([1], [2]) linked to the sources panel, instead of sources only shown as a separate collapsible block.
Visual

---

Dark mode — you already have all colors as CSS variables (--bg, --ink, etc.), so this is mostly a prefers-color-scheme media query away.
