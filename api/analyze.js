export const config = { api: { bodyParser: { sizeLimit: '25mb' } } };

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set in environment variables.' });

  let body = req.body;
  if (!body || typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'Invalid request body.' }); }
  }

  const { imageBase64, imageMediaType } = body;
  if (!imageBase64 || !imageMediaType) return res.status(400).json({ error: 'Missing imageBase64 or imageMediaType.' });

  const prompt = `You are an expert art historian and curator. Analyze this painting and respond ONLY with a valid JSON object, no markdown, no backticks, no extra text before or after:
{
  "title": "painting title or descriptive title",
  "artist": "Artist Name (dates) or Unknown Artist",
  "confidence": "High / Medium / Low",
  "period": "art historical period",
  "style": "art style or movement",
  "medium": "oil on canvas / watercolor / etc",
  "year": "year or date range",
  "origin": "country or region",
  "description": "3-4 sentence rich description",
  "emotions": ["emotion1","emotion2","emotion3","emotion4","emotion5"],
  "technique": "2-3 sentences on brushwork, light, composition",
  "colors": [{"name":"Color Name","hex":"#RRGGBB"},{"name":"Color Name","hex":"#RRGGBB"},{"name":"Color Name","hex":"#RRGGBB"},{"name":"Color Name","hex":"#RRGGBB"},{"name":"Color Name","hex":"#RRGGBB"}],
  "context": "2-3 sentences on historical and cultural context",
  "symbolism": [{"element":"element name","significance":85},{"element":"element name","significance":70},{"element":"element name","significance":55},{"element":"element name","significance":40}],
  "insight": "2-3 sentences curator insight"
}`;

  try {
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-opus-4-5',
        max_tokens: 1800,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: imageMediaType, data: imageBase64 } },
            { type: 'text', text: prompt }
          ]
        }]
      })
    });

    const data = await anthropicRes.json();

    if (!anthropicRes.ok) {
      return res.status(anthropicRes.status).json({ error: data.error?.message || 'Anthropic API error' });
    }

    const text = data.content.map(b => b.text || '').join('');
    const clean = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);
    return res.status(200).json(parsed);

  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
}
