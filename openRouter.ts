// Minimal OpenRouter adapter to match the methods used in index.tsx
// Exports a default class `OpenRouterAI` with `.models.generateContent` and `.models.generateContentStream`.

type Part = { text: string };

function normalizeContents(contents: any) {
  // Accept either { role, parts: [{ text }] } or [{ role, parts: [...] }]
  const arr = Array.isArray(contents) ? contents : [contents];
  const messages = arr.map((c: any) => {
    const role = c.role || 'user';
    const parts: Part[] = c.parts || [];
    const text = parts.map(p => p.text || '').join('\n');
    return { role, content: text };
  });
  // Collapse messages if there's only one
  return messages;
}

export default class OpenRouterAI {
  apiKey: string;
  baseUrl: string;

  constructor(options: { apiKey: string; baseUrl?: string }) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl || 'https://api.openrouter.ai';
  }

  models = {
    generateContent: async ({ model, contents }: { model: string; contents: any }) => {
      const messages = normalizeContents(contents);
      const body = { model, messages };
      const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`OpenRouter error: ${res.status} ${text}`);
      }
      const json = await res.json();
      let text = '';
      if (json?.choices?.[0]?.message?.content) text = json.choices[0].message.content;
      else if (typeof json?.choices?.[0]?.text === 'string') text = json.choices[0].text;
      else if (json?.choices) text = json.choices.map((c: any) => c.message?.content || c.delta?.content || c.text || '').join('');
      return { text };
    },

    generateContentStream: async ({ model, contents, config = {} }: { model: string; contents: any; config?: any }) => {
      const messages = normalizeContents(contents);
      const body = { model, messages, stream: true, ...config };
      const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`OpenRouter streaming error: ${res.status} ${text}`);
      }

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();

      async function* streamGenerator() {
        if (!reader) return;
        let buffer = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          // split into lines (SSE style or plain chunks)
          let lines = buffer.split('\n');
          // Keep last partial line in buffer
          buffer = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;
            // SSE: data: {...}
            if (line.startsWith('data:')) {
              const data = line.replace(/^data:\s*/, '');
              if (data === '[DONE]') return;
              try {
                const obj = JSON.parse(data);
                const choices = obj.choices || [];
                for (const choice of choices) {
                  const content = choice.delta?.content || choice.message?.content || choice.content;
                  if (content) yield { text: content };
                }
              } catch (e) {
                // ignore parse errors
              }
            } else {
              // Maybe raw JSON per line
              try {
                const obj = JSON.parse(line);
                const choices = obj.choices || [];
                for (const choice of choices) {
                  const content = choice.delta?.content || choice.message?.content || choice.content;
                  if (content) yield { text: content };
                }
              } catch (e) {
                // Not JSON; yield as plain text
                yield { text: line };
              }
            }
          }
        }
        // Emit any remaining buffer
        if (buffer.trim()) {
          try {
            const obj = JSON.parse(buffer);
            const choices = obj.choices || [];
            for (const choice of choices) {
              const content = choice.delta?.content || choice.message?.content || choice.content;
              if (content) yield { text: content };
            }
          } catch (e) {
            yield { text: buffer };
          }
        }
      }

      return streamGenerator();
    },
  };
}
