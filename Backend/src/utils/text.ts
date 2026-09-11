export const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being", "of", "in", "on",
  "at", "to", "for", "and", "or", "but", "with", "about", "as", "by", "from", "that",
  "this", "these", "those", "it", "its", "what", "who", "whom", "which", "when", "where",
  "why", "how", "do", "does", "did", "can", "could", "should", "would", "will", "shall",
  "may", "might", "i", "you", "he", "she", "they", "we", "them", "his", "her", "their",
  "our", "your", "my", "me", "him",
]);

export function extractTerms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

/** Jaccard overlap between two texts' significant-term sets, used to detect near-duplicate passages. */
export function textSimilarity(a: string, b: string): number {
  const setA = new Set(extractTerms(a));
  const setB = new Set(extractTerms(b));
  if (!setA.size || !setB.size) return 0;
  let intersection = 0;
  for (const t of setA) if (setB.has(t)) intersection++;
  const union = setA.size + setB.size - intersection;
  return union ? intersection / union : 0;
}
