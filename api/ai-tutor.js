const { getAuthenticatedUser } = require('./_lib/security');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Please log in to use XperAI Tutor.' });
    }
    if (!user.isPro && (user.free_questions_used || 0) >= 5) {
      return res.status(402).json({ error: 'FREE_TRIAL_EXHAUSTED' });
    }

    const { prompt, subject } = req.body || {};
    if (!prompt || String(prompt).trim().length < 3) {
      return res.status(400).json({ error: 'Please enter a valid question.' });
    }

    const systemInstruction = `You are XperAI, an expert Nigerian WAEC, JAMB (UTME), and NECO tutor. Explain concepts clearly, step-by-step, using Nigerian curriculum standards, formulas, and exam tips. Subject context: ${subject || 'General'}.`;

    const gemRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: `${systemInstruction}\n\nStudent Question: ${prompt}` }]
        }]
      })
    });

    const gemData = await gemRes.json();
    const reply = gemData?.candidates?.[0]?.content?.parts?.[0]?.text || 'Unable to generate explanation right now.';
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'AI Tutor error' });
  }
};
