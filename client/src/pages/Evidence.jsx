import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../api';
import { Badge } from './parts';

const methodNames = {
  image_classifier: 'Image classifier',
  temporal_video_classifier: 'Temporal video classifier',
  frame_baseline: 'Sampled-frame model',
};

function saveReport(record) {
  const file = new Blob([JSON.stringify(record, null, 2) + '\n'], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const download = document.createElement('a');
  download.href = url;
  download.download = `deepfake-shield-${record.id}.json`;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function Evidence({ go, mode }) {
  const isReport = mode === 'reports';
  const [records, setRecords] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    api.history()
      .then(rows => { if (mounted) setRecords(rows); })
      .catch(() => { if (mounted) setError('Could not load the analysis history.'); });
    return () => { mounted = false; };
  }, []);

  const record = records?.find(item => item.id === selectedId) ?? records?.[0];

  return <div className="evidence-stack">
    <section className="card evidence-card">
      <h2>{isReport ? 'Session reports' : 'How to read a verdict'}</h2>
      <p className="mu">{isReport
        ? 'Open an analysis from this session and download its recorded result as JSON.'
        : 'The detector assigns an AI score to the entire file. For a video it also returns scores for sampled clips when available. These scores describe the model’s assessment and cannot establish a file’s origin on their own.'}</p>
      {!isReport && <dl className="metric-tiles thresholds">
        <div><dt>Likely real</dt><dd>35% or below</dd></div>
        <div><dt>Inconclusive</dt><dd>Between 35% and 65%</dd></div>
        <div><dt>Likely AI-generated</dt><dd>65% or above</dd></div>
      </dl>}
      {error && <p className="sim" role="alert">{error}</p>}
      {!records && !error && <p className="mu" role="status">Loading analyses…</p>}
      {records?.length === 0 && <div className="row">
        <p className="mu">Run an analysis to view its score and details here.</p>
        <button className="btn o" onClick={() => go('image')}>Analyze image</button>
        <button className="btn o" onClick={() => go('video')}>Analyze video</button>
      </div>}
      {record && <div className="report-controls">
        <label>Analysis
          <select value={record.id} onChange={event => setSelectedId(event.target.value)}>
            {records.map((item, index) => <option value={item.id} key={item.id}>{item.name} · {item.date} · #{records.length - index}</option>)}
          </select>
        </label>
        {isReport && <button className="btn o" onClick={() => saveReport(record)}><Download size={16} /> Download report</button>}
      </div>}
    </section>

    {record && <section className="card evidence-card">
      <div className="section-heading"><h2>{record.name}</h2><Badge r={record.result} /></div>
      <dl className="model-facts evidence-facts">
        <div><dt>AI score</dt><dd>{record.aiPercentage}%</dd></div>
        <div><dt>Detector</dt><dd>{methodNames[record.method] ?? 'Unavailable'}</dd></div>
        <div><dt>Calibration</dt><dd>{record.calibrated === true ? 'Applied' : record.calibrated === false ? 'Uncalibrated' : 'Unavailable'}</dd></div>
        <div><dt>Processing time</dt><dd>{record.processingSeconds == null ? 'Unavailable' : `${record.processingSeconds}s`}</dd></div>
      </dl>
      {record.segments?.length > 0 && <>
        <h3>Sampled clips</h3>
        <div className="table-wrap">
          <table aria-label="Sampled clip scores">
            <thead><tr><th scope="col">Start time</th><th scope="col" className="numeric">Clip AI score</th></tr></thead>
            <tbody>{record.segments.map(clip => <tr key={clip.start_seconds}><td>{clip.start_seconds}s</td><td className="numeric">{clip.ai_percentage}%</td></tr>)}</tbody>
          </table>
        </div>
      </>}
    </section>}
  </div>;
}
