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
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!demoMode) {
      fetchGroups();
    }
  }, [org, matDir, demoMode]);

  const fetchGroups = async () => {
    setLoading(true);
    setError(null);

    try {
      const orgId = org.id || org.organizationId;
      const matDirId = matDir.id;
      console.log(`Fetching material groups for orgId: ${orgId}, matDirId: ${matDirId}`);
      console.log(`API URL: ${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups`);
      const response = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups`);
      console.log('Material groups response:', response.data);
      setGroups(response.data);
    } catch (err) {
      console.error('Error fetching material groups:', err);
      console.error('Error response:', err.response?.data);
      console.error('Error status:', err.response?.status);
      setError('Failed to fetch material groups');
    } finally {
      setLoading(false);
    }
  };

  if (loading && !demoMode) {
    return <Loading />;
  }

  if (error && !demoMode) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text)' }}>
        {error}
      </div>
    );
  }

  const handleItemSynced = (itemId, lastSynced) => {
    setGroups(prev => prev.map(group => group.id === itemId ? { ...group, lastSynced } : group));

    // Fetch updated material group details to get new size data
    const orgId = org.id || org.organizationId;
    const matDirId = matDir.id;
    axios.get(`${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups`)
      .then(res => {
        setGroups(res.data);
      })
      .catch(err => console.error('Failed to fetch updated material groups:', err));
  };

  const orgId = org.id || org.organizationId;
  const matDirId = matDir.id;

  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDateTimeIST = (isoString) => {
    if (!isoString) return 'Never';
    const date = new Date(isoString);
    return date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
  };

  const createGroupDetails = () => {
    return Object.fromEntries(
      groups.map(g => [g.id, {
        orgSize: g.groupSize || 0,
        projectdirs: { default: { directorySize: g.groupSize || 0 } },
        materialDirs: {},
        lastSynced: g.lastSynced
      }])
    );
  };

  const groupDetails = createGroupDetails();

  const filteredGroups = groups.filter(group =>
    group.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
          <input
            type="text"
            className="search-input"
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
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
              {filteredGroups.map((group) => (
                <tr
                  key={group.id}
                  onClick={() => onGroupClick(group)}
                  className="clickable"
                >
                  <td className="table-name link">{group.name}</td>
                  <td>{group.materialCount || 0}</td>
                  <td>{formatBytes(group.groupSize || 0)}</td>
                  <td className="table-date">
                    {formatDateTimeIST(group.lastSynced)}
                  </td>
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
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MaterialGroupPage;
