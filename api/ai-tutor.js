module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    let getAuthenticatedUser = null;
    try {
      const sec = require('./_lib/security');
      getAuthenticatedUser = sec.getAuthenticatedUser;
    } catch (e) {
      return res.status(500).json({ error: `Security module error: ${e.message}` });
    }

    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Please sign in to use the Question Tutor.' });
    }

    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not set in Vercel Environment Variables.' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const prompt = String(body.prompt || '').trim();
    const subject = String(body.subject || 'General').trim();

    if (!prompt) {
      return res.status(400).json({ error: 'Please enter a question or follow-up.' });
    }

    const systemInstruction = `You are a patient, clear Nigerian WAEC, JAMB, and NECO exam tutor specializing in ${subject}.
Write for high school students so every step is easy to follow.
- Use standard LaTeX math wrapped in single dollar signs ($...$) for inline math and double dollar signs ($$...$$) for standalone equations.
- Keep each LaTeX expression on a single line without line breaks inside $...$ or $$...$$.
- Organize explanations with clear step-by-step working, state the right option and why it fits, and briefly note why the other options do not.`;

    const gemRes = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ parts: [{ text: prompt }] }]
        })
      }
    );

    const gemData = await gemRes.json().catch(() => ({}));
    if (!gemRes.ok) {
      const apiMsg = gemData?.error?.message || `Gemini request failed (${gemRes.status})`;
      return res.status(502).json({ error: apiMsg });
    }

    const reply =
      gemData?.candidates?.[0]?.content?.parts
        ?.map(p => p.text || '')
        .join('')
        .trim() || 'Unable to generate explanation right now.';

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Unable to generate explanation right now.' });
  }
};
