import os
import math
import asyncio
import json
from typing import Tuple, Dict

try:
    from transformers import pipeline
    _HAS_TRANSFORMERS = True
except Exception:
    _HAS_TRANSFORMERS = False

STOPWORDS = set([
    'the','is','in','and','to','of','a','that','it','on','for','as','with','are','was','but','be','this','by'
])


class AIVerifier:
    """Lightweight, pluggable AI authorship verifier.

    Behavior:
    - If `HF_AI_MODEL` env var is set and `transformers` is available, will attempt
      to use the model as a text-classification pipeline. The model should return
      probability-like scores or labels that can be mapped to an `ai_score`.
    - Otherwise falls back to a fast heuristic (pure Python) suitable for low-latency
      deployments and demo use.
    """

    def __init__(self):
        self.hf_model_name = os.getenv("HF_AI_MODEL")
        self.hf_pipe = None
        if _HAS_TRANSFORMERS and self.hf_model_name:
            try:
                self.hf_pipe = pipeline("text-classification", model=self.hf_model_name)
            except Exception:
                self.hf_pipe = None

    async def score_text(self, text: str) -> Tuple[float, Dict]:
        """Return (ai_score, details).

        ai_score is 0.0..1.0 where 1.0 is most-likely-AI.
        details is a dict with explanation items.
        """
        text = (text or "").strip()
        if not text:
            return 0.0, {"reason": "empty_text"}

        if self.hf_pipe:
            try:
                # transformers pipeline is synchronous; run in threadpool
                loop = asyncio.get_event_loop()
                result = await loop.run_in_executor(None, lambda: self.hf_pipe(text[:10000]))
                # result can be list like [{'label': 'AI', 'score': 0.87}] or similar
                if isinstance(result, list) and result:
                    top = result[0]
                    label = top.get("label", "")
                    score = float(top.get("score", 0.0))
                    # Map label heuristically
                    if label.lower().startswith("ai") or label.lower().startswith("gpt") or "generated" in label.lower():
                        ai_score = score
                    else:
                        ai_score = 1.0 - score
                    return max(0.0, min(1.0, ai_score)), {"provider": "hf", "raw": top}
            except Exception:
                pass

        # --- Fallback heuristic ---
        words = [w for w in text.split() if w]
        n = len(words)
        avg_word_len = sum(len(w) for w in words) / max(1, n)
        sentences = [s for s in text.replace('?', '.').split('.') if s.strip()]
        avg_sent_len = sum(len(s.split()) for s in sentences) / max(1, len(sentences))
        stopword_frac = sum(1 for w in words if w.lower() in STOPWORDS) / max(1, n)

        # Heuristic signals
        long_words_frac = sum(1 for w in words if len(w) > 12) / max(1, n)
        repeated_phrases = 1.0 if any(text.count(p) > 3 for p in ["in conclusion", "as a result", "furthermore"]) else 0.0

        # Compose score: higher avg_sentence_len and lower stopword_frac often indicates human write,
        # but these heuristics are noisy — combine into 0..1 score where larger -> likely AI
        score = 0.0
        # very short answers are tricky: treat as human by default
        if n < 8:
            score = 0.05
        else:
            # base on avg_word_len and stopword fraction and long_words
            score += 0.35 * (1.0 - min(avg_word_len / 7.0, 1.0))
            score += 0.25 * min(max(stopword_frac, 0.0), 1.0)
            score += 0.20 * min(long_words_frac * 2.0, 1.0)
            score += 0.20 * repeated_phrases

        score = max(0.0, min(1.0, score))
        details = {
            "provider": "heuristic",
            "n_words": n,
            "avg_word_len": round(avg_word_len, 2),
            "avg_sentence_len": round(avg_sent_len, 2),
            "stopword_frac": round(stopword_frac, 3),
            "long_words_frac": round(long_words_frac, 3),
        }
        return score, details


__all__ = ["AIVerifier"]
