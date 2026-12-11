import { useState } from 'react';
import { api } from '../api';
import { Badge, Drop, Ring, tone, hex } from './parts';
import { useAnalysis } from './useAnalysis';

export default function ImageAnalysis() {
  const { file, url, busy, result, error, pick, run } = useAnalysis(api.image);
  const [dimensions, setDimensions] = useState('');
  function select(file) {
    setDimensions('');
    pick(file);
  }

  return <div className="grid2">
    <div className="card">
      {!file ? <Drop accept=".jpg,.jpeg,.png,.webp" label="JPG, JPEG, PNG or WebP" onFile={select}/> : <>
        <div className="imgbox">
          {url && <img src={url} alt="Uploaded image" onLoad={event => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            setDimensions(`${naturalWidth}×${naturalHeight}`);
          }}/>}
          {busy && <div className="scan"/>}
        </div>
        <p className="mu">{file.name} · {(file.size / 1e6).toFixed(2)} MB{dimensions && ` · ${dimensions}`}</p>
        <div className="row">
          <button className="btn" disabled={busy} onClick={run}>{busy ? 'Analyzing…' : 'Analyze image'}</button>
          <button className="btn o" onClick={() => select(null)}>Remove</button>
        </div>
      </>}
      {error && <p className="sim" role="alert">{error}</p>}
    </div>
    <div className="card">
      <h3>Results</h3>
      {!result ? <p className="mu">Upload an image and select Analyze image.</p> : <>
        <div className="row" style={{ gap: 20 }}>
          <Ring v={result.ai_percentage} color={hex[tone(result.result)]}/>
          <div><Badge r={result.result}/><p className="mu">AI-generated score · {result.real_percentage}% real score</p></div>
        </div>
        <p className="mu">Model {result.model} · {result.processingSeconds}s</p>
        {!result.calibrated && <p className="mu">Uncalibrated model score</p>}
      </>}
    </div>
  </div>;
}
