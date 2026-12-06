const FREE_TRIAL_LIMIT = 5;

const SUBJECT_MAP = {
  mathematics: 'mathematics',
  maths: 'mathematics',
  mth: 'mathematics',
  english: 'english',
  'use of english': 'english',
  'use-of-english': 'english',
  'english language': 'english',
  eng: 'english',
  physics: 'physics',
  phy: 'physics',
  chemistry: 'chemistry',
  chm: 'chemistry',
  biology: 'biology',
  bio: 'biology',
  'further mathematics': 'furthermaths',
  'further-mathematics': 'furthermaths',
  'further maths': 'furthermaths',
  further_mathematics: 'furthermaths',
  fmt: 'furthermaths',
  'agricultural science': 'agric',
  'agricultural-science': 'agric',
  agric: 'agric',
  agr: 'agric',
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
  'animal husbandry': 'animalhusbandry',
  'animal-husbandry': 'animalhusbandry',
  animal_husbandry: 'animalhusbandry',
  anh: 'animalhusbandry',
  fisheries: 'fisheries',
  fsh: 'fisheries',
  'data processing': 'dataprocessing',
  'data-processing': 'dataprocessing',
  data_processing: 'dataprocessing',
  data: 'dataprocessing',
  dp: 'dataprocessing'
};

const EXAM_TYPE_MAP = {
  utme: 'jamb',
  jamb: 'jamb',
  wassce: 'waec',
  waec: 'waec',
  neco: 'neco',
  'post-utme': 'post_utme',
  post_utme: 'post_utme',
  postutme: 'post_utme'
};

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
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

async function fetchAlocQuestions(alocSubject, stationExamType, limit = 15) {
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 15);
  const params = new URLSearchParams({
    subject: alocSubject,
    limit: String(safeLimit),
    random: 'true'
  });
  if (stationExamType) {
    params.set('examType', stationExamType);
  }

  const url = `https://dev.aloc.com.ng/api/v1/questions?${params.toString()}`;
  const res = await fetch(url, {
    headers: {
      'X-API-Key': String(process.env.ALOC_API_KEY || '').trim(),
      'Accept': 'application/json'
    }
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function mapAlocItems(rawList, subject, rawExamType, allowedCount) {
  return shuffleArray(rawList)
    .slice(0, allowedCount)
    .map((item, idx) => {
      const optObj = item.options || item.option || {};
      const opts = Array.isArray(optObj)
        ? optObj.slice(0, 4)
        : [
            optObj.a || optObj.A || 'Option A',
            optObj.b || optObj.B || 'Option B',
            optObj.c || optObj.C || 'Option C',
            optObj.d || optObj.D || 'Option D'
          ];

      const rawAns = String(item.correct_answer || item.answer || 'a').toLowerCase().trim();
      const ansIdx = ['a', 'b', 'c', 'd'].indexOf(rawAns);

      const rawImg =
        item.image ||
        item.img ||
        item.diagram ||
        item.question_image ||
        item.image_url ||
        '';
      const cleanImg =
        typeof rawImg === 'string' && /^https?:\/\//i.test(rawImg.trim())
          ? rawImg.trim()
          : '';

      return {
        id: item.id || `${subject}-${idx}`,
        year: `${(item.exam_type || item.examType || rawExamType).toUpperCase()} ${item.year || item.examyear || 'Past Q'}`,
        question: item.text || item.question || '',
        image: cleanImg,
        options: opts,
        answer: ansIdx >= 0 ? ansIdx : 0,
        solution: item.explanation || item.solution || ''
      };
    });
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  try {
    let supabaseQuery = null;
    let getAuthenticatedUser = null;
    try {
      const sec = require('./_lib/security');
      supabaseQuery = sec.supabaseQuery;
      getAuthenticatedUser = sec.getAuthenticatedUser;
    } catch (e) {
      return res.status(500).json({ error: `Security module error: ${e.message}` });
    }

    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Please create a free account or log in to practice.' });
    }

    const query = req.query || {};
    const subject = String(query.subject || 'mathematics').toLowerCase().trim();
    const rawExamType = String(query.type || 'utme').toLowerCase().trim();
    const stationExamType = EXAM_TYPE_MAP[rawExamType] || 'jamb';
    const requestedCount = Math.min(Math.max(Number(query.count || 10) || 10, 1), 15);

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

    const alocSubject = SUBJECT_MAP[subject] || subject;
    let questions = [];
    let sourceUsed = '';
    const debug = {
      hasAlocKey: Boolean(process.env.ALOC_API_KEY),
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      alocStatus: null,
      alocMessage: null,
      geminiStatus: null,
      geminiMessage: null
    };

    if (process.env.ALOC_API_KEY) {
      try {
        let alocResult = await fetchAlocQuestions(alocSubject, stationExamType, 15);
        let rawList = alocResult.ok && Array.isArray(alocResult.data?.data) ? alocResult.data.data : [];

        if (alocResult.ok && rawList.length === 0) {
          alocResult = await fetchAlocQuestions(alocSubject, '', 15);
          rawList = alocResult.ok && Array.isArray(alocResult.data?.data) ? alocResult.data.data : [];
        }

        debug.alocStatus = alocResult.status;

        if (!alocResult.ok) {
          debug.alocMessage =
            alocResult.data?.message ||
            alocResult.data?.error?.message ||
            alocResult.data?.error ||
            `ALOC HTTP ${alocResult.status}`;
        } else if (rawList.length === 0) {
          debug.alocMessage = alocResult.data?.message || 'ALOC returned 0 questions for this subject';
        } else {
          questions = mapAlocItems(rawList, subject, rawExamType, allowedCount);
          if (questions.length > 0) sourceUsed = 'aloc';
        }
      } catch (alocErr) {
        debug.alocMessage = alocErr.message || 'ALOC fetch failed';
      }
    }

    if (questions.length === 0 && process.env.GEMINI_API_KEY) {
      try {
        const seed = Math.floor(Math.random() * 100000);
        const prompt = `Generate ${allowedCount} authentic, exam-standard Nigerian ${rawExamType.toUpperCase()} objective past questions for "${subject}" (seed ${seed}). Return ONLY a valid JSON array where each item has: "year" (e.g. "${rawExamType.toUpperCase()} Practice"), "question" (string), "options" (array of 4 strings), "answer" (integer 0-3), and "solution" (clear step-by-step explanation). No markdown.`;

        const gemRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY.trim())}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
          }
        );

        debug.geminiStatus = gemRes.status;
        const gemData = await gemRes.json().catch(() => ({}));

        if (!gemRes.ok) {
          debug.geminiMessage = gemData?.error?.message || `Gemini HTTP ${gemRes.status}`;
        } else {
          const rawText = gemData?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
          questions = shuffleArray(parseGeminiJson(rawText)).slice(0, allowedCount);
          if (questions.length > 0) {
            sourceUsed = 'gemini';
          } else {
            debug.geminiMessage = 'Gemini response was not valid JSON array';
          }
        }
      } catch (gemErr) {
        debug.geminiMessage = gemErr.message || 'Gemini fetch failed';
      }
    }

    if (questions.length === 0) {
      return res.status(502).json({
        error: `Could not fetch real questions. ALOC: ${debug.alocMessage || 'No key'} | Gemini: ${debug.geminiMessage || 'No key'}`,
        debug
      });
    }

    let updatedUsed = user.free_questions_used || 0;
    if (!user.isPro && questions.length > 0 && typeof supabaseQuery === 'function') {
      updatedUsed += questions.length;
      await supabaseQuery(`users?id=eq.${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ free_questions_used: updatedUsed })
      }).catch(() => {});
    }

    return res.status(200).json({
      questions,
      free_questions_used: updatedUsed,
      isPro: user.isPro,
      source: sourceUsed,
      debug
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Could not load questions' });
  }
};
