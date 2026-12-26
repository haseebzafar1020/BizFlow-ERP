// This page lists database dumps and lets the user create or download one.
// It calls /api/backups and tracks the backup list, progress, and errors.
import { useEffect, useState } from 'react';
import api from '../api/client';

const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

// Read an API error from JSON or from the file response used by downloads.
async function getApiError(error, fallback) {
  let data = error.response?.data;
  if (typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      data = JSON.parse(await data.text());
    } catch {
      return fallback;
    }
  }
  return data?.error || fallback;
}

// Show a dump's byte size in a short unit for the table.
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let unitIndex = -1;
  do {
    size /= 1024;
    unitIndex += 1;
  } while (size >= 1024 && unitIndex < units.length - 1);
  return `${size.toFixed(1)} ${units[unitIndex]}`;
}

// The page shows backup date and size; its state tracks listing and file actions.
export default function Backup() {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [error, setError] = useState('');

  // GET /backups refreshes the list after page load and after a new dump.
  const loadBackups = async () => {
    try {
      const response = await api.get('/backups');
      setBackups(response.data);
      setError('');
    } catch (err) {
      setError(await getApiError(err, 'Could not load backups'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBackups();
  }, []);

  // POST /backups creates a dump, then reloads the list.
  const createNow = async () => {
    setCreating(true);
    setError('');
    try {
      await api.post('/backups');
      await loadBackups();
    } catch (err) {
      setError(await getApiError(err, 'Could not create backup'));
    } finally {
      setCreating(false);
    }
  };

  // Download the selected dump as a browser file without navigating away.
  const download = async (backup) => {
    setDownloading(backup.name);
    setError('');
    try {
      const response = await api.get(
        `/backups/${encodeURIComponent(backup.name)}/download`,
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = backup.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(await getApiError(err, 'Could not download backup'));
    } finally {
      setDownloading('');
    }
  };

  const newestAt = backups.length ? Date.parse(backups[0].created_at) : NaN;
  const showWarning =
    !loading && (!Number.isFinite(newestAt) || Date.now() - newestAt > TWO_DAYS_MS);

  return (
    <div>
      <div className="page-header">
        <h2>Backups</h2>
        <button type="button" onClick={createNow} disabled={creating}>
          {creating ? 'Creating backup...' : 'Backup now'}
        </button>
      </div>

      {showWarning && (
        <div
          role="alert"
          style={{
            background: '#fff3cd',
            border: '1px solid #ffecb5',
            borderRadius: 6,
            color: '#664d03',
            marginBottom: 16,
            padding: 12,
          }}
        >
          {backups.length
            ? 'The newest backup is more than 2 days old.'
            : 'No backups found. Create a backup now.'}
        </div>
      )}

      {error && <p className="error-text">{error}</p>}

      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Size</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {backups.map((backup) => (
            <tr key={backup.name}>
              <td>{new Date(backup.created_at).toLocaleString()}</td>
              <td>{formatSize(backup.size)}</td>
              <td className="num">
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => download(backup)}
                  disabled={downloading === backup.name}
                >
                  {downloading === backup.name ? 'Downloading...' : 'Download'}
                </button>
              </td>
            </tr>
          ))}
          {backups.length === 0 && (
            <tr>
              <td colSpan="3">{loading ? 'Loading backups...' : 'No backups found.'}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
