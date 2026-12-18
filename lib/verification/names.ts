const TITLES = new Set([
  "mr",
  "mrs",
  "ms",
  "miss",
  "dr",
  "prof",
  "chief",
  "engr",
  "barr",
  "alhaji",
  "alh",
  "hajiya",
  "mallam",
  "pastor",
  "rev",
  "sir",
  "madam",
  "prince",
  "princess",
]);

export function normalizeNameTokens(raw: string): string[] {
  const cleaned = raw
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[-_.,/\\]+/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return [];
  const tokens = cleaned.split(" ").filter(Boolean);
  const filtered = tokens.filter((token) => !TITLES.has(token));
  return filtered.length > 0 ? filtered : tokens;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    const charA = a[i - 1];
    for (let j = 1; j <= b.length; j += 1) {
      const charB = b[j - 1];
      const cost = charA === charB ? 0 : 1;
      const deletion = (prev[j] ?? i) + 1;
      const insertion = (curr[j - 1] ?? j) + 1;
      const substitution = (prev[j - 1] ?? 0) + cost;
      curr[j] = Math.min(deletion, insertion, substitution);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j] ?? 0;
    }
  }

  return prev[b.length] ?? Math.max(a.length, b.length);
}

function tokenSimilarity(a: string, b: string): { score: number; initialMatch: boolean } {
  if (a === b) return { score: 1, initialMatch: false };

  // Handle single-letter initials: "c" matches "chinedu", NOT "david".
  if (a.length === 1 && b.length > 1) {
    return b.startsWith(a)
      ? { score: 0.9, initialMatch: true }
      : { score: 0, initialMatch: false };
  }
  if (b.length === 1 && a.length > 1) {
    return a.startsWith(b)
      ? { score: 0.9, initialMatch: true }
      : { score: 0, initialMatch: false };
  }
  if (a.length === 1 && b.length === 1) {
    return { score: 0, initialMatch: false };
  }

  // Tolerate minor OCR/typing errors proportional to token length.
  const maxLen = Math.max(a.length, b.length);
  const dist = levenshtein(a, b);
  if (maxLen >= 4 && dist <= 1) {
    return { score: 1 - dist / maxLen, initialMatch: false };
  }
  if (maxLen >= 7 && dist <= 2) {
    return { score: 1 - dist / maxLen, initialMatch: false };
  }

  return { score: 0, initialMatch: false };
}

export type NameComparisonResult = {
  status: "match" | "partial" | "mismatch" | "unavailable";
  score: number | null;
  message: string;
};

/**
 * Deterministic, order-insensitive, initial-aware sender name comparison.
 * Never returns "match" solely from a single shared initial letter.
 */
export function compareSenderNames(
  alertName: string | null | undefined,
  screenshotName: string | null | undefined,
): NameComparisonResult {
  if (!alertName?.trim() || !screenshotName?.trim()) {
    return {
      status: "unavailable",
      score: null,
      message: "Sender name missing on alert or screenshot; skipped name comparison.",
    };
  }

  const tokensA = normalizeNameTokens(alertName);
  const tokensB = normalizeNameTokens(screenshotName);

  if (tokensA.length === 0 || tokensB.length === 0) {
    return {
      status: "unavailable",
      score: null,
      message: "Sender name could not be normalized for comparison.",
    };
  }

  const [shorter, longer] =
    tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];

  // Greedy best bipartite matching from shorter token list into longer token list.
  const usedLonger = new Set<number>();
  let totalScore = 0;
  let fullTokenMatches = 0;
  let matchedCount = 0;

  for (const sToken of shorter) {
    let bestIdx = -1;
    let bestScore = 0;
    let bestIsInitial = false;

    for (let j = 0; j < longer.length; j += 1) {
      if (usedLonger.has(j)) continue;
      const lToken = longer[j];
      if (!lToken) continue;
      const { score, initialMatch } = tokenSimilarity(sToken, lToken);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = j;
        bestIsInitial = initialMatch;
      }
    }

    if (bestIdx >= 0 && bestScore > 0) {
      usedLonger.add(bestIdx);
      totalScore += bestScore;
      matchedCount += 1;
      if (!bestIsInitial && sToken.length >= 2) {
        fullTokenMatches += 1;
      }
    }
  }

  const recallShorter = totalScore / shorter.length;
  const f1Score =
    totalScore === 0 ? 0 : (2 * totalScore) / (shorter.length + longer.length);
  const roundedScore = Math.round(recallShorter * 100) / 100;

  // Require at least one full (non-initial) token match to confirm a match/partial.
  if (fullTokenMatches === 0) {
    return {
      status: "mismatch",
      score: 0,
      message: `Sender name mismatch: alert shows "${alertName}" while screenshot shows "${screenshotName}".`,
    };
  }

  // Exact/reordered/initial match across the shorter name (e.g. "C. Okafor" vs "Chinedu Okafor",
  // or "Chinedu Okafor" vs "Chinedu Emeka Okafor").
  if (
    matchedCount === shorter.length &&
    recallShorter >= 0.8 &&
    (shorter.length >= 2 || longer.length === 1)
  ) {
    return {
      status: "match",
      score: roundedScore,
      message: `Sender names match ("${alertName}" vs "${screenshotName}").`,
    };
  }

  // Single-word name matching a longer name or partial multi-word overlap.
  if (f1Score >= 0.45 || (fullTokenMatches >= 1 && shorter.length === 1)) {
    return {
      status: "partial",
      score: Math.round(Math.max(f1Score, recallShorter * 0.7) * 100) / 100,
      message: `Sender names partially overlap ("${alertName}" vs "${screenshotName}"); verify sender manually.`,
    };
  }

  return {
    status: "mismatch",
    score: Math.round(f1Score * 100) / 100,
    message: `Sender name mismatch: alert shows "${alertName}" while screenshot shows "${screenshotName}".`,
  };
}
