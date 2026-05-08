import React, { useState, useEffect } from 'react';
import axios from 'axios';
import StorageBarChart from './StorageBarChart';
import CostBarChart from './CostBarChart';
import SyncButton from './SyncButton';
import Loading from './Loading';
import './LandingPage.css';

const LandingPage = ({ apiBaseUrl, onOrgClick, demoMode = false }) => {
  const [orgs, setOrgs] = useState([]);
  const [orgDetails, setOrgDetails] = useState({});
  const [loading, setLoading] = useState(!demoMode);
  const [error, setError] = useState(null);
  const [hoveredOrgId, setHoveredOrgId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!demoMode) {
      fetchOrgs();
    }
  }, [demoMode]);

  const fetchOrgs = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await axios.get(`${apiBaseUrl}/api/orgs`);
      setOrgs(response.data);

      // Fetch detailed org data for each org
      const details = {};
      for (const org of response.data) {
        try {
          const detailRes = await axios.get(`${apiBaseUrl}/api/orgs/${org.id}`);
          if (detailRes.data) {
            details[org.id] = detailRes.data;
          }
        } catch (err) {
          console.error(`Failed to fetch details for ${org.id}`, err);
        }
      }
      setOrgDetails(details);
    } catch (err) {
      setError('Failed to fetch organizations');
      console.error(err);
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
    setOrgDetails(prev => ({
      ...prev,
      [itemId]: {
        ...prev[itemId],
        lastSynced
      }
    }));

    // Fetch updated org details to get new size data
    axios.get(`${apiBaseUrl}/api/orgs/${itemId}`)
      .then(res => {
        if (res.data) {
          setOrgDetails(prev => ({
            ...prev,
            [itemId]: res.data
          }));
        }
      })
      .catch(err => console.error('Failed to fetch updated org details:', err));
  };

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

  const filteredOrgs = orgs.filter(org =>
    org.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="landing-page">
      <div className="page-header">
        <h1 className="page-title">Organizations</h1>
      </div>

      <div className="charts-grid">
        <StorageBarChart data={filteredOrgs} details={orgDetails} hoveredOrgId={hoveredOrgId} />
        <CostBarChart data={filteredOrgs} details={orgDetails} hoveredOrgId={hoveredOrgId} />
      </div>

      <div className="data-card full-height">
        <div className="card-header">
          <h2 className="card-title">Organizations</h2>
          <input
            type="text"
            className="search-input"
            placeholder="Search organizations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Total Size</th>
                <th>Directories</th>
                <th>Last Synced</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrgs.map((org) => {
                const detail = orgDetails[org.id];
                const dirCount = detail ? Object.keys(detail.projectdirs || {}).length : 0;
                const totalSize = detail ? detail.orgSize || 0 : 0;

                return (
                  <tr
                    key={org.id}
                    onClick={() => onOrgClick(org)}
                    onMouseEnter={() => setHoveredOrgId(org.id)}
                    onMouseLeave={() => setHoveredOrgId(null)}
                    className={`${hoveredOrgId === org.id ? 'active' : ''}`}
                  >
                    <td className="table-name">{org.name}</td>
                    <td>{formatBytes(totalSize)}</td>
                    <td>{dirCount}</td>
                    <td className="table-date">
                      {formatDateTimeIST(detail?.lastSynced)}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <SyncButton
                        apiBaseUrl={apiBaseUrl}
                        syncEndpoint={`/api/sync/org/${org.id}`}
                        syncData={{ orgName: org.name }}
                        itemId={org.id}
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

export default LandingPage;
