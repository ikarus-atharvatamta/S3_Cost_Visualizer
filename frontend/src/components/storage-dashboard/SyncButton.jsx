import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { getSocket } from '../../socket';
import './SyncButton.css';

// Maps raw stdout lines from sync_sizes.js to friendly UI labels
const FRIENDLY_LABELS = [
  { match: 'Scanning S3 bucket',        label: 'Scanning S3...' },
  { match: 'Using S3 prefix',           label: 'Scanning S3...' },
  { match: 'Processed ',                label: (line) => {
    const m = line.match(/Processed ([\d,]+) objects/);
    return m ? `Reading objects (${m[1]})...` : 'Reading objects...';
  }},
  { match: 'Total objects scanned',     label: 'Computing sizes...' },
  { match: 'Writing sizes to entity',   label: 'Updating DynamoDB...' },
  { match: 'Writing sizes for org',     label: 'Updating records...' },
  { match: 'Progress:',                 label: (line) => {
    const m = line.match(/Progress:\s*(\d+)\/(\d+)/);
    return m ? `Updating records (${m[1]}/${m[2]})...` : 'Updating records...';
  }},
  { match: 'Write complete',            label: 'Finalizing...' },
];

const parseLabel = (line) => {
  for (const { match, label } of FRIENDLY_LABELS) {
    if (line.includes(match)) {
      return typeof label === 'function' ? label(line) : label;
    }
  }
  return null;
};

const SyncButton = ({ apiBaseUrl, syncEndpoint, syncData = {}, itemId, onItemSynced }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [logLabel, setLogLabel] = useState('Starting...');
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isLoading) return;

    const socket = getSocket(apiBaseUrl);
    if (!socket.connected) socket.connect();
    socket.emit('join:sync', itemId);

    const onLog = ({ orgId, message }) => {
      if (orgId !== itemId) return;
      const friendly = parseLabel(message);
      if (friendly) setLogLabel(friendly);
    };

    const onDone = ({ orgId }) => {
      if (orgId !== itemId) return;
      if (onItemSynced) onItemSynced(itemId, new Date().toISOString());
      setIsLoading(false);
      setLogLabel('Starting...');
    };

    const onError = ({ orgId, error: errMsg }) => {
      if (orgId !== itemId) return;
      setError(errMsg || 'Sync failed');
      setIsLoading(false);
      setLogLabel('Starting...');
    };

    socket.on('sync:log', onLog);
    socket.on('sync:done', onDone);
    socket.on('sync:error', onError);

    return () => {
      socket.off('sync:log', onLog);
      socket.off('sync:done', onDone);
      socket.off('sync:error', onError);
    };
  }, [isLoading, itemId, apiBaseUrl, onItemSynced]);

  const handleSync = async () => {
    setIsLoading(true);
    setError(null);
    setLogLabel('Starting...');

    try {
      await axios.post(`${apiBaseUrl}${syncEndpoint}`, syncData);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
      setIsLoading(false);
    }
  };

  return (
    <div className="sync-button-container">
      <button
        onClick={isLoading ? undefined : handleSync}
        disabled={isLoading}
        className={`sync-button${isLoading ? ' loading' : ''}`}
      >
        {isLoading ? (
          <span className="sync-button-content">
            <span className="sync-spinner" />
            {logLabel}
          </span>
        ) : (
          'Sync'
        )}
      </button>
      {error && <span className="sync-error">{error}</span>}
    </div>
  );
};

export default SyncButton;
