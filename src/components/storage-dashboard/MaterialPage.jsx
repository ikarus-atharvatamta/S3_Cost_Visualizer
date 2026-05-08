import React, { useState, useEffect } from 'react';
import axios from 'axios';
import StorageBarChart from './StorageBarChart';
import CostBarChart from './CostBarChart';
import SyncButton from './SyncButton';
import Loading from './Loading';
import './InnerPage.css';

const MaterialPage = ({ apiBaseUrl, org, matDir, group, demoMode = false }) => {
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(!demoMode);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!demoMode) {
      fetchMaterials();
    }
  }, [org, matDir, group, demoMode]);

  const fetchMaterials = async () => {
    setLoading(true);
    setError(null);

    try {
      const orgId = org.id || org.organizationId;
      const matDirId = matDir.id;
      const groupId = group.id;
      console.log(`Fetching materials for orgId: ${orgId}, matDirId: ${matDirId}, groupId: ${groupId}`);
      console.log(`API URL: ${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups/${groupId}/materials`);
      const response = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups/${groupId}/materials`);
      console.log('Materials response:', response.data);
      setMaterials(response.data);
    } catch (err) {
      console.error('Error fetching materials:', err);
      console.error('Error response:', err.response?.data);
      console.error('Error status:', err.response?.status);
      setError('Failed to fetch materials');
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
    setMaterials(prev => prev.map(material => material.id === itemId ? { ...material, lastSynced } : material));

    // Fetch updated material details to get new size data
    const orgId = org.id || org.organizationId;
    const matDirId = matDir.id;
    const groupId = group.id;
    axios.get(`${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDirId}/groups/${groupId}/materials`)
      .then(res => {
        setMaterials(res.data);
      })
      .catch(err => console.error('Failed to fetch updated materials:', err));
  };

  const orgId = org.id || org.organizationId;
  const matDirId = matDir.id;
  const groupId = group.id;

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

  const createMaterialDetails = () => {
    return Object.fromEntries(
      materials.map(m => [m.id, {
        orgSize: m.materialSize || 0,
        projectdirs: { default: { directorySize: m.materialSize || 0 } },
        materialDirs: {},
        lastSynced: m.lastSynced
      }])
    );
  };

  const materialDetails = createMaterialDetails();

  const filteredMaterials = materials.filter(material =>
    material.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="inner-page">
      <div className="page-header-with-toggle">
        <h1 className="page-title">Materials in {group.name}</h1>
      </div>

      {filteredMaterials.length > 0 && (
        <div className="charts-grid">
          <StorageBarChart data={filteredMaterials} details={materialDetails} />
          <CostBarChart data={filteredMaterials} details={materialDetails} />
        </div>
      )}

      <div className="data-card full-height">
        <div className="card-header">
          <h2 className="card-title">Materials</h2>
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
                <th>Material Size</th>
                <th>Last Synced</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMaterials.map((material) => (
                <tr key={material.id}>
                  <td className="table-name">{material.name}</td>
                  <td>{formatBytes(material.materialSize || 0)}</td>
                  <td className="table-date">
                    {formatDateTimeIST(material.lastSynced)}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <SyncButton
                      apiBaseUrl={apiBaseUrl}
                      syncEndpoint={`/api/sync/material/${orgId}/${matDirId}/${groupId}/${material.id}`}
                      syncData={{ materialName: material.name }}
                      itemId={material.id}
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

export default MaterialPage;
