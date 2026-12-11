import { useEffect, useState } from 'react';
import { ArrowRight, Clock3, Film, Image, Layers3, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import { Badge } from './parts';

const count = new Intl.NumberFormat();
const share = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

export default function Dashboard({ go }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    async function refresh() {
      try {
        const [stats, history] = await Promise.all([api.stats(), api.history()]);
        if (mounted) {
          setData({ stats, history });
          setError('');
        }
      } catch {
        if (mounted) setError('The analysis API is unavailable. Check that the local app is running.');
      }
    }
    refresh();
    const interval = setInterval(refresh, 10000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const { stats, history } = data ?? {};
  const inconclusive = stats ? Math.max(0, stats.total - stats.authentic - stats.suspicious) : 0;

  return (<>
    <section className="workspace-hero" aria-labelledby="workspace-title">
      <div className="hero-copy">
        <h1 id="workspace-title">DeepFake Shield</h1>
        <p>Analyze images and videos, review model scores, and track your results.</p>
        <div className="page-actions">
          <button className="btn" onClick={() => go('image')}><Image size={16} /> Analyze image <ArrowRight size={15} /></button>
          <button className="btn o" onClick={() => go('video')}><Film size={16} /> Analyze video</button>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="hero-orbit orbit-outer" />
        <div className="hero-orbit orbit-inner" />
        <div className="hero-shield"><ShieldCheck size={116} strokeWidth={1.25} /></div>
      </div>
    </section>

    {error && <p className="sim" role="alert">{error}</p>}
    {!data ? !error && <p role="status" className="mu">Loading dashboard…</p> : <>
      <div className="stat-grid">
        {[
          ['Total media analyzed', stats.total, 'Completed analyses', Layers3, 'blue'],
          ['Likely authentic', stats.authentic, 'Real-media verdicts', ShieldCheck, 'green'],
          ['Suspicious media', stats.suspicious, 'AI-generated verdicts', ShieldAlert, 'amber'],
          ['Pending analysis', stats.pending, 'Requests being processed', Clock3, 'purple'],
        ].map(([label, value, detail, Icon, color]) => (
          <section className="card stat-card" key={label}>
            <span className={`stat-icon ${color}`}><Icon size={20} aria-hidden="true" /></span>
            <h2>{label}</h2>
            <strong>{count.format(value)}</strong>
            <p>{detail}</p>
          </section>
        ))}
      </div>

      <section className="classification" aria-label="Classification breakdown">
        <h2>Classification breakdown</h2>
        {[
          ['Likely authentic', stats.authentic, 'green'],
          ['Suspicious', stats.suspicious, 'amber'],
          ['Inconclusive', inconclusive, 'purple'],
        ].map(([label, value, color]) => (
          <div key={label}>
            <span><i className={`classification-dot ${color}`} />{label}</span>
            <strong>{stats.total ? share.format(value / stats.total) : '—'}</strong>
            <small>{count.format(value)} analyses</small>
          </div>
        ))}
      </section>

      <section className="card workspace-chart" aria-labelledby="analysis-activity">
        <div className="section-heading"><h2 id="analysis-activity">Analysis activity</h2><span className="mu">Last 7 days · UTC</span></div>
        <div aria-hidden="true">
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={stats.activity} barCategoryGap="45%" margin={{ top: 12, right: 12, left: -20, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
              <YAxis allowDecimals={false} domain={[0, 'auto']} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
              <Tooltip cursor={{ fill: 'var(--subtle)' }} contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              <Bar dataKey="n" name="Analyses" fill="var(--chart-primary)" radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="visually-hidden">{stats.activity.map(day => `${day.day}: ${day.n}`).join(', ')}</p>
      </section>

      <section className="card records-card" aria-labelledby="recent-analysis">
        <div className="section-heading">
          <h2 id="recent-analysis">Recent analysis</h2>
          <button className="text-button" onClick={() => go('history')}>
            View history <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
        {history.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th scope="col">File</th><th scope="col">Type</th><th scope="col">Date</th><th scope="col">Result</th><th scope="col" className="numeric">AI score</th></tr>
              </thead>
              <tbody>
                {history.slice(0, 6).map(record => {
                  const FileIcon = record.type === 'Video' ? Film : Image;
                  return (
                    <tr key={record.id}>
                      <td><span className="file-cell"><span className="file-icon"><FileIcon size={15} aria-hidden="true" /></span>{record.name}</span></td>
                      <td>{record.type}</td>
                      <td>{record.date}</td>
                      <td><Badge r={record.result} /></td>
                      <td className="numeric">{record.aiPercentage}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="table-empty mu">No analyses yet. Choose Analyze image or Analyze video to get started.</p>}
      </section>
    </>}
  </>
  );
}
