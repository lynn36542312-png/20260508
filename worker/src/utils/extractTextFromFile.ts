export async function extractTextFromFile(
  filename: string,
  buffer: ArrayBuffer,
  env: any
): Promise<string> {
  const lower = String(filename || "").toLowerCase();

  if (lower.endsWith(".txt") || lower.endsWith(".csv") || lower.endsWith(".json")) {
    return new TextDecoder().decode(buffer);
  }

  if (lower.endsWith(".pdf")) {
    return await extractPdfByGemini(buffer, env);
  }

  throw new Error("目前只支援 txt / csv / json / pdf");
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000; // avoid call stack limits
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function extractPdfByGemini(buffer: ArrayBuffer, env: any): Promise<string> {
  if (!env?.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");

  const base64 = arrayBufferToBase64(buffer);

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: "請完整擷取這份 PDF 的文字內容，保留標題、段落、表格文字。",
              },
              {
                inline_data: {
                  mime_type: "application/pdf",
                  data: base64,
                },
              },
            ],
          },
        ],
      }),
    }
  );

  const data: any = await res.json().catch(() => ({}));

  return data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
}
