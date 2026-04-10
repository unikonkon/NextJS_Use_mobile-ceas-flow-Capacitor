import { GoogleGenerativeAI } from "@google/generative-ai";
import { createFinancialAnalysisPrompt } from "./prompts/financialAnalysisPrompt";
import { createStructuredFinancialPrompt } from "./prompts/financialAnalysisPromptStructured";

const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_GENERATIVE_AI_API_KEY || "";
const AI_DAILY_LIMIT = Math.max(
  1,
  parseInt(process.env.NEXT_PUBLIC_AI_DAILY_LIMIT ?? "4", 10) || 4
);

export type PromptType = "structured" | "full";

const promptBuilders: Record<PromptType, (data: string) => string> = {
  structured: createStructuredFinancialPrompt,
  full: createFinancialAnalysisPrompt,
};

// --- Client-side rate limiting via localStorage ---

const RATE_LIMIT_KEY = "ai_rate_limit";

interface RateLimitEntry {
  date: string;
  count: number;
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getRateLimitEntry(): RateLimitEntry {
  try {
    const raw = localStorage.getItem(RATE_LIMIT_KEY);
    if (raw) {
      const entry = JSON.parse(raw) as RateLimitEntry;
      if (entry.date === getTodayKey()) return entry;
    }
  } catch {
    // ignore
  }
  return { date: getTodayKey(), count: 0 };
}

function incrementRateLimit(): number {
  const entry = getRateLimitEntry();
  entry.count += 1;
  localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(entry));
  return AI_DAILY_LIMIT - entry.count;
}

export function getRemainingToday(): number {
  const entry = getRateLimitEntry();
  return Math.max(0, AI_DAILY_LIMIT - entry.count);
}

export function getAiDailyLimit(): number {
  return AI_DAILY_LIMIT;
}

// --- AI Analysis ---

export interface AiClientResponse {
  type: PromptType | "text";
  data: unknown;
  remaining: number;
}

export async function analyzeFinancial(
  financialData: string,
  promptType: PromptType
): Promise<AiClientResponse> {
  if (!API_KEY) {
    throw new Error("API key not configured");
  }

  const entry = getRateLimitEntry();
  if (entry.count >= AI_DAILY_LIMIT) {
    throw new Error("ถึงจำนวนครั้งสูงสุดต่อวันแล้ว กรุณาลองใหม่พรุ่งนี้");
  }

  const buildPrompt = promptBuilders[promptType];
  const prompt = buildPrompt(financialData);

  const genAI = new GoogleGenerativeAI(API_KEY);
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });

  const result = await model.generateContent(prompt);
  const text = result.response.text();

  const remaining = incrementRateLimit();

  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return { type: promptType, data: parsed, remaining };
    }
  } catch {
    // JSON parse failed, return as text
  }

  return { type: "text", data: text, remaining };
}
