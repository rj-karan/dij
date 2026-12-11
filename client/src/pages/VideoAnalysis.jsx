import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../api';
import { Badge, Drop, Ring, tone, hex } from './parts';
import { useAnalysis } from './useAnalysis';

export default function VideoAnalysis() {
  const { file, url, busy, result, error, pick, run } = useAnalysis(api.video);
  const [selected, setSelected] = useState(0);
  const clips = result?.segments || [];
  const selectedClip = clips[selected];

  return <div className="grid2">
    <div className="card">
      {!file ? <Drop accept=".mp4,.mov,.avi,.webm,.mkv" label="MP4, MOV, AVI, WebM or MKV" onFile={pick}/> : <>
        {url && <video src={url} controls style={{ width: '100%', borderRadius: 14 }}/>}
        <p className="mu">{file.name} · {(file.size / 1e6).toFixed(1)} MB</p>
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => { setSelected(0); run(); }}>
            {busy ? 'Processing…' : 'Analyze video'}
          </button>
          <button className="btn o" onClick={() => pick(null)}>Remove</button>
        </div>
      </>}
      {error && <p className="sim" role="alert">{error}</p>}
    </div>
    <div className="card">
      <h3>Results</h3>
      {!result ? <p className="mu">Video and clip scores appear here after analysis.</p> : <>
        <div className="row" style={{ gap: 20 }}>
          <Ring v={result.ai_percentage} color={hex[tone(result.result)]}/>
          <div><Badge r={result.result}/><p className="mu">AI-generated score · {result.real_percentage}% real score</p></div>
        </div>
        <p className="mu">{result.method === 'frame_baseline' ? 'Sampled-frame model' : 'Temporal video model'} · {result.processingSeconds}s</p>
        {!result.calibrated && <p className="mu">Uncalibrated model score</p>}
        {selectedClip && <>
          <h4>Clip timeline</h4>
          <div className="frames">
            {clips.map((clip, index) => <button
              key={clip.start_seconds} className={index === selected ? 'sel' : ''}
              style={{ height: `${Math.max(5, clip.ai_percentage)}%`, background: '#00D4C7' }}
              onClick={() => setSelected(index)} aria-label={`Clip at ${clip.start_seconds}s`}
            />)}
          </div>
          <p className="mu">Clip at {selectedClip.start_seconds}s · {selectedClip.ai_percentage}% AI score</p>
          <ResponsiveContainer height={160}>
            <LineChart data={clips}>
              <XAxis dataKey="start_seconds" unit="s" stroke="#94A3B8"/>
              <YAxis domain={[0, 100]} unit="%" stroke="#94A3B8"/>
              <Tooltip/>
              <Line dataKey="ai_percentage" name="AI score (%)" stroke="#00D4C7" strokeWidth={2}/>
            </LineChart>
          </ResponsiveContainer>
        </>}
      </>}
    </div>
  </div>;
}
