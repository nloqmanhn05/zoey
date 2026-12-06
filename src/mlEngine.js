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
        "suitable", "want", "like", "learn", "take", "study",
        // Filler words that otherwise match random tags in everyday sentences
        "something", "anything", "everything", "thing", "things", "stuff",
        "maybe", "good", "great", "interested", "interest", "really", "very",
        "know", "about", "into", "can", "could", "would", "should", "will",
        "do", "does", "did", "get", "got", "make", "need", "from", "at", "by",
        "as", "up", "you", "your", "we", "they", "it", "its", "be", "am", "im",
        "this", "that", "so", "if", "but", "not", "no", "just", "some", "any",
        "also", "one", "own", "then", "when", "than", "there", "here", "be"
      ]);

      // Everyday word -> course vocabulary. Applied to the QUERY only.
      const synonymSource = {
        steal: ["theft", "hack", "crime"], stolen: ["theft", "hack", "crime"],
        thief: ["hack", "crime"], crime: ["forensics", "investigation"],
        police: ["forensics", "evidence"], spy: ["security", "privacy"],
        private: ["encryption", "privacy"], privacy: ["encryption"],
        secret: ["encryption", "cryptography"], code: ["programming"],
        coding: ["programming"], coder: ["programming"],
        website: ["web", "frontend"], webpage: ["web", "frontend"],
        site: ["web", "frontend"], browser: ["web", "frontend"],
        game: ["gaming", "unity"], video: ["gaming"],
        chatgpt: ["chatbot", "llm", "nlp"], gpt: ["chatbot", "llm", "nlp"],
        siri: ["voice", "assistant", "nlp"], alexa: ["voice", "assistant", "nlp"],
        translate: ["translation", "nlp"], language: ["nlp", "text"],
        picture: ["image", "vision"], photo: ["image", "vision"],
        camera: ["image", "vision"], face: ["vision", "recognition"],
        robot: ["robotics", "autonomous"], drone: ["autonomous", "robotics"],
        predict: ["prediction", "machine", "learning"],
        guess: ["prediction", "machine", "learning"],
        recommend: ["prediction", "machine", "learning"],
        spreadsheet: ["data", "analytics"], excel: ["data", "analytics"],
        chart: ["data", "visualization"], graph: ["data", "visualization"],
        statistic: ["data", "analytics"], number: ["data", "analytics"],
        virus: ["malware"], trojan: ["malware"], worm: ["malware"],
        wifi: ["network"], internet: ["network"], router: ["network"],
        password: ["authentication", "security"], phishing: ["social", "engineering"],
        hacker: ["hack", "security"], attack: ["incident", "security"],
        cloud: ["devops", "deployment"], server: ["devops", "deployment"],
        online: ["web", "deployment"], deploy: ["devops", "deployment"],
        iphone: ["mobile", "ios"], android: ["mobile"], phone: ["mobile"],
        app: ["mobile", "application"], shop: ["web", "ecommerce"],
        store: ["web", "ecommerce"], business: ["web", "enterprise"],
        bank: ["enterprise", "architecture"], design: ["architecture", "ux"]
      };
      this.synonyms = {};
      for (const [key, values] of Object.entries(synonymSource)) {
        this.synonyms[this.stem(key)] = values.map((v) => this.stem(v));
      }

      this.idf = {};
      this.courseVectors = [];
    }

    /**
     * Light suffix stemmer so "hacked", "hackers" and "hacking" all become "hack".
     * Applied identically to course text and to the query.
     */
    stem(word) {
      if (word.length <= 3 || /[^a-z]/.test(word)) return word;
      const hasVowel = (s) => /[aeiouy]/.test(s);
      const undouble = (s) => (/([bgmnprt])\1$/.test(s) ? s.slice(0, -1) : s);
      let w = word;

      // 1. plurals
      if (w.endsWith("ies") && w.length > 4) w = w.slice(0, -3) + "y";
      else if (w.endsWith("es") && w.length >= 5) w = w.slice(0, -2);
      else if (w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);

      // 2. verb / noun endings
      if (w.endsWith("ing") && w.length >= 6 && hasVowel(w.slice(0, -3))) {
        w = undouble(w.slice(0, -3));
      } else if (w.endsWith("ed") && !w.endsWith("eed") && w.length >= 5 && hasVowel(w.slice(0, -2))) {
        w = undouble(w.slice(0, -2));
      } else if (w.endsWith("er") && w.length >= 6) {
        w = w.slice(0, -2);
      } else if (w.endsWith("tion") && w.length >= 7) {
        w = w.slice(0, -3);
      } else if (w.endsWith("ment") && w.length >= 8) {
        w = w.slice(0, -4);
      }

      // 3. trailing "e" so "code" and "coding" meet at "cod"
      if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
      return w;
    }

    /**
     * Lowercase, strip punctuation (preserving alphanumeric & hyphens), and remove stop words.
     * Returns raw (unstemmed) tokens; stemming happens in stemTokens().
     */
    tokenize(text) {
      return String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((word) => word.length > 1 && !this.stopWords.has(word));
    }

    stemTokens(tokens) {
      return tokens.map((t) => this.stem(t));
    }

    /**
     * Tokenize + stem a user query, then add synonym words for everyday terms.
     */
    buildQueryTokens(text) {
      const stemmed = this.stemTokens(this.tokenize(text));
      const expanded = [...stemmed];
      for (const t of stemmed) {
        if (Object.hasOwn(this.synonyms, t)) expanded.push(...this.synonyms[t]);
      }
      return { stemmed, expanded };
    }

    /**
     * Apply domain feature boosting: tags 3x, title 2x, description 1x.
     */
    buildWeightedTokens(course) {
      const titleTokens = this.stemTokens(this.tokenize(course.title || ""));
      const tagTokens = this.stemTokens(this.tokenize((course.tags || []).join(" ")));
      const descTokens = this.stemTokens(this.tokenize(course.description || ""));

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
      const { stemmed: queryTokens, expanded } = this.buildQueryTokens(userQuery);
      if (queryTokens.length === 0) return [];

      const rawQueryTokens = this.tokenize(userQuery);
      const queryVector = this.computeTfIdfVector(expanded);
      const scored = [];

      for (const { course, vector } of this.courseVectors) {
        const score = this.cosineSimilarity(queryVector, vector);
        if (score > 0.05) {
          const matchedKeywords = [...new Set(rawQueryTokens.filter((t) => vector[this.stem(t)] > 0))];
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
