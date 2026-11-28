"""
Native Textbook RAG Service with Apple Silicon MPS Hardware Acceleration.
Extracts native text and equations from Physics/Chemistry textbook PDFs using PyMuPDF (fitz)
and indexes knowledge chunks into ChromaDB with local MPS embeddings or Gemini Embedding API.
"""

import os
import uuid
import logging
from typing import List, Dict, Any, Optional
from pathlib import Path
import httpx

import fitz  # PyMuPDF
import chromadb
from chromadb.config import Settings as ChromaSettings

logger = logging.getLogger(__name__)

# Check Apple Silicon MPS availability
MPS_AVAILABLE = False
try:
    import torch
    if torch.backends.mps.is_available():
        MPS_AVAILABLE = True
        logger.info("Apple Silicon MPS (Metal Performance Shaders) detected and enabled.")
except Exception as e:
    logger.warning(f"PyTorch MPS check warning: {e}")


class TextbookRAGService:
    def __init__(
        self,
        chroma_dir: str = "data/chroma_db",
        collection_name: str = "stem_textbooks",
        embedding_model_name: Optional[str] = None,
    ):
        self.chroma_dir = Path(chroma_dir)
        self.chroma_dir.mkdir(parents=True, exist_ok=True)
        self.collection_name = collection_name
        self.embedding_model_name = embedding_model_name or os.getenv(
            "EMBEDDING_MODEL_NAME", "paraphrase-multilingual-MiniLM-L12-v2"
        )
        self.gemini_api_key = os.getenv("GEMINI_API_KEY", "")

        # Initialize ChromaDB Persistent Client
        self.client = chromadb.PersistentClient(path=str(self.chroma_dir))
        self.collection = self.client.get_or_create_collection(
            name=self.collection_name,
            metadata={"description": "STEM Native Textbook Embeddings with Apple Silicon MPS"},
        )

        # Lazy-loaded local embedding model
        self._local_embedder = None

    def _get_local_embedder(self):
        """Loads SentenceTransformer onto Apple Silicon MPS device if available."""
        if self._local_embedder is None:
            from sentence_transformers import SentenceTransformer
            device = "mps" if MPS_AVAILABLE else "cpu"
            logger.info(f"Loading embedding model '{self.embedding_model_name}' on device '{device}'...")
            self._local_embedder = SentenceTransformer(self.embedding_model_name, device=device)
        return self._local_embedder

    def compute_embedding(self, text: str) -> List[float]:
        """
        Computes text embedding.
        Prefers Apple Silicon MPS local SentenceTransformer.
        Falls back to Gemini text-embedding-004 API if local transformer loading fails.
        """
        try:
            embedder = self._get_local_embedder()
            embedding = embedder.encode(text, normalize_embeddings=True)
            return embedding.tolist()
        except Exception as e:
            logger.warning(f"Local MPS embedding failed ({e}); falling back to Gemini text-embedding-004.")
            return self._embed_with_gemini(text)

    def _embed_with_gemini(self, text: str) -> List[float]:
        """Calls Gemini text-embedding-004 via REST API."""
        if not self.gemini_api_key:
            raise ValueError("GEMINI_API_KEY required for Gemini embedding fallback.")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key={self.gemini_api_key}"
        payload = {
            "model": "models/text-embedding-004",
            "content": {"parts": [{"text": text[:2000]}]},
            "outputDimensionality": 384,
        }

        with httpx.Client(timeout=20.0) as client:
            resp = client.post(url, json=payload)
            if resp.status_code != 200:
                raise RuntimeError(f"Gemini embedding API error ({resp.status_code}): {resp.text}")
            data = resp.json()
            return data["embedding"]["values"]

    def extract_textbook_chunks(
        self,
        pdf_path: str,
        book_title: Optional[str] = None,
        chunk_size: int = 650,
        chunk_overlap: int = 100,
    ) -> List[Dict[str, Any]]:
        """
        Extracts structured text chunks from a native PDF without OCR token consumption.
        Parses page-by-page text, preserving book_title, page_number, and detected headings.
        """
        path = Path(pdf_path)
        if not path.exists():
            raise FileNotFoundError(f"Textbook PDF not found: {pdf_path}")

        title = book_title or path.stem.replace("_", " ").title()
        doc = fitz.open(str(path))
        chunks = []

        current_chapter = "General Principles"

        for page_idx in range(len(doc)):
            page = doc.load_page(page_idx)
            page_num = page_idx + 1

            # Extract text blocks
            blocks = page.get_text("blocks")
            page_text = ""

            for b in blocks:
                block_text = b[4].strip()
                if not block_text:
                    continue

                # Heuristic: detect chapter headings (e.g., "Chapter 3: Dynamics", "Section 4.1")
                first_line = block_text.split("\n")[0]
                if any(kw in first_line.lower() for kw in ["chapter", "section", "unit", "topic", "part"]):
                    current_chapter = first_line[:80].strip()

                page_text += block_text + "\n\n"

            # Sliding window chunking
            start = 0
            text_len = len(page_text)
            while start < text_len:
                end = min(start + chunk_size, text_len)
                chunk_str = page_text[start:end].strip()

                if len(chunk_str) > 60:  # Ignore tiny artifacts
                    chunk_id = f"tb_{uuid.uuid4().hex[:12]}"
                    chunks.append(
                        {
                            "id": chunk_id,
                            "text": chunk_str,
                            "book_title": title,
                            "page_number": page_num,
                            "chapter": current_chapter,
                        }
                    )
                if end == text_len:
                    break
                start += chunk_size - chunk_overlap

        doc.close()
        logger.info(f"Extracted {len(chunks)} chunks from '{title}' ({len(doc)} pages).")
        return chunks

    def index_textbook_pdf(
        self, pdf_path: str, book_title: Optional[str] = None
    ) -> int:
        """
        Extracts and indexes a textbook PDF into ChromaDB with embeddings.
        Returns total number of chunks indexed.
        """
        chunks = self.extract_textbook_chunks(pdf_path, book_title)
        if not chunks:
            return 0

        ids = []
        documents = []
        embeddings = []
        metadatas = []

        for chunk in chunks:
            emb = self.compute_embedding(chunk["text"])
            ids.append(chunk["id"])
            documents.append(chunk["text"])
            embeddings.append(emb)
            metadatas.append(
                {
                    "book_title": chunk["book_title"],
                    "page_number": chunk["page_number"],
                    "chapter": chunk["chapter"],
                }
            )

        # Batch upsert into ChromaDB
        batch_size = 100
        for i in range(0, len(ids), batch_size):
            self.collection.upsert(
                ids=ids[i : i + batch_size],
                documents=documents[i : i + batch_size],
                embeddings=embeddings[i : i + batch_size],
                metadatas=metadatas[i : i + batch_size],
            )

        logger.info(f"Successfully indexed {len(ids)} chunks for '{book_title or Path(pdf_path).name}' into ChromaDB.")
        return len(ids)

    def retrieve_relevant_excerpts(
        self,
        query_text: str,
        topics: Optional[List[str]] = None,
        top_k: int = 3,
    ) -> List[Dict[str, Any]]:
        """
        Queries ChromaDB for the top_k most relevant textbook excerpts.
        """
        if self.collection.count() == 0:
            return []

        search_query = query_text
        if topics:
            search_query = f"{' '.join(topics)}: {query_text}"

        query_emb = self.compute_embedding(search_query)

        results = self.collection.query(
            query_embeddings=[query_emb],
            n_results=min(top_k, self.collection.count()),
        )

        excerpts = []
        if results and "documents" in results and results["documents"]:
            docs = results["documents"][0]
            metas = results["metadatas"][0] if "metadatas" in results else [{}] * len(docs)
            distances = results["distances"][0] if "distances" in results and results["distances"] else [0.0] * len(docs)

            for doc_text, meta, dist in zip(docs, metas, distances):
                excerpts.append(
                    {
                        "book_title": meta.get("book_title", "Textbook Reference"),
                        "page_number": meta.get("page_number", 1),
                        "chapter": meta.get("chapter", "Core Theory"),
                        "text": doc_text,
                        "similarity_score": round(1.0 - dist, 4) if dist is not None else 1.0,
                    }
                )

        return excerpts
