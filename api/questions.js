const { supabaseQuery, getAuthenticatedUser } = require('./_lib/security');

const FREE_TRIAL_LIMIT = 5;

const SUBJECT_MAP = {
  // Mathematics & English
  mathematics: 'mathematics',
  maths: 'mathematics',
  mth: 'mathematics',
  english: 'english',
  'use of english': 'english',
  'use-of-english': 'english',
  'english language': 'english',
  eng: 'english',

  // Core Sciences
  physics: 'physics',
  phy: 'physics',
  chemistry: 'chemistry',
  chm: 'chemistry',
  biology: 'biology',
  bio: 'biology',
  'further mathematics': 'furthermaths',
  'further-mathematics': 'furthermaths',
  'further maths': 'furthermaths',
  fmt: 'furthermaths',
  'agricultural science': 'agric',
  'agricultural-science': 'agric',
  agric: 'agric',
  agr: 'agric',

  // Commercial & Social Sciences
  'financial accounting': 'accounting',
  'financial-accounting': 'accounting',
  accounting: 'accounting',
  acc: 'accounting',
  commerce: 'commerce',
  com: 'commerce',
  economics: 'economics',
  eco: 'economics',
  marketing: 'marketing',
  mkt: 'marketing',
  government: 'government',
  gov: 'government',
  'civic education': 'civiledu',
  'civic-education': 'civiledu',
  civic: 'civiledu',
  civ: 'civiledu',
  geography: 'geography',
  geo: 'geography',

  // Arts & Humanities
  'literature-in-english': 'englishlit',
  'literature in english': 'englishlit',
  literature: 'englishlit',
  lit: 'englishlit',
  'christian religious studies': 'crk',
  'christian-religious-studies': 'crk',
  crs: 'crk',
  'islamic religious studies': 'irk',
  'islamic-religious-studies': 'irk',
  irs: 'irk',

  // Trade / Vocational Subjects (Gemini fallback when not in ALOC)
  'animal husbandry': 'animalhusbandry',
  'animal-husbandry': 'animalhusbandry',
  anh: 'animalhusbandry',
  fisheries: 'fisheries',
  fsh: 'fisheries',
  'data processing': 'dataprocessing',
  'data-processing': 'dataprocessing',
  data: 'dataprocessing',
  dp: 'dataprocessing'
};

function buildFallbackQuestions(subject, examType, count) {
  const cleanSubject = subject.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const label = examType.toUpperCase();
  const items = [];

  for (let i = 1; i <= count; i++) {
    items.push({
      id: `${subject}-sample-${i}`,
      year: `${label} Practice`,
      question: `[Sample ${label} - ${cleanSubject}] Question ${i}: Which practice best supports accurate exam preparation in ${cleanSubject}?`,
      options: [
        'Reviewing core concepts and practicing timed past questions',
        'Skipping syllabus topics and guessing answers',
        'Memorizing unrelated facts without checking explanations',
        'Ignoring time management during mock tests'
      ],
      answer: 0,
      solution: `Consistent practice with ${cleanSubject} questions and reviewing solutions helps build accuracy and speed for ${label}.`
    });
  }

  return items;
}

function parseGeminiJson(rawText) {
  const cleaned = String(rawText || '')
    .replace(/```json|```/gi, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    const match = cleaned.match(/\[[\s\S]*\]/);
    if (!match) return [];
    const parsed = JSON.parse(match[0]);
    return Array.isArray(parsed) ? parsed : [];
  }
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Please create a free account or log in to practice.' });
    }

    const subject = String(req.query.subject || 'mathematics').toLowerCase().trim();
    const examType = String(req.query.type || 'utme').toLowerCase().trim();
    const requestedCount = Math.min(Math.max(Number(req.query.count || 10) || 10, 1), 40);

    let allowedCount = requestedCount;
    if (!user.isPro) {
      const remaining = Math.max(0, FREE_TRIAL_LIMIT - (user.free_questions_used || 0));
      if (remaining <= 0) {
        return res.status(402).json({
          error: 'FREE_TRIAL_EXHAUSTED',
          message: 'Your 5 free trial questions are used up. Upgrade to Pro to unlock unlimited past questions!'
        });
      }
      allowedCount = Math.min(requestedCount, remaining);
    }

    const alocSubject = SUBJECT_MAP[subject];
    let questions = [];

    if (alocSubject && process.env.ALOC_API_KEY) {
      const url = `https://dev.aloc.com.ng/api/v2/m?subject=${encodeURIComponent(alocSubject)}&type=${encodeURIComponent(examType)}`;
      const alocRes = await fetch(url, {
        headers: {
          'AccessToken': process.env.ALOC_API_KEY,
          'Accept': 'application/json'
        }
      });
      if (alocRes.ok) {
        const alocData = await alocRes.json();
        const rawList = Array.isArray(alocData?.data) ? alocData.data : [];

        questions = rawList.slice(0, allowedCount).map((item, idx) => {
          const opts = [
            item.option?.a || 'Option A',
            item.option?.b || 'Option B',
            item.option?.c || 'Option C',
            item.option?.d || 'Option D'
          ];
          const ansLetter = String(item.answer || 'a').toLowerCase().trim();
          const ansIdx = ['a', 'b', 'c', 'd'].indexOf(ansLetter);
          return {
            id: item.id || `${subject}-${idx}`,
            year: `${examType.toUpperCase()} ${item.examyear || 'Past Q'}`,
            question: item.question,
            options: opts,
            answer: ansIdx >= 0 ? ansIdx : 0,
            solution: item.solution || ''
          };
        });
      }
    }

    if (questions.length === 0 && process.env.GEMINI_API_KEY) {
      const prompt = `Generate ${allowedCount} authentic Nigerian ${examType.toUpperCase()} multiple-choice past questions for the subject "${subject}". Return ONLY a valid JSON array where each object has: "year" (string, e.g. "${examType.toUpperCase()} Curriculum"), "question" (string), "options" (array of 4 strings), "answer" (integer 0-3), and "solution" (short step-by-step explanation). No markdown formatting.`;
      const gemRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        }
      );
      if (gemRes.ok) {
        const gemData = await gemRes.json();
        const rawText = gemData?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        questions = parseGeminiJson(rawText).slice(0, allowedCount);
      }
    }

    if (questions.length === 0) {
      questions = buildFallbackQuestions(subject, examType, allowedCount);
    }

    let updatedUsed = user.free_questions_used || 0;
    if (!user.isPro && questions.length > 0) {
      updatedUsed += questions.length;
      await supabaseQuery(`users?id=eq.${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ free_questions_used: updatedUsed })
      });
    }

    return res.status(200).json({
      questions,
      free_questions_used: updatedUsed,
      isPro: user.isPro
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Could not load questions' });
  }
};
