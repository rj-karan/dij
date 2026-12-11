import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge } from './parts';

export default function History() {
  const [history, setHistory] = useState([]);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [oldestFirst, setOldestFirst] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    api.history()
      .then(records => { if (mounted) setHistory(records); })
      .catch(() => { if (mounted) setError('Could not load analysis history.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  async function remove(id) {
    setError('');
    try {
      await api.del(id);
      setHistory(records => records.filter(record => record.id !== id));
    } catch {
      setError('Could not delete that analysis.');
    }
  }

  const rows = history
    .filter(record => record.name.toLowerCase().includes(query.toLowerCase()) && (!type || record.type === type))
    .sort((first, second) => (oldestFirst ? 1 : -1) * first.date.localeCompare(second.date));

  return (
    <>
      <div className="row">
        <input aria-label="Search by filename" placeholder="Search by filename" value={query} onChange={event => setQuery(event.target.value)} />
        <select aria-label="Filter by media type" value={type} onChange={event => setType(event.target.value)}>
          <option value="">All media</option>
          <option>Image</option>
          <option>Video</option>
        </select>
        <button className="btn o" onClick={() => setOldestFirst(value => !value)}>
          {oldestFirst ? 'Oldest first' : 'Newest first'}
        </button>
      </div>
      {error && <p className="sim" role="alert">{error}</p>}
      <div className="card records-card">
        <div className="table-wrap">
          <table aria-label="Analysis history">
            <thead>
              <tr><th scope="col">File</th><th scope="col">Type</th><th scope="col">Date</th><th scope="col">Result</th><th scope="col" className="numeric">AI score</th><th scope="col">Actions</th></tr>
            </thead>
            <tbody>
              {rows.map(record => (
                <tr key={record.id}>
                  <td>{record.name}</td>
                  <td>{record.type}</td>
                  <td>{record.date}</td>
                  <td><Badge r={record.result} /></td>
                  <td className="numeric">{record.aiPercentage}%</td>
                  <td><button className="link" onClick={() => remove(record.id)} aria-label={`Delete ${record.name}`}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="table-empty mu" role="status">
            {loading ? 'Loading history…' : 'No analyses match.'}
          </p>
        )}
      </div>
    </>
  );
}
