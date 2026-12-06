const { supabaseQuery, getAuthenticatedUser } = require('./_lib/security');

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

function buildCurriculumBank(subject, examType, count) {
  const cleanSubject = subject.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const label = examType.toUpperCase();
  const bank = [
    {
      year: `${label} Syllabus`,
      question: `In ${cleanSubject}, which approach is most reliable when solving a multi-step ${label} examination question under timed conditions?`,
      options: [
        'Identify the given data and governing rule, substitute carefully, and verify units or context',
        'Guess immediately without reading the final question requirement',
        'Skip checking signs or key qualifiers in the stem',
        'Spend ten minutes on a single item before reviewing others'
      ],
      answer: 0,
      solution: `Breaking ${cleanSubject} problems into known values, applicable principles, and a quick final check prevents careless errors in ${label}.`
    },
    {
      year: `${label} Syllabus`,
      question: `Which study habit best improves accuracy across core topics in ${cleanSubject} for ${label} candidates?`,
      options: [
        'Practicing varied past-style items and analyzing why incorrect options are wrong',
        'Reading only summaries without attempting objective questions',
        'Studying only one sub-topic and ignoring the rest of the syllabus',
        'Relying solely on last-minute cramming the night before'
      ],
      answer: 0,
      solution: `Active recall and reviewing distractors strengthen long-term retention across ${cleanSubject}.`
    },
    {
      year: `${label} Syllabus`,
      question: `When an examination question in ${cleanSubject} includes a negative or exception phrase (such as "EXCEPT" or "NOT"), what should a candidate do first?`,
      options: [
        'Highlight the exception word and eliminate choices that match the standard rule',
        'Pick the longest option immediately',
        'Treat the question as if the exception word were not there',
        'Leave the question unanswered until the end'
      ],
      answer: 0,
      solution: `Spotting exception qualifiers in ${cleanSubject} prevents selecting a true statement when a false or contrasting option is required.`
    },
    {
      year: `${label} Syllabus`,
      question: `What is the primary advantage of reviewing step-by-step worked solutions after completing a ${cleanSubject} practice set?`,
      options: [
        'It reveals shortcut methods, key formulas/principles, and recurring exam traps',
        'It replaces the need to attempt future questions independently',
        'It guarantees that identical wording will appear on exam day',
        'It removes the need to manage time during CBT tests'
      ],
      answer: 0,
      solution: `Worked solutions connect core ${cleanSubject} theory to exam-style problem patterns.`
    },
    {
      year: `${label} Syllabus`,
      question: `During a computer-based ${label} test in ${cleanSubject}, how should a candidate handle a tough question after 45 seconds?`,
      options: [
        'Flag it, record a best-reasoned choice if applicable, move on, and return before submitting',
        'Freeze on the question until the timer expires',
        'Refresh the browser repeatedly to reset the question',
        'Submit the entire paper early out of frustration'
      ],
      answer: 0,
      solution: `Using the Flag button and pacing per question ensures every markable ${cleanSubject} item gets attempted.`
    }
  ];

  const rotated = shuffleArray(bank);
  const items = [];
  for (let i = 0; i < count; i++) {
    const base = rotated[i % rotated.length];
    items.push({
      id: `${subject}-q-${Date.now()}-${i + 1}`,
      year: base.year,
      question: base.question,
      options: [...base.options],
      answer: base.answer,
      solution: base.solution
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

async function fetchAlocPage(alocSubject, stationExamType, page, poolLimit) {
  const url = `https://dev.aloc.com.ng/api/v1/questions?subject=${encodeURIComponent(alocSubject)}&examType=${encodeURIComponent(stationExamType)}&page=${page}&limit=${poolLimit}`;
  const res = await fetch(url, {
    headers: {
      'X-API-Key': process.env.ALOC_API_KEY.trim(),
      'Accept': 'application/json'
    }
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Please create a free account or log in to practice.' });
    }

    const subject = String(req.query.subject || 'mathematics').toLowerCase().trim();
    const rawExamType = String(req.query.type || 'utme').toLowerCase().trim();
    const stationExamType = EXAM_TYPE_MAP[rawExamType] || 'jamb';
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

    const alocSubject = SUBJECT_MAP[subject] || subject;
    let questions = [];
    let sourceUsed = 'curriculum';
    const debug = {
      hasAlocKey: Boolean(process.env.ALOC_API_KEY),
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      alocPage: null,
      alocStatus: null,
      alocMessage: null,
      geminiStatus: null,
      geminiMessage: null
    };

    // 1. ALOC Station v1 with random page draw + shuffle
    if (process.env.ALOC_API_KEY) {
      const poolLimit = 40;
      const randomPage = Math.floor(Math.random() * 25) + 1;
      debug.alocPage = randomPage;

      let alocResult = await fetchAlocPage(alocSubject, stationExamType, randomPage, poolLimit);
      let rawList = alocResult.ok && Array.isArray(alocResult.data?.data) ? alocResult.data.data : [];

      if (rawList.length === 0 && randomPage > 1) {
        debug.alocPage = 1;
        alocResult = await fetchAlocPage(alocSubject, stationExamType, 1, poolLimit);
        rawList = alocResult.ok && Array.isArray(alocResult.data?.data) ? alocResult.data.data : [];
      }

      debug.alocStatus = alocResult.status;

      if (!alocResult.ok) {
        debug.alocMessage = alocResult.data?.message || alocResult.data?.error?.message || alocResult.data?.error || `HTTP ${alocResult.status}`;
      } else if (rawList.length === 0) {
        debug.alocMessage = alocResult.data?.message || 'Empty data array returned from ALOC v1';
      } else {
        const shuffledPool = shuffleArray(rawList);
        questions = shuffledPool.slice(0, allowedCount).map((item, idx) => {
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

          return {
            id: item.id || `${subject}-${idx}`,
            year: `${rawExamType.toUpperCase()} ${item.year || item.examyear || 'Past Q'}`,
            question: item.text || item.question || '',
            options: opts,
            answer: ansIdx >= 0 ? ansIdx : 0,
            solution: item.explanation || item.solution || ''
          };
        });

        if (questions.length > 0) sourceUsed = 'aloc';
      }
    }

    // 2. Gemini Fallback
    if (questions.length === 0 && process.env.GEMINI_API_KEY) {
      const seed = Math.floor(Math.random() * 100000);
      const prompt = `Generate ${allowedCount} unique, non-repeating Nigerian ${rawExamType.toUpperCase()} multiple-choice past questions across varied syllabus topics for "${subject}" (random seed ${seed}). Return ONLY a valid JSON array where each object has: "year" (string, e.g. "${rawExamType.toUpperCase()} Curriculum"), "question" (string), "options" (array of 4 strings), "answer" (integer 0-3), and "solution" (short step-by-step explanation). No markdown formatting.`;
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
        debug.geminiMessage = gemData?.error?.message || `HTTP ${gemRes.status}`;
      } else {
        const rawText = gemData?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        questions = shuffleArray(parseGeminiJson(rawText)).slice(0, allowedCount);
        if (questions.length > 0) {
          sourceUsed = 'gemini';
        } else {
          debug.geminiMessage = 'Could not parse JSON array from Gemini response';
        }
      }
    }

    // 3. Final Curriculum Fallback (no "[Sample ...]" placeholders)
    if (questions.length === 0) {
      questions = buildCurriculumBank(subject, rawExamType, allowedCount);
      sourceUsed = 'curriculum';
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
      isPro: user.isPro,
      source: sourceUsed,
      debug
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Could not load questions' });
  }
};
