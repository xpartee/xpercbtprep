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

const NEEDS_DIAGRAM_REGEX = /\b(diagram|venn|figure|graph|chart|drawing|sketch|illustration|illustrate|illustrated|illustrates|depict|depicted|depicts|shown|table below|table above|map above|map below|circuit above|circuit below)\b/i;

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sanitizeSvg(rawSvg) {
  if (!rawSvg || typeof rawSvg !== 'string') return '';
  const match = rawSvg.match(/<svg[\s\S]*<\/svg>/i);
  if (!match) return '';
  return match[0]
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/javascript:/gi, '');
}

function parseJsonArray(rawText) {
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

function mapRawItems(rawList, subject, rawExamType) {
  return rawList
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

      const cleanSvg = sanitizeSvg(item.svg || '');

      return {
        id: item.id || `${subject}-${idx}`,
        subject,
        year: item.year_label || `${(item.exam_type || item.examType || rawExamType).toUpperCase()} ${item.year || item.examyear || 'Past Q'}`,
        question: item.text || item.question || '',
        image: cleanImg,
        svg: cleanSvg,
        options: opts,
        answer: typeof item.answer === 'number' ? item.answer : (ansIdx >= 0 ? ansIdx : 0),
        solution: item.explanation || item.solution || ''
      };
    })
    .filter(q => q.question && Array.isArray(q.options) && q.options.length >= 4);
}

async function enrichMissingDiagramsWithGemini(questions, subject, rawExamType) {
  if (!process.env.GEMINI_API_KEY) return questions;

  const missingIndices = questions
    .map((q, idx) => (!q.image && !q.svg && NEEDS_DIAGRAM_REGEX.test(q.question) ? idx : -1))
    .filter(idx => idx !== -1)
    .slice(0, 6);

  if (!missingIndices.length) return questions;

  const itemsForDiagram = missingIndices.map(idx => ({
    index: idx,
    subject: questions[idx].subject || subject,
    question: questions[idx].question,
    options: questions[idx].options,
    correctAnswer: questions[idx].options[questions[idx].answer] || ''
  }));

  const prompt = `You are a strict Nigerian ${rawExamType.toUpperCase()} exam diagram illustrator.
For each item below, draw an accurate, clear, well-labeled inline <svg viewBox="0 0 420 220" width="100%" height="220" xmlns="http://www.w3.org/2000/svg">...</svg> diagram that genuinely matches the question, subject, and answer without overlapping text or messy shapes.
Return ONLY a valid JSON array (no markdown) with objects containing: "index" (number) and "svg" (string).
Items: ${JSON.stringify(itemsForDiagram)}`;

  try {
    const gemRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY.trim())}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      }
    );
    if (!gemRes.ok) return questions;
    const gemData = await gemRes.json().catch(() => ({}));
    const rawText = gemData?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const parsed = parseJsonArray(rawText);

    const updated = [...questions];
    for (const entry of parsed) {
      const idx = Number(entry?.index);
      const svg = sanitizeSvg(entry?.svg || '');
      if (Number.isInteger(idx) && updated[idx] && svg) {
        updated[idx] = { ...updated[idx], svg };
      }
    }
    return updated;
  } catch {
    return questions;
  }
}

async function generateTopicPaperWithGemini(subject, topic, rawExamType, count) {
  if (!process.env.GEMINI_API_KEY) return [];

  const seed = Math.floor(Math.random() * 100000);
  const prompt = `Generate ${count} authentic, accurate Nigerian ${rawExamType.toUpperCase()} multiple-choice questions on "${subject}" focused on "${topic}" (seed ${seed}).
For any question that involves a Venn diagram, set, geometric figure, graph, or physics/biology/chemistry diagram, include a clean, accurate inline <svg viewBox="0 0 420 220" width="100%" height="220" xmlns="http://www.w3.org/2000/svg">...</svg> in "svg" with clear labels and no overlapping text. For non-diagram questions, set "svg" to "".
Return ONLY a valid JSON array (no markdown) where each item has:
- "year_label": "${rawExamType.toUpperCase()} Past Q"
- "question": string
- "svg": string
- "options": array of 4 strings
- "answer": integer 0-3
- "solution": string`;

  const gemRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY.trim())}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    }
  );
  if (!gemRes.ok) return [];
  const gemData = await gemRes.json().catch(() => ({}));
  const rawText = gemData?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
  return mapRawItems(parseJsonArray(rawText), subject, rawExamType);
}

async function fetchSingleSubjectBatch(subject, topic, rawExamType, stationExamType, count) {
  let list = [];
  const isSpecificVisualTopic = topic && topic.toLowerCase() !== 'all';

  if (isSpecificVisualTopic && process.env.GEMINI_API_KEY) {
    const topicQs = await generateTopicPaperWithGemini(subject, topic, rawExamType, count);
    list = [...list, ...shuffleArray(topicQs).slice(0, count)];
  }

  if (list.length < count && process.env.ALOC_API_KEY) {
    const alocSubject = SUBJECT_MAP[subject] || subject;
    let alocResult = await fetchAlocQuestions(alocSubject, stationExamType, 15);
    let rawList = alocResult.ok && Array.isArray(alocResult.data?.data) ? alocResult.data.data : [];

    if (alocResult.ok && rawList.length === 0) {
      alocResult = await fetchAlocQuestions(alocSubject, '', 15);
      rawList = alocResult.ok && Array.isArray(alocResult.data?.data) ? alocResult.data.data : [];
    }

    if (alocResult.ok && rawList.length > 0) {
      const needed = count - list.length;
      const mapped = shuffleArray(mapRawItems(rawList, subject, rawExamType)).slice(0, needed);
      list = [...list, ...mapped];
    }
  }

  if (list.length < count && process.env.GEMINI_API_KEY) {
    const needed = count - list.length;
    const extra = await generateTopicPaperWithGemini(subject, 'Mixed Exam Topics', rawExamType, needed);
    list = [...list, ...extra.slice(0, needed)];
  }

  return list.slice(0, count);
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
    const subjectsParam = String(query.subjects || '').trim();
    const topic = String(query.topic || 'all').trim();
    const rawExamType = String(query.type || 'utme').toLowerCase().trim();
    const stationExamType = EXAM_TYPE_MAP[rawExamType] || 'jamb';
    const requestedCount = Math.min(Math.max(Number(query.count || 10) || 10, 1), 60);

    const subjectList = subjectsParam
      ? subjectsParam.split(',').map(s => s.toLowerCase().trim()).filter(Boolean)
      : [subject];

    const totalWanted = subjectList.length > 1
      ? Math.min(requestedCount * subjectList.length, 60)
      : requestedCount;

    let allowedCount = totalWanted;
    if (!user.isPro) {
      const remaining = Math.max(0, FREE_TRIAL_LIMIT - (user.free_questions_used || 0));
      if (remaining <= 0) {
        return res.status(402).json({
          error: 'FREE_TRIAL_EXHAUSTED',
          message: 'Your 5 free trial questions are used up. Upgrade to Pro to unlock unlimited past questions!'
        });
      }
      allowedCount = Math.min(totalWanted, remaining);
    }

    let questions = [];
    if (subjectList.length > 1) {
      const perSubject = Math.max(1, Math.floor(allowedCount / subjectList.length));
      let remainder = allowedCount - perSubject * subjectList.length;

      for (const subj of subjectList) {
        const take = perSubject + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder--;
        if (take <= 0) continue;
        const batch = await fetchSingleSubjectBatch(subj, topic, rawExamType, stationExamType, take);
        questions = [...questions, ...batch];
      }
    } else {
      questions = await fetchSingleSubjectBatch(subjectList[0], topic, rawExamType, stationExamType, allowedCount);
    }

    if (questions.length > 0) {
      questions = await enrichMissingDiagramsWithGemini(questions, subjectList[0], rawExamType);
    }

    if (questions.length === 0) {
      return res.status(502).json({
        error: 'Could not load questions. Please verify ALOC_API_KEY and GEMINI_API_KEY in Vercel Environment Variables.'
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
      questions: questions.slice(0, allowedCount),
      free_questions_used: updatedUsed,
      isPro: user.isPro
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Could not load questions' });
  }
};
