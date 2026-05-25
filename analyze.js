export const config = { api: { bodyParser: { sizeLimit: '25mb' } } };

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'API key not configured on server.' });

  const { imageBase64, imageMediaType } = req.body;
  if (!imageBase64 || !imageMediaType) return res.status(400).json({ error: 'Missing image data.' });

  const prompt = `You are an expert art historian, curator, and art critic with deep knowledge spanning all periods, styles, and traditions of art history. Analyze this painting thoroughly.

Respond ONLY with a valid JSON object in this exact structure (no markdown, no backticks, no extra text):
{
  "title": "Name of the painting if known, or a descriptive title if unknown",
  "artist": "Artist name and dates (e.g. Claude Monet, 1840–1926) or 'Unknown Artist'",
  "confidence": "High / Medium / Low — your confidence in the attribution",
  "period": "Art historical period or era",
  "style": "Specific art style or movement",
  "medium": "Likely medium (oil on canvas, watercolor, etc.)",
  "year": "Approximate year or date range, or 'Unknown'",
  "origin": "Country or region of origin",
  "description": "A rich 3–4 sentence description of what is depicted in the painting, including subject matter, composition, and overall impression.",
  "emotions": ["List", "of", "5 to 8", "emotion words", "the painting evokes"],
  "technique": "2–3 sentences describing the artist's technique, brushwork, use of light, composition strategy, and painterly choices.",
  "colors": [
    {"name": "Color name", "hex": "#RRGGBB"},
    {"name": "Color name", "hex": "#RRGGBB"},
    {"name": "Color name", "hex": "#RRGGBB"},
    {"name": "Color name", "hex": "#RRGGBB"},
    {"name": "Color name", "hex": "#RRGGBB"}
  ],
  "context": "2–3 sentences on the historical, cultural, or biographical context of this work and its significance.",
  "symbolism": [
    {"element": "Element or symbol name", "significance": 85},
    {"element": "Element or symbol name", "significance": 70},
    {"element": "Element or symbol name", "significance": 55},
    {"element": "Element or symbol name", "significance": 40}
  ],
  "insight": "A final curator's insight — 2–3 sentences on what makes this painting remarkable, its lasting legacy, or what a viewer should take away from it."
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

    if (!anthropicRes.ok) {
      const err = await anthropicRes.json().catch(() => ({}));
      return res.status(anthropicRes.status).json({ error: err.error?.message || 'Anthropic API error' });
    }

    const data = await anthropicRes.json();
    const text = data.content.map(b => b.text || '').join('');
    const clean = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);
    return res.status(200).json(parsed);

  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
}
