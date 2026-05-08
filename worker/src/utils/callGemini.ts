export async function callGemini(prompt: string, env: any): Promise<string> {
  if (!env?.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    }
  );

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data?.error?.message || data?.message || `Gemini HTTP ${res.status}`;
    throw new Error(message);
  }

  return (
    data?.candidates?.[0]?.content?.parts?.[0]?.text || "目前無法產生回答。"
  );
}
