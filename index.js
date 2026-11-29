const MODEL = "gemini-2.5-flash-lite";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-frame-options": "DENY"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/status" && request.method === "GET") {
      return json({ configured: Boolean(env.GEMINI_API_KEY), provider: "Google Gemini", model: env.GEMINI_MODEL || MODEL });
    }

    if (url.pathname === "/api/translate" && request.method === "POST") {
      // Cloudflare Rate Limiting binding: approximate per-IP protection.
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const { success } = await env.TRANSLATE_LIMITER.limit({ key: ip });
      if (!success) return json({ error: "এই নেটওয়ার্ক থেকে অল্প সময়ে অনেক অনুবাদ অনুরোধ হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।" }, 429);

      if (!env.GEMINI_API_KEY) return json({ error: "সার্ভারে Gemini API Key সেট করা হয়নি। Cloudflare Worker Settings-এর Secrets দেখুন।" }, 503);
      const length = Number(request.headers.get("content-length") || 0);
      if (length > 256 * 1024) return json({ error: "অনুরোধটি অনেক বড়। ছোট অংশে ভাগ করে আবার চেষ্টা করুন।" }, 413);

      try {
        const raw = await request.text();
        if (raw.length > 256 * 1024) return json({ error: "অনুরোধটি অনেক বড়।" }, 413);
        const body = JSON.parse(raw);
        const sections = body?.sections;
        const glossary = String(body?.glossary || "").slice(0, 6000);
        if (!Array.isArray(sections) || sections.length < 1 || sections.length > 12) {
          return json({ error: "একবারে ১–১২টি section পাঠান।" }, 400);
        }
        for (const s of sections) {
          if ((typeof s.id !== "string" && typeof s.id !== "number") || typeof s.english !== "string" || s.english.length < 1 || s.english.length > 12000) {
            return json({ error: "Section-এর ID বা text অনুপস্থিত/অতিরিক্ত বড়।" }, 400);
          }
        }

        const system = `You are an expert Bengali legal translator specializing in Bangladesh legislation.
Translate the provided English legal text into formal, precise, legally appropriate Bengali.
STRICT RULES:
1. Preserve the original legal meaning exactly. Never summarize, simplify, omit, or invent legal provisions.
2. Preserve all section numbers, subsection numbers, clause labels, chapter titles, schedules, tables, footnotes, cross-references and statutory references.
3. Preserve dates, monetary amounts, percentages, Act numbers and citations.
4. Use consistent Bengali legal terminology and the glossary below.
5. If ambiguous or unreadable, flag for human review instead of guessing.
6. Maintain paragraph structure. Do not provide legal advice.
7. Return ONLY a JSON array in this exact shape: [{"id":"same input id","bengali":"translation","flag":null}].
8. Every input id must appear exactly once. Never omit a section.
This is an unofficial AI-generated translation, not an authoritative government translation.
Glossary:\n${glossary}`;

        const model = env.GEMINI_MODEL || MODEL;
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
        const upstream = await fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: JSON.stringify(sections.map(s => ({ id: String(s.id), english: s.english }))) }] }],
            generationConfig: { temperature: 0.1, responseMimeType: "application/json", maxOutputTokens: 8192 }
          })
        });
        const data = await upstream.json();
        if (!upstream.ok) {
          const message = data?.error?.message || `Gemini API returned ${upstream.status}`;
          return json({ error: message }, upstream.status === 429 ? 429 : 502);
        }
        const output = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
        if (!output) return json({ error: "Gemini কোনো অনুবাদ ফেরত দেয়নি।" }, 502);
        let translations;
        try { translations = JSON.parse(output); }
        catch {
          const cleaned = output.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
          translations = JSON.parse(cleaned);
        }
        if (!Array.isArray(translations)) return json({ error: "Gemini response JSON array নয়।" }, 502);
        const expected = new Set(sections.map(s => String(s.id)));
        const actual = new Set(translations.map(t => String(t.id)));
        const missing = [...expected].filter(id => !actual.has(id));
        if (missing.length) return json({ error: `Gemini কিছু ধারা বাদ দিয়েছে: ${missing.join(", ")}` }, 502);
        return json({ translations });
      } catch (error) {
        return json({ error: "সার্ভারে সমস্যা হয়েছে। অনুরোধটি পরীক্ষা করে পরে আবার চেষ্টা করুন।" }, 500);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "API endpoint পাওয়া যায়নি।" }, 404);
    return env.ASSETS.fetch(request);
  }
};
