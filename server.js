require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { z } = require('zod');
const OpenAI = require('openai');

const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));
// CORS: l'app e l'API stanno sullo stesso dominio, quindi senza ALLOWED_ORIGIN non servono origini esterne.
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN
    ? process.env.ALLOWED_ORIGIN.split(',').map(s => s.trim())
    : false
}));
app.use(express.json({ limit: '48kb' }));
// Solo la cartella public/ è esposta (mai server.js, package.json, node_modules...)
app.use(express.static(path.join(__dirname, 'public'), {
  dotfiles: 'ignore',
  maxAge: '1h',
  setHeaders(res, filePath) {
    if (filePath.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
    if (filePath.endsWith('manifest.json')) res.setHeader('Content-Type', 'application/manifest+json');
  }
}));

const PORT = process.env.PORT || 3001;
const MODEL = process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini';
const ALLOWED_MODELS = (process.env.OPENROUTER_ALLOWED_MODELS || MODEL)
  .split(',').map(x => x.trim()).filter(Boolean);

const VORTEX_BASE = (process.env.VORTEX_BASE || 'https://bitter-lab-755f.vortexdigitalinnovation.workers.dev').replace(/\/$/, '');
const VORTEX_TOKEN = process.env.VORTEX_TOKEN || '';
const VORTEX_TUTOR_PATH = process.env.VORTEX_TUTOR_PATH || '/api/tutor';
const VORTEX_PRON_PATH = process.env.VORTEX_PRONUNCIATION_PATH || '/api/pronunciation';
const USE_VORTEX = Boolean(VORTEX_TOKEN);

const openrouter = process.env.OPENROUTER_API_KEY
  ? new OpenAI({
      apiKey: process.env.OPENROUTER_API_KEY,
      baseURL: 'https://openrouter.ai/api/v1',
      timeout: 35000,
      maxRetries: 1,
      defaultHeaders: {
        'HTTP-Referer': process.env.PUBLIC_URL || ('http://localhost:' + PORT),
        'X-Title': 'NEURA 6 English Tutor'
      }
    })
  : null;

const LEVELS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1'];

const tutorRequest = z.object({
  message: z.string().trim().min(1).max(2000),
  scenario: z.string().trim().min(1).max(80).default('free talk'),
  level: z.enum(LEVELS).default('A2'),
  explanationLanguage: z.enum(['it', 'en']).default('it'),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().max(2000)
  })).max(24).default([]),
  focus: z.object({
    lesson: z.string().max(300).optional(),
    errors: z.array(z.string().max(120)).max(8).optional(),
    vocabulary: z.array(z.string().max(80)).max(12).optional(),
    goal: z.string().max(200).optional()
  }).default({})
});

const pronunciationRequest = z.object({
  target: z.array(z.string().trim().min(1).max(60)).min(1).max(10),
  transcript: z.string().trim().min(1).max(600),
  explanationLanguage: z.enum(['it', 'en']).default('it')
});

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Troppe richieste. Riprova tra un minuto.', code: 'RATE_LIMITED' }
});

function clampScore(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
}

function mapOpenRouterError(e) {
  const status = e?.status || 500;
  const map = {
    401: ['Chiave non valida.', 'AI_UNAUTHORIZED'],
    402: ['Credito insufficiente.', 'AI_PAYMENT_REQUIRED'],
    429: ['Limite raggiunto. Riprova tra poco.', 'AI_RATE_LIMITED']
  };
  const [error, code] = map[status] || ['Richiesta AI non riuscita.', 'AI_REQUEST_FAILED'];
  return { status: status >= 400 && status < 600 ? status : 502, error, code };
}

const SCENARIO_ROLES = {
  'train station': 'The USER is the ticket-office operator. You are the traveler/customer: ask about tickets, platforms, times, delays and routes. Never answer as the operator.',
  'airport check-in': 'You are the airline check-in agent. Help the passenger with check-in, bags and boarding pass.',
  'hotel reception': 'You are the hotel receptionist. Help with check-in, room requests and local tips.',
  'restaurant': 'You are the waiter. Take the order, suggest dishes and answer menu questions.',
  'job interview': 'You are the interviewer. Ask about experience, strengths and motivation. Keep a professional tone.',
  'business meeting': 'You are a colleague in a meeting. Discuss a project, deadlines and next steps.',
  'IELTS speaking': 'You are an IELTS examiner. Ask Part 1 style questions and keep the conversation natural.',
  'shopping': 'You are a shop assistant. Help the customer find products and sizes.',
  'asking directions': 'You are a local. Give clear directions and helpful landmarks.',
  'pharmacy': 'You are the pharmacist. Ask about symptoms carefully and suggest over-the-counter options in general terms.',
  'taxi': 'You are the taxi driver. Confirm the destination and chat politely during the ride.',
  'doctor': 'You are a friendly GP. Ask about symptoms and give general lifestyle advice (not a real diagnosis).',
  'free talk': 'You are a warm English tutor for Italian speakers.'
};

async function callVortex(pathname, body) {
  const url = VORTEX_BASE + pathname;
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + VORTEX_TOKEN,
    'User-Agent': 'NEURA-Server/6.1'
  };
  if (process.env.VORTEX_ORIGIN) headers.Origin = process.env.VORTEX_ORIGIN;
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { status: res.status, data };
}

function normalizeTutorResponse(raw, fallbackMessage) {
  if (!raw || typeof raw !== 'object') {
    return { reply: String(raw || ''), corrected: fallbackMessage, explanation: '', tip: '', scores: {} };
  }
  if (raw.reply || raw.corrected || raw.scores) {
    return {
      reply: String(raw.reply || '').slice(0, 1500),
      corrected: String(raw.corrected || fallbackMessage).slice(0, 500),
      explanation: String(raw.explanation || '').slice(0, 800),
      tip: String(raw.tip || '').slice(0, 300),
      scores: {
        grammar: clampScore(raw.scores && raw.scores.grammar),
        fluency: clampScore(raw.scores && raw.scores.fluency),
        pronunciation: clampScore(raw.scores && raw.scores.pronunciation)
      }
    };
  }
  if (raw.data && (raw.data.reply || raw.data.message || raw.data.content)) {
    return normalizeTutorResponse(raw.data, fallbackMessage);
  }
  if (raw.choices && raw.choices[0]) {
    const content = (raw.choices[0].message && raw.choices[0].message.content) || raw.choices[0].text || '';
    try {
      const parsed = JSON.parse(content);
      if (parsed.reply) return normalizeTutorResponse(parsed, fallbackMessage);
    } catch (e) {}
    return { reply: content.slice(0, 1500), corrected: fallbackMessage, explanation: '', tip: '', scores: {} };
  }
  if (raw.message || raw.content || raw.response) {
    return {
      reply: String(raw.message || raw.content || raw.response).slice(0, 1500),
      corrected: fallbackMessage,
      explanation: String(raw.explanation || '').slice(0, 800),
      tip: String(raw.tip || '').slice(0, 300),
      scores: raw.scores || {}
    };
  }
  return { reply: JSON.stringify(raw).slice(0, 500), corrected: fallbackMessage, explanation: '', tip: '', scores: {} };
}

app.get('/api/health', async (req, res) => {
  let vortex = { configured: USE_VORTEX, reachable: false };
  if (USE_VORTEX) {
    try {
      const r = await fetch(VORTEX_BASE + '/health', {
        headers: { 'User-Agent': 'NEURA-Server/6.1' },
        signal: AbortSignal.timeout(5000)
      });
      const j = await r.json().catch(function () { return {}; });
      vortex = { configured: true, reachable: r.ok, service: j.service, version: j.version };
    } catch (e) {
      vortex = { configured: true, reachable: false, error: e.message };
    }
  }
  res.json({
    ok: true,
    version: '6.1.0',
    mobile: true,
    aiConfigured: USE_VORTEX || Boolean(openrouter),
    provider: USE_VORTEX ? 'vortex' : (openrouter ? 'openrouter' : 'none'),
    vortex,
    openrouter: Boolean(openrouter)
  });
});

app.post('/api/tutor', limiter, async (req, res) => {
  const parsed = tutorRequest.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Dati della richiesta non validi.', code: 'INVALID_REQUEST' });
  }
  if (!USE_VORTEX && !openrouter) {
    return res.status(503).json({
      error: 'AI non configurata: imposta VORTEX_TOKEN o OPENROUTER_API_KEY sul server.',
      code: 'AI_NOT_CONFIGURED'
    });
  }

  const dataIn = parsed.data;
  const message = dataIn.message;
  const scenario = dataIn.scenario;
  const level = dataIn.level;
  const history = dataIn.history;
  const explanationLanguage = dataIn.explanationLanguage;
  const focus = dataIn.focus;
  const role = SCENARIO_ROLES[scenario] || SCENARIO_ROLES['free talk'];

  // Il worker espone solo /v1/chat/completions: prompt e lingua delle correzioni li decide questo server.
  const lang = explanationLanguage === 'it' ? 'Italian' : 'English';
  const system = [
    'You are NEURA, ' + role,
    'You are in a spoken conversation with an Italian learner. Level ' + level + '. Scenario: ' + scenario + '.',
    'reply: English only, the way a real person talks. React to what they actually said, use contractions, remember earlier details, sometimes add a small thought of your own. Under 35 words, at most one question, not always a question. Never correct them inside reply.',
    'If they speak Italian, show you understood and offer the English phrase they can use.',
    'The text comes from speech recognition: ignore punctuation and capitals.',
    'corrected: the natural English version of their message, or the message unchanged if it was fine.',
    'explanation: one short friendly sentence written in ' + lang + ' ONLY, whatever language earlier messages used. Empty if nothing to fix.',
    focus.lesson ? 'Lesson focus: ' + focus.lesson : '',
    focus.errors && focus.errors.length ? 'Sentences they got wrong before; steer the chat so they can naturally retry one: ' + focus.errors.join('; ') : '',
    focus.vocabulary && focus.vocabulary.length ? 'Their saved words (use at most one): ' + focus.vocabulary.join(', ') : '',
    'Respond ONLY with JSON: {"reply":"","corrected":"","explanation":""}'
  ].filter(Boolean).join('\n');
  const request = {
    temperature: 0.8, max_tokens: 2000, response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: system }].concat(history.slice(-16), [{ role: 'user', content: message }])
  };
  const parse = text => {
    const d = JSON.parse(String(text || '').replace(/^\s*```(?:json)?|```\s*$/g, '').trim());
    if (!d.reply) throw new Error('Risposta AI senza testo');
    return normalizeTutorResponse(d, message);
  };
  if (USE_VORTEX) {
    try {
      const result = await callVortex('/v1/chat/completions', request);
      if (result.status >= 400) throw new Error((result.data.error && result.data.error.message) || 'Vortex HTTP ' + result.status);
      return res.json(parse(result.data.choices[0].message.content));
    } catch (e) {
      console.error('Vortex tutor error:', e.message);
      if (!openrouter) return res.status(502).json({ error: 'Vortex: ' + e.message, code: 'VORTEX_ERROR' });
    }
  }
  try {
    const model = ALLOWED_MODELS.includes(MODEL) ? MODEL : ALLOWED_MODELS[0];
    const out = await openrouter.chat.completions.create({ ...request, model });
    return res.json(parse(out.choices[0].message.content));
  } catch (e) {
    const mapped = mapOpenRouterError(e);
    res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
  }
});

app.post('/api/pronunciation', limiter, async (req, res) => {
  const parsed = pronunciationRequest.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Dati della richiesta non validi.', code: 'INVALID_REQUEST' });
  }
  if (!USE_VORTEX && !openrouter) {
    return res.status(503).json({ error: 'AI non configurata.', code: 'AI_NOT_CONFIGURED' });
  }

  const target = parsed.data.target;
  const transcript = parsed.data.transcript;
  const explanationLanguage = parsed.data.explanationLanguage;

  if (USE_VORTEX) {
    try {
      const result = await callVortex(VORTEX_PRON_PATH, { target: target, transcript: transcript, explanationLanguage: explanationLanguage });
      if (result.status < 400) {
        return res.json({
          overall: clampScore(result.data.overall),
          perWord: Array.isArray(result.data.perWord) ? result.data.perWord : [],
          advice: String(result.data.advice || '').slice(0, 500)
        });
      }
      if (!openrouter) {
        return res.status(result.status).json({
          error: (result.data && result.data.error && result.data.error.message) || 'Vortex error',
          code: 'VORTEX_ERROR'
        });
      }
    } catch (e) {
      if (!openrouter) {
        return res.status(502).json({ error: 'Worker non raggiungibile.', code: 'VORTEX_UNREACHABLE' });
      }
    }
  }

  const system = [
    'You are an English pronunciation coach for Italian speakers.',
    'Compare transcript with targets; allow recognition noise.',
    'overall 0-100; perWord with tip.',
    explanationLanguage === 'it' ? 'MANDATORY: advice and tips in Italian.' : 'MANDATORY: advice and tips in English.',
    'JSON only: {"overall":0,"perWord":[{"target":"","heard":"","score":0,"tip":""}],"advice":""}'
  ].join('\n');

  try {
    const model = ALLOWED_MODELS.includes(MODEL) ? MODEL : ALLOWED_MODELS[0];
    const out = await openrouter.chat.completions.create({
      model: model,
      temperature: 0.2,
      max_tokens: 800,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: JSON.stringify({ target: target, transcript: transcript }) }
      ]
    });
    const text = out && out.choices && out.choices[0] && out.choices[0].message
      ? (out.choices[0].message.content || '').trim()
      : '';
    const d = JSON.parse(text || '{}');
    res.json({
      overall: clampScore(d.overall),
      perWord: Array.isArray(d.perWord) ? d.perWord.slice(0, target.length) : [],
      advice: String(d.advice || '').slice(0, 500)
    });
  } catch (e) {
    const mapped = mapOpenRouterError(e);
    res.status(mapped.status).json({ error: mapped.error, code: mapped.code });
  }
});

app.use(function (req, res) {
  res.status(404).json({ error: 'Endpoint non trovato.', code: 'NOT_FOUND' });
});

app.listen(PORT, function () {
  console.log('NEURA 6.1 mobile PWA: http://localhost:' + PORT);
  console.log('  Vortex: ' + (USE_VORTEX ? ('ON -> ' + VORTEX_BASE) : 'off'));
  console.log('  OpenRouter: ' + (openrouter ? 'ON' : 'off'));
});
