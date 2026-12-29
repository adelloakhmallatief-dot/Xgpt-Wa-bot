'use strict';
const URL_AI = 'https://openrouter.ai/api/v1/chat/completions';

/** getConfig() meminta API key dari Android; key tidak pernah disimpan atau dicatat di sini. */
function createAI({ getConfig, fetchFn = fetch }) {
  return async function ask(prompt, history = [], system = 'Kamu Brankly, asisten ramah di WhatsApp. Jawab singkat dan jelas dalam bahasa pengguna.') {
    const { apiKey, model } = await getConfig();
    if (!apiKey) return 'API key OpenRouter belum diisi di dashboard.';
    const res = await fetchFn(URL_AI, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model || 'openrouter/free',
        max_tokens: 800,
        messages: [
          { role: 'system', content: system },
          ...history,
          { role: 'user', content: prompt.slice(0, 4000) },
        ],
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) return `AI gagal (HTTP ${res.status}). Cek API key, model, atau limit OpenRouter.`;
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || 'AI tidak memberi jawaban.';
  };
}
module.exports = { createAI };
