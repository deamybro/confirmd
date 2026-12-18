import Anthropic from "@anthropic-ai/sdk";

export type AiProviderName = "anthropic" | "gemini";

export type AiCallOptions = {
  systemPrompt: string;
  userText: string;
  image?: {
    mimeType: "image/jpeg" | "image/png" | "image/webp";
    base64Data: string;
  };
  maxTokens?: number;
};

export function detectConfiguredAiProvider(): AiProviderName | null {
  const forced = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (forced === "gemini" && process.env.GEMINI_API_KEY?.trim()) {
    return "gemini";
  }
  if (forced === "anthropic" && process.env.ANTHROPIC_API_KEY?.trim()) {
    return "anthropic";
  }
  if (process.env.ANTHROPIC_API_KEY?.trim()) return "anthropic";
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  return null;
}

export function extractJsonObjectText(raw: string): string {
  const trimmed = raw.trim();
  // Strip optional markdown code fences.
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const unwrapped = fenced?.[1]?.trim() ?? trimmed;
  const start = unwrapped.indexOf("{");
  const end = unwrapped.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return unwrapped.slice(start, end + 1);
  }
  return unwrapped;
}

async function callAnthropic(options: AiCallOptions): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }

  const client = new Anthropic({ apiKey });
  const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-5";

  const content: Anthropic.MessageCreateParamsNonStreaming["messages"][number]["content"] =
    options.image
      ? [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: options.image.mimeType,
              data: options.image.base64Data,
            },
          },
          { type: "text", text: options.userText },
        ]
      : [{ type: "text", text: options.userText }];

  const response = await client.messages.create({
    model,
    max_tokens: options.maxTokens ?? 1024,
    system: options.systemPrompt,
    messages: [{ role: "user", content }],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  if (!textBlock || textBlock.type !== "text") {
    throw new Error("AI response did not contain text.");
  }
  return textBlock.text;
}

async function callGemini(options: AiCallOptions): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const parts: Array<Record<string, unknown>> = [{ text: options.userText }];
  if (options.image) {
    parts.unshift({
      inline_data: {
        mime_type: options.image.mimeType,
        data: options.image.base64Data,
      },
    });
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: options.systemPrompt }],
      },
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0,
        maxOutputTokens: options.maxTokens ?? 1024,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API returned HTTP ${res.status}.`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Gemini response did not contain text.");
  }
  return text;
}

/**
 * Calls the configured AI provider (Claude primary per spec; optional Gemini REST
 * fallback when only GEMINI_API_KEY is set) and retries once on failure or invalid JSON.
 * Never logs user chat text, bank alerts, or screenshot bytes.
 */
export async function callAiJsonWithRetry<T>(params: {
  options: AiCallOptions;
  parseAndValidate: (parsedJson: unknown) => T;
}): Promise<{ data: T; provider: AiProviderName }> {
  const provider = detectConfiguredAiProvider();
  if (!provider) {
    throw new Error(
      "No AI API key configured. Set ANTHROPIC_API_KEY (or GEMINI_API_KEY) in .env.local, or use manual entry.",
    );
  }

  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const rawText =
        provider === "anthropic"
          ? await callAnthropic(params.options)
          : await callGemini(params.options);
      const jsonText = extractJsonObjectText(rawText);
      const parsedJson = JSON.parse(jsonText) as unknown;
      const validated = params.parseAndValidate(parsedJson);
      return { data: validated, provider };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("AI extraction failed after retrying once.");
}
