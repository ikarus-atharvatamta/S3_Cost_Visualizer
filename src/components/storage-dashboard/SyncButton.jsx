import React, { useState } from 'react';
import axios from 'axios';
import './SyncButton.css';

const SyncButton = ({ apiBaseUrl, syncEndpoint, syncData = {}, itemId, onItemSynced }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSync = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await axios.post(`${apiBaseUrl}${syncEndpoint}`, syncData);

      if (response.data.status === 'success') {
        if (onItemSynced && itemId) {
          onItemSynced(itemId, new Date().toISOString());
        }
      } else {
        setError('Sync failed');
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="sync-button-container">
      <button
        onClick={handleSync}
        disabled={isLoading}
        className={`sync-button ${isLoading ? 'loading' : ''}`}
      >
        {isLoading ? (
          <span className="sync-button-content">
            <span className="sync-spinner" />
            Syncing...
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
