// Lokasi: src/adapters/aiBoundaryAdapter.js
// Implementasi Law 3: Keep external systems behind a boundary & Law 2: Name things by meaning
// Mengisolasi respons provider AI (OpenRouter, Gemini, Groq, Ollama) ke dalam domain model yang seragam.

"use strict";

const { ValidationError } = require("../errors/DomainError");

const PAIRED_THINK_RE = /<(think|thought|thinking)\b[^>]*>[\s\S]*?<\/\1>/gi;
const UNCLOSED_THINK_RE = /<(think|thought|thinking)\b[^>]*>[\s\S]*$/gi;

/**
 * Hapus blok reasoning/thought inline dari teks keluaran AI (berpasangan maupun terpotong).
 * @param {string} text
 * @returns {string}
 */
function stripThinkingArtifacts(text) {
  if (typeof text !== "string" || text.length === 0) return "";
  return text
    .replace(PAIRED_THINK_RE, "")
    .replace(UNCLOSED_THINK_RE, "")
    .trim();
}

function extractInlineThinking(text) {
  if (typeof text !== "string" || text.length === 0) return null;
  const matches = [];
  const paired = /<(think|thought|thinking)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = paired.exec(text)) !== null) {
    if (m[2] && m[2].trim()) matches.push(m[2].trim());
  }
  if (matches.length === 0) {
    const unclosed = /<(think|thought|thinking)\b[^>]*>([\s\S]*)$/i.exec(text);
    if (unclosed && unclosed[2] && unclosed[2].trim()) {
      matches.push(unclosed[2].trim());
    }
  }
  return matches.length > 0 ? matches.join("\n") : null;
}

/**
 * Menormalisasi respons mentah dari berbagai AI provider ke domain model AI
 * @param {string} provider Nama provider ('openrouter' | 'gemini' | 'groq' | 'ollama')
 * @param {any} rawResponse Objek balasan dari SDK eksternal
 * @returns {{
 *   provider: string,
 *   content: string,
 *   reasoning: string|null,
 *   toolCalls: Array<{ name: string, args: Record<string, any> }>,
 *   finishReason: string,
 *   tokenUsage: { promptTokens: number, completionTokens: number, totalTokens: number }
 * }}
 */
function normalizeAiResponse(provider, rawResponse) {
  if (!rawResponse || typeof rawResponse !== "object") {
    throw new ValidationError("Payload AI eksternal tidak valid.", {
      provider,
      rawResponse,
    });
  }

  let content = "";
  let reasoning = null;
  const thoughtParts = [];
  const toolCalls = [];
  let finishReason = "STOP";
  let promptTokens = 0;
  let completionTokens = 0;

  const normalizedProvider = String(provider || "unknown").toLowerCase();

  switch (normalizedProvider) {
    case "gemini": {
      // Gemini API (@google/genai atau @google/generative-ai)
      const candidate = rawResponse.candidates?.[0];
      if (candidate) {
        finishReason = candidate.finishReason || "STOP";
        const parts = candidate.content?.parts || [];
        for (const part of parts) {
          if (part && typeof part.text === "string") {
            if (part.thought === true) {
              if (part.text.trim()) thoughtParts.push(part.text.trim());
            } else {
              content += part.text;
            }
          }
          if (part?.functionCall) {
            toolCalls.push({
              name: part.functionCall.name,
              args: part.functionCall.args || {},
            });
          }
        }
        if (thoughtParts.length > 0) {
          reasoning = thoughtParts.join("\n");
        }
      }
      if (rawResponse.usageMetadata) {
        promptTokens = rawResponse.usageMetadata.promptTokenCount || 0;
        completionTokens = rawResponse.usageMetadata.candidatesTokenCount || 0;
      }
      break;
    }

    case "groq":
    case "openai":
    case "openrouter": {
      // OpenAI / Groq SDK format
      const choice = rawResponse.choices?.[0];
      if (choice) {
        finishReason = choice.finish_reason || "STOP";
        if (typeof choice.message?.content === "string") {
          content = choice.message.content;
        }
        if (typeof choice.message?.reasoning_content === "string") {
          reasoning = choice.message.reasoning_content;
        } else if (typeof choice.message?.reasoning === "string") {
          reasoning = choice.message.reasoning;
        }
        if (Array.isArray(choice.message?.tool_calls)) {
          for (const call of choice.message.tool_calls) {
            let parsedArgs = {};
            try {
              parsedArgs =
                typeof call.function?.arguments === "string"
                  ? JSON.parse(call.function.arguments)
                  : call.function?.arguments || {};
            } catch {
              parsedArgs = {};
            }
            toolCalls.push({
              name: call.function?.name || "unknown_tool",
              args: parsedArgs,
            });
          }
        }
      }
      if (rawResponse.usage) {
        promptTokens = rawResponse.usage.prompt_tokens || 0;
        completionTokens = rawResponse.usage.completion_tokens || 0;
      }
      break;
    }

    default: {
      // Fallback generik
      if (typeof rawResponse.text === "string") {
        content = rawResponse.text;
      } else if (typeof rawResponse.content === "string") {
        content = rawResponse.content;
      } else if (typeof rawResponse.message === "string") {
        content = rawResponse.message;
      }
      break;
    }
  }

  if (!reasoning) {
    reasoning = extractInlineThinking(content);
  }
  content = stripThinkingArtifacts(content);

  return Object.freeze({
    provider: normalizedProvider,
    content,
    reasoning,
    toolCalls: Object.freeze(toolCalls),
    finishReason,
    tokenUsage: Object.freeze({
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    }),
  });
}

module.exports = {
  normalizeAiResponse,
  stripThinkingArtifacts,
};
