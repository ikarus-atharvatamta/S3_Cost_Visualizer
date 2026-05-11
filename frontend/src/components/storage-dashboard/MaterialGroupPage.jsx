import React, { useState, useEffect } from 'react';
import axios from 'axios';
import StorageBarChart from './StorageBarChart';
import CostBarChart from './CostBarChart';
import SyncButton from './SyncButton';
import Loading from './Loading';
import './InnerPage.css';

const MaterialGroupPage = ({ apiBaseUrl, org, matDir, onGroupClick, demoMode = false }) => {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(!demoMode);
  const [loadingCountIds, setLoadingCountIds] = useState(new Set());
  const [counts, setCounts] = useState({});
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!demoMode) fetchGroups();
  }, [org, matDir, demoMode]);

  const removeLoadingCount = (id) =>
    setLoadingCountIds(prev => { const n = new Set(prev); n.delete(id); return n; });

  const fetchMaterialCounts = (orgId, matDirId, groupsList) => {
    setLoadingCountIds(new Set(groupsList.map(g => g.id)));
    groupsList.forEach(async (group) => {
      try {
        const res = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups/${group.id}/materials`);
        setCounts(prev => ({ ...prev, [group.id]: res.data.length }));
      } catch {
        setCounts(prev => ({ ...prev, [group.id]: 0 }));
      } finally {
        removeLoadingCount(group.id);
      }
    });
  };

  const fetchGroups = async () => {
    setLoading(true);
    setError(null);
    setCounts({});

    try {
      const orgId = org.id || org.organizationId;
      const matDirId = matDir.id;
      const response = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups`);
      const groupsList = response.data;
      setGroups(groupsList);
      setLoading(false);

      fetchMaterialCounts(orgId, matDirId, groupsList);
    } catch (err) {
      setError('Failed to fetch material groups');
      setLoading(false);
      console.error(err);
    }
  };

  if (loading && !demoMode) return <Loading />;

  if (error && !demoMode) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text)' }}>
        {error}
      </div>
    );
  }

  const handleItemSynced = (itemId, lastSynced) => {
    setGroups(prev => prev.map(g => g.id === itemId ? { ...g, lastSynced } : g));

    const orgId = org.id || org.organizationId;
    const matDirId = matDir.id;
    axios.get(`${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups`)
      .then(res => {
        setGroups(res.data);
        // Re-fetch count for synced group
        removeLoadingCount(itemId);
        fetchMaterialCounts(orgId, matDirId, [{ id: itemId }]);
      })
      .catch(err => console.error('Failed to fetch updated material groups:', err));
  };

  const orgId = org.id || org.organizationId;
  const matDirId = matDir.id;

  const groupDetails = Object.fromEntries(
    groups.map(g => [g.id, {
      orgSize: g.groupSize || 0,
      projectdirs: { default: { directorySize: g.groupSize || 0 } },
      materialDirs: {},
      lastSynced: g.lastSynced
    }])
  );

  const filteredGroups = groups.filter(g =>
    g.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDateTimeIST = (isoString) => {
    if (!isoString) return 'Never';
    return new Date(isoString).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    });
  };

  return (
    <div className="inner-page">
      <div className="page-header-with-toggle">
        <h1 className="page-title">Material Groups in {matDir.name}</h1>
      </div>

      {filteredGroups.length > 0 && (
        <div className="charts-grid">
          <StorageBarChart data={filteredGroups} details={groupDetails} />
          <CostBarChart data={filteredGroups} details={groupDetails} />
        </div>
      )}

      <div className="data-card full-height">
        <div className="card-header">
          <h2 className="card-title">Material Groups</h2>
          <div className="search-wrapper">
            <input
              type="text"
              className="search-input"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Materials</th>
                <th>Group Size</th>
                <th>Last Synced</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredGroups.map((group) => {
                const isLoadingCount = loadingCountIds.has(group.id);
                return (
                  <tr key={group.id} onClick={() => onGroupClick(group)} className="clickable">
                    <td className="table-name link">{group.name}</td>
                    <td>{isLoadingCount ? <span className="cell-spinner" /> : (counts[group.id] ?? 0)}</td>
                    <td>{formatBytes(group.groupSize || 0)}</td>
                    <td className="table-date">{formatDateTimeIST(group.lastSynced)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <SyncButton
                        apiBaseUrl={apiBaseUrl}
                        syncEndpoint={`/api/sync/matgroup/${orgId}/${matDirId}/${group.id}`}
                        syncData={{ groupName: group.name }}
                        itemId={group.id}
                        onItemSynced={handleItemSynced}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MaterialGroupPage;
