import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import multer from 'multer';

const app = express();
app.use(cors());
const upload = multer({ limits: { fileSize: 100 * 1024 * 1024, files: 1, parts: 2 } });
const detectorUrl = new URL('/api/analyze', process.env.DETECTOR_URL || 'http://127.0.0.1:8001');
const history = [];
let pending = 0;
const verdicts = {
  likely_real: 'Likely Real',
  likely_ai: 'Likely AI-Generated',
  uncertain: 'Inconclusive',
};

app.get('/api/stats', (_req, res) => {
  const now = new Date();
  const activity = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setUTCDate(now.getUTCDate() - (6 - index));
    return {
      day: date.toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }),
      n: history.filter(record => record.date === date.toISOString().slice(0, 10)).length,
    };
  });
  res.json({
    total: history.length,
    authentic: history.filter(record => record.result === verdicts.likely_real).length,
    suspicious: history.filter(record => record.result === verdicts.likely_ai).length,
    pending,
    activity,
  });
});

app.get('/api/history', (_req, res) => res.json(history));
app.delete('/api/history/:id', (req, res) => {
  const index = history.findIndex(record => record.id === req.params.id);
  if (index !== -1) history.splice(index, 1);
  res.json({ ok: true });
});

app.post('/api/analyze/:type', upload.single('file'), async (req, res) => {
  const { type } = req.params;
  if (type !== 'image' && type !== 'video') return res.status(404).json({ error: 'Unknown media type' });
  if (!req.file?.size) return res.status(400).json({ error: 'Choose a nonempty file.' });

  const start = performance.now();
  const form = new FormData();
  form.append('file', new Blob([req.file.buffer], { type: req.file.mimetype }), req.file.originalname);
  pending += 1;
  try {
    const response = await fetch(detectorUrl, {
      method: 'POST', body: form, signal: AbortSignal.timeout(180_000),
    });
    const analysis = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: analysis.error || 'Analysis failed.' });
    if (analysis.media_type !== type) {
      return res.status(422).json({ error: `Choose a supported ${type} file for this screen.` });
    }
    const result = Object.hasOwn(verdicts, analysis.verdict) && verdicts[analysis.verdict];
    if (!result || !Number.isFinite(analysis.ai_percentage)) {
      return res.status(502).json({ error: 'The detector returned an invalid score.' });
    }
    const processingSeconds = ((performance.now() - start) / 1000).toFixed(1);
    history.unshift({
      id: randomUUID(),
      name: req.file.originalname,
      type: type === 'image' ? 'Image' : 'Video',
      date: new Date().toISOString().slice(0, 10),
      result,
      aiPercentage: analysis.ai_percentage,
      method: analysis.method,
      calibrated: analysis.calibrated === true,
      processingSeconds,
      segments: analysis.segments,
    });
    return res.json({ ...analysis, result, processingSeconds });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError';
    return res.status(timedOut ? 504 : 502).json({
      error: timedOut ? 'The detector took too long to respond.' : 'The detector is unavailable.',
    });
  } finally {
    pending -= 1;
  }
});

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      error: tooLarge ? 'The file exceeds 100 MiB.' : 'Send one file per upload.',
    });
  }
  res.status(500).json({ error: 'The upload failed.' });
});

app.listen(8000, '127.0.0.1', () => console.log('API on http://127.0.0.1:8000'));
