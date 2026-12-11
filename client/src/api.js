async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new Error(data?.error || 'The API could not complete the request.');
  }
  return data;
}

function send(type, file, signal) {
  const body = new FormData();
  body.append('file', file);
  return request(`/api/analyze/${type}`, { method: 'POST', body, signal });
}

export const api = {
  stats: () => request('/api/stats'),
  history: () => request('/api/history'),
  del: id => request(`/api/history/${id}`, { method: 'DELETE' }),
  image: (file, signal) => send('image', file, signal),
  video: (file, signal) => send('video', file, signal),
};
