import { useEffect, useRef, useState } from 'react';

export function useAnalysis(analyze) {
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const request = useRef(null);

  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [file]);

  useEffect(() => () => request.current?.abort(), []);

  function pick(nextFile) {
    request.current?.abort();
    setFile(nextFile);
    setResult(null);
    setError('');
    setBusy(false);
  }

  async function run() {
    if (!file || busy) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setResult(null);
    setError('');
    try {
      const data = await analyze(file, controller.signal);
      if (!controller.signal.aborted) setResult(data);
    } catch (error) {
      if (!controller.signal.aborted) setError(error.message);
    } finally {
      if (request.current === controller && !controller.signal.aborted) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return { file, url, busy, result, error, pick, run };
}
