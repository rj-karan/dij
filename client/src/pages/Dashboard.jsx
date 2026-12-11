import { useEffect, useState } from 'react';
import { ArrowRight, Film, Image } from 'lucide-react';
import { api } from '../api';
import { Badge } from './parts';

const count = new Intl.NumberFormat();

export default function Dashboard({ go }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    Promise.all([api.stats(), api.history()])
      .then(([stats, history]) => {
        if (mounted) setData({ stats, history });
      })
      .catch(() => {
        if (mounted) setError('Could not load the dashboard. Check that the API is running and reload the page.');
      });
    return () => { mounted = false; };
  }, []);

  if (error) return <p className="sim" role="alert">{error}</p>;
  if (!data) return <p className="mu" role="status">Loading dashboard…</p>;

  const { stats, history } = data;
  const inconclusive = Math.max(0, stats.total - stats.authentic - stats.suspicious);
  const realEnd = stats.total ? 100 * stats.authentic / stats.total : 0;
  const aiEnd = stats.total ? 100 * (stats.authentic + stats.suspicious) / stats.total : 0;
  const activityPeak = Math.max(1, ...stats.activity.map(day => day.n));
  const metrics = [
    ['Likely real', stats.authentic, 'var(--chart-primary)'],
    ['Likely AI-generated', stats.suspicious, 'var(--chart-secondary)'],
    ['Inconclusive', inconclusive, 'var(--chart-track)'],
  ];

  return (
    <>
      <div className="dashboard-grid">
        <section className="card dashboard-card" aria-labelledby="result-breakdown">
          <h2 id="result-breakdown">Analysis breakdown</h2>
          <div className="breakdown">
            <div
              className="donut"
              style={{ '--real-end': `${realEnd}%`, '--ai-end': `${aiEnd}%` }}
            >
              <div className="donut-label">
                <strong>{count.format(stats.total)}</strong>
                <span>Analyzed</span>
              </div>
            </div>
            <dl className="metric-list">
              {metrics.map(([label, value, color]) => (
                <div key={label}>
                  <dt><span className="metric-dot" style={{ background: color }} />{label}</dt>
                  <dd>{count.format(value)}</dd>
                </div>
              ))}
              <div className="pending-metric">
                <dt>Pending analysis</dt>
                <dd>{count.format(stats.pending)}</dd>
              </div>
            </dl>
          </div>
        </section>
        <section className="card dashboard-card" aria-labelledby="analysis-activity">
          <div className="section-heading">
            <h2 id="analysis-activity">Analysis activity</h2>
            <span className="mu">Last 7 days</span>
          </div>
          <dl className="activity">
            {stats.activity.map(day => (
              <div key={day.day}>
                <dt>{day.day}</dt>
                <dd>
                  <span className="activity-track" aria-hidden="true">
                    <span style={{ width: `${100 * day.n / activityPeak}%` }} />
                  </span>
                  <span className="activity-count">{count.format(day.n)}</span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="card records-card" aria-labelledby="recent-analysis">
        <div className="section-heading">
          <h2 id="recent-analysis">Recent analysis</h2>
          <button className="text-button" onClick={() => go(3)}>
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
    </>
  );
}
