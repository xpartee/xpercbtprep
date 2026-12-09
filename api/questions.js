import { createClient } from '@supabase/supabase-js';
import jwt from 'jsonwebtoken';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const ALOC_TOKEN = process.env.ALOC_ACCESS_TOKEN || '';

const SUBJECT_MAP = {
  mathematics: 'mathematics',
  english: 'english',
  physics: 'physics',
  chemistry: 'chemistry',
  biology: 'biology',
  further_mathematics: 'furthermathematics',
  agric: 'agric',
  accounting: 'accounting',
  commerce: 'commerce',
  economics: 'economics',
  marketing: 'marketing',
  government: 'government',
  literature: 'literature',
  crs: 'crk',
  irs: 'irk',
  civic: 'civiceducation',
  geography: 'geography',
  data_processing: 'dataprocessing',
  animal_husbandry: 'animalhusbandry',
  fisheries: 'fisheries'
};

function inferSectionInstruction(subject, rawQuestion, rawSection) {
  const existing = String(rawSection || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (existing) return existing;

  const subj = String(subject || '').toLowerCase().trim();
  const qText = String(rawQuestion || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

  if (subj === 'english') {
    if (/^[A-Za-z'-]+$/.test(qText)) {
      return 'Oral English: From the words lettered A to D, choose the word that has the same pronunciation (homophone) or rhymes with the given word.';
    }
    if (/^[A-Za-z'-]+(?:\s+[A-Za-z'-]+){1,2}$/.test(qText) && !qText.includes('_')) {
      return 'Lexis & Oral English: Choose the option nearest in meaning, opposite in meaning, or matching the stress/sound pattern of the given expression.';
    }
  }
  return '';
}

function normalizeAlocQuestion(item, subjectKey, examType) {
  const optObj = item.option || {};
  const options = [
    String(optObj.a ?? '').trim(),
    String(optObj.b ?? '').trim(),
    String(optObj.c ?? '').trim(),
    String(optObj.d ?? '').trim()
  ];

  const ansLetter = String(item.answer || 'a').trim().toLowerCase();
  const answerMap = { a: 0, b: 1, c: 2, d: 3 };
  const answer = ansLetter in answerMap ? answerMap[ansLetter] : 0;

  const rawQ = String(item.question || '').trim();
  const section = inferSectionInstruction(subjectKey, rawQ, item.section || item.instruction || '');

  return {
    id: String(item.id || `${subjectKey}-${Math.random().toString(36).slice(2, 9)}`),
    subject: subjectKey,
    year: `${String(item.examtype || examType || 'UTME').toUpperCase()} ${item.examyear || ''}`.trim(),
    section,
    question: rawQ,
    options,
    answer,
    solution: String(item.solution || '').trim(),
    image: item.image && String(item.image).startsWith('http') ? String(item.image).trim() : '',
    svg: ''
  };
}

async function fetchFromAloc(subjectKey, examType, count) {
  const alocSubject = SUBJECT_MAP[subjectKey] || subjectKey;
  const alocType = examType === 'wassce' ? 'wassce' : examType === 'neco' ? 'neco' : 'utme';
  const target = Math.min(40, Math.max(1, Number(count) || 10));

  const headers = { Accept: 'application/json' };
  if (ALOC_TOKEN) headers['AccessToken'] = ALOC_TOKEN;

  const url = `https://questions.aloc.com.ng/api/v2/m?subject=${encodeURIComponent(alocSubject)}&type=${encodeURIComponent(alocType)}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`Question bank temporarily busy (${res.status}). Please retry.`);
  }

  const payload = await res.json();
  const list = Array.isArray(payload?.data) ? payload.data : [];

  const valid = list
    .map(item => normalizeAlocQuestion(item, subjectKey, alocType))
    .filter(q => q.question && q.options.every(o => o.length > 0));

  // Shuffle so candidates get fresh combinations
  for (let i = valid.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [valid[i], valid[j]] = [valid[j], valid[i]];
  }

  return valid.slice(0, target);
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) {
      return res.status(401).json({ error: 'Please sign in to access CBT papers.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }

    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('id, email, plan, pro_expires_at, free_questions_used')
      .eq('id', decoded.userId)
      .single();

    if (userErr || !user) {
      return res.status(401).json({ error: 'Candidate profile not found.' });
    }

    const isPro = Boolean(user.pro_expires_at && new Date(user.pro_expires_at) > new Date());
    const used = Number(user.free_questions_used || 0);

    if (!isPro && used >= 5) {
      return res.status(402).json({
        error: 'Trial quota reached',
        message: 'You have completed your 5 free trial questions. Activate a 90% discount pass (₦2,000 or ₦5,000) to unlock unlimited practice across all 20 subjects.'
      });
    }

    const examType = String(req.query.type || 'utme').toLowerCase();
    const subjectsParam = String(req.query.subjects || '').trim();
    const singleSubject = String(req.query.subject || 'mathematics').toLowerCase().trim();
    const topic = String(req.query.topic || 'all').trim();
    const requestedCount = Number(req.query.count || 10);

    let questions = [];

    if (subjectsParam) {
      // 4-Subject JAMB Simulation Mode
      const subjectList = subjectsParam
        .split(',')
        .map(s => s.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 4);

      const perSub = isPro ? Math.min(20, Math.max(5, requestedCount)) : 2;
      const batches = await Promise.all(
        subjectList.map(sub => fetchFromAloc(sub, examType, perSub))
      );
      questions = batches.flat();
    } else {
      // Single-Subject Practice Room Mode
      const count = isPro ? Math.min(40, Math.max(5, requestedCount)) : Math.max(1, 5 - used);
      const rawPool = await fetchFromAloc(singleSubject, examType, Math.max(count * 2, 20));

      if (topic && topic !== 'all') {
        const keywords = topic
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter(w => w.length > 3 && !['with', 'from', 'into', 'under', 'basics'].includes(w));

        const matched = rawPool.filter(q => {
          const hay = `${q.question} ${q.solution}`.toLowerCase();
          return keywords.some(kw => hay.includes(kw));
        });

        questions = (matched.length >= Math.min(3, count) ? matched : rawPool).slice(0, count);
      } else {
        questions = rawPool.slice(0, count);
      }
    }

    if (!isPro) {
      questions = questions.slice(0, Math.max(1, 5 - used));
    }

    const newUsed = isPro ? used : Math.min(5, used + questions.length);
    if (!isPro && newUsed !== used) {
      await supabase
        .from('users')
        .update({ free_questions_used: newUsed })
        .eq('id', user.id);
    }

    return res.status(200).json({
      questions,
      free_questions_used: newUsed,
      isPro
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load questions' });
  }
}
