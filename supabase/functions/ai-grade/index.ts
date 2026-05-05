// supabase/functions/ai-grade/index.ts
// Deploy: supabase functions deploy ai-grade
// This keeps the Anthropic API key server-side only

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const { action, payload } = await req.json();
    let result;

    switch (action) {
      case "grade_essay":
        result = await gradeEssay(payload);
        break;
      case "generate_questions":
        result = await generateQuestions(payload);
        break;
      case "extract_questions":
        result = await extractQuestions(payload);
        break;
      case "auto_mark_all":
        result = await autoMarkAll(payload);
        break;
      default:
        throw new Error("Unknown action: " + action);
    }

    return new Response(JSON.stringify({ success: true, data: result }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 400,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});

async function callClaude(system: string, user: string, maxTokens = 2000): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });
  const data = await res.json();
  return data.content?.[0]?.text ?? "";
}

async function gradeEssay({ question, sampleAnswer, studentAnswer, maxPoints }: any) {
  const system = `You are a strict but fair exam grader. Return JSON only:
{"score": number, "feedback": "string", "reasoning": "string"}
Score must be 0-${maxPoints}. No markdown, no extra text.`;
  const user = `Question: ${question}
Expected: ${sampleAnswer}
Student answer: ${studentAnswer}
Max points: ${maxPoints}`;
  const raw = await callClaude(system, user);
  return JSON.parse(raw.replace(/```json|```/g, "").trim());
}

async function generateQuestions({ subject, objectives, counts, difficulty }: any) {
  const system = `You are an expert exam creator. Return a JSON array of questions ONLY.
No markdown. Each object: {type:"mcq"|"short_answer"|"essay", text, options:array|null, correct_answer, points, explanation}`;
  const user = `Subject: ${subject}
Objectives: ${objectives}
Difficulty: ${difficulty || "medium"}
Generate: ${counts.mcq} MCQ (2pts each), ${counts.short} Short Answer (5pts each), ${counts.essay} Essay (10pts each)`;
  const raw = await callClaude(system, user, 4000);
  return JSON.parse(raw.replace(/```json|```/g, "").trim());
}

async function extractQuestions({ text }: any) {
  const system = `Extract exam questions from raw text. Return JSON array only.
Each: {type:"mcq"|"short_answer"|"essay", text, options:array|null, correct_answer, points}`;
  const raw = await callClaude(system, `Extract all questions:\n${text}`, 3000);
  return JSON.parse(raw.replace(/```json|```/g, "").trim());
}

async function autoMarkAll({ questions, answers }: any) {
  const results: any = {};
  for (const q of questions) {
    if (q.type !== "essay") continue;
    const ans = answers[q.id] || "";
    if (!ans) { results[q.id] = { score: 0, feedback: "No answer provided." }; continue; }
    results[q.id] = await gradeEssay({ question: q.text, sampleAnswer: q.sample_answer || "", studentAnswer: ans, maxPoints: q.points });
  }
  return results;
}
