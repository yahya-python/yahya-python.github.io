/**
 * Serverless AI Verification Endpoint (/api/verify-activity)
 * Keeps GEMINI_API_KEY or OPENAI_API_KEY strictly on the server so all public users
 * can benefit from multimodal AI verification without exposing secrets in the browser.
 */

interface ApiRequest {
  method?: string;
  body?: {
    explanation?: string;
    subject?: string;
    imageBase64?: string;
    mimeType?: string;
  };
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

function buildPrompt(explanation: string, subject?: string): string {
  const subjectLine = subject ? `المادة الدراسية المحددة: ${subject}\n` : '';
  return `أنت مدقق أكاديمي ذكي لتطبيق «مسار التركيز | 1 باك علوم رياضية».
${subjectLine}قم بفحص الصورة المرفقة ومطابقتها مع الشرح الذي كتبه التلميذ للتحقق من:
1) هل تحتوي الصورة فعلاً على عمل دراسي حقيقي (دفتر، أوراق تمارين محلولة، تلخيص، معادلات، رسوم هندسية أو فيزيائية)؟
2) هل يتطابق محتوى الصورة مع الشرح المكتوب والمادة المحددة؟
3) هل الشرح جاد ومفصل بما يكفي (يوضح ما فُهم أو حُلّ) أم أنه سطحي وعام جداً؟

شرح التلميذ:
"""
${explanation}
"""

أجب حصراً بصيغة JSON صالحة بدون أي نص إضافي بالبنية التالية:
{
  "verified": boolean,
  "score": number,
  "feedback": "تقييم موجز وواضح بالعربية",
  "rejectionReasons": ["سبب الرفض إن وجد"],
  "improvementTips": ["نصيحة عملية للتعديل إن رُفض"],
  "detectedTopics": ["موضوع أو مفهوم مرصود"]
}`;
}

function parseModelJson(rawText: string) {
  const match = rawText.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error('استجابة غير صالحة من نموذج الذكاء الاصطناعي.');
  }
  const parsed = JSON.parse(match[0]) as Record<string, unknown>;
  const verified = Boolean(parsed.verified);
  return {
    verified,
    score:
      typeof parsed.score === 'number'
        ? Math.max(0, Math.min(100, Math.round(parsed.score)))
        : verified
          ? 85
          : 35,
    feedback:
      typeof parsed.feedback === 'string' && parsed.feedback
        ? parsed.feedback
        : verified
          ? 'تم التحقق من العمل الدراسي بنجاح.'
          : 'لم يستوفِ الإرسال شروط التحقق.',
    rejectionReasons: Array.isArray(parsed.rejectionReasons) ? parsed.rejectionReasons : [],
    improvementTips: Array.isArray(parsed.improvementTips) ? parsed.improvementTips : [],
    detectedTopics: Array.isArray(parsed.detectedTopics) ? parsed.detectedTopics : [],
    mode: 'api',
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const { explanation, subject, imageBase64, mimeType } = req.body ?? {};
  if (!explanation || !imageBase64 || !mimeType) {
    res.status(400).json({ error: 'Missing required fields: explanation, imageBase64, mimeType' });
    return;
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (!geminiKey && !openaiKey) {
    res.status(503).json({ error: 'Server AI API key is not configured yet' });
    return;
  }

  try {
    const prompt = buildPrompt(explanation, subject);

    if (geminiKey) {
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const apiRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: imageBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!apiRes.ok) {
        throw new Error(`Gemini API HTTP ${apiRes.status}`);
      }

      const json = (await apiRes.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Empty response from Gemini');
      res.status(200).json(parseModelJson(text));
      return;
    }

    if (openaiKey) {
      const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
      const apiRes = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
              ],
            },
          ],
        }),
      });

      if (!apiRes.ok) {
        throw new Error(`OpenAI API HTTP ${apiRes.status}`);
      }

      const json = (await apiRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json?.choices?.[0]?.message?.content;
      if (!text) throw new Error('Empty response from OpenAI');
      res.status(200).json(parseModelJson(text));
      return;
    }
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'AI verification upstream error',
    });
  }
}
