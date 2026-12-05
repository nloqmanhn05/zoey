/**
 * Pure-JavaScript TF-IDF + Cosine Similarity recommender for university electives.
 * Works natively in both browser (<script defer>) and Node.js test environments.
 */
(function (root) {
  class ElectiveMLEngine {
    constructor() {
      this.stopWords = new Set([
        "i", "me", "my", "is", "are", "the", "and", "or", "to", "for", "with",
        "in", "on", "of", "a", "an", "what", "which", "how",
        "course", "courses", "elective", "electives", "subject", "subjects",
        "suitable", "want", "like", "learn", "take", "study"
      ]);
      this.idf = {};
      this.courseVectors = [];
    }

    /**
     * Lowercase, strip punctuation (preserving alphanumeric & hyphens), and remove stop words.
     */
    tokenize(text) {
      return String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((word) => word.length > 1 && !this.stopWords.has(word));
    }

    /**
     * Apply domain feature boosting: tags 3x, title 2x, description 1x.
     */
    buildWeightedTokens(course) {
      const titleTokens = this.tokenize(course.title || "");
      const tagTokens = this.tokenize((course.tags || []).join(" "));
      const descTokens = this.tokenize(course.description || "");

      return [
        ...tagTokens, ...tagTokens, ...tagTokens,
        ...titleTokens, ...titleTokens,
        ...descTokens
      ];
    }

    /**
     * Fit smoothed IDF weights and TF-IDF vectors on eligible courses only.
     */
    fit(eligibleCourses) {
      this.idf = {};
      this.courseVectors = [];

      const N = eligibleCourses.length;
      if (N === 0) return;

      const docFreq = {};
      const courseTokenLists = eligibleCourses.map((course) => {
        const tokens = this.buildWeightedTokens(course);
        const uniqueTerms = new Set(tokens);
        for (const term of uniqueTerms) {
          docFreq[term] = (docFreq[term] || 0) + 1;
        }
        return tokens;
      });

      for (const [term, df] of Object.entries(docFreq)) {
        this.idf[term] = Math.log((N + 1) / (df + 1)) + 1;
      }

      this.courseVectors = eligibleCourses.map((course, idx) => ({
        course,
        vector: this.computeTfIdfVector(courseTokenLists[idx])
      }));
    }

    /**
     * Compute sparse TF-IDF vector for a token list.
     */
    computeTfIdfVector(tokens) {
      const vector = {};
      if (!tokens || tokens.length === 0) return vector;

      const counts = {};
      for (const token of tokens) {
        counts[token] = (counts[token] || 0) + 1;
      }

      const total = tokens.length;
      for (const [token, count] of Object.entries(counts)) {
        if (Object.hasOwn(this.idf, token)) {
          vector[token] = (count / total) * this.idf[token];
        }
      }
      return vector;
    }

    /**
     * Compute cosine similarity between two sparse vector objects.
     */
    cosineSimilarity(vecA, vecB) {
      let dotProduct = 0;
      let normA = 0;
      let normB = 0;

      for (const valA of Object.values(vecA)) {
        normA += valA * valA;
      }
      for (const valB of Object.values(vecB)) {
        normB += valB * valB;
      }

      if (normA === 0 || normB === 0) return 0;

      for (const [term, valA] of Object.entries(vecA)) {
        if (Object.hasOwn(vecB, term)) {
          dotProduct += valA * vecB[term];
        }
      }

      return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
    }

    /**
     * Hard-filter by studentProgram, then rank eligible electives with TF-IDF + Cosine Similarity.
     */
    recommend(allElectives, studentProgram, userQuery, topK = 3) {
      if (!studentProgram) return [];

      // Step A: Hard Rule Filter
      const targetProgram = String(studentProgram).toLowerCase();
      const eligibleCourses = (allElectives || []).filter(
        (e) => String(e.allowedProgram || "").toLowerCase() === targetProgram
      );
      if (eligibleCourses.length === 0) return [];

      // Step B: Fit TF-IDF on eligible courses only
      this.fit(eligibleCourses);

      // Step C: Score & Rank
      const queryTokens = this.tokenize(userQuery);
      if (queryTokens.length === 0) return [];

      const queryVector = this.computeTfIdfVector(queryTokens);
      const scored = [];

      for (const { course, vector } of this.courseVectors) {
        const score = this.cosineSimilarity(queryVector, vector);
        if (score > 0.05) {
          const matchedKeywords = [...new Set(queryTokens.filter((t) => vector[t] > 0))];
          scored.push({
            ...course,
            score,
            matchPercent: Math.round(score * 100),
            matchedKeywords
          });
        }
      }

      // Step D: Sort descending & slice to topK
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, topK);
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { ElectiveMLEngine };
  }
  if (root) {
    root.ElectiveMLEngine = ElectiveMLEngine;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
