import React, { useState, useEffect } from 'react';
import axios from 'axios';
import StorageBarChart from './StorageBarChart';
import CostBarChart from './CostBarChart';
import SyncButton from './SyncButton';
import Loading from './Loading';
import './InnerPage.css';

const DirectoryPage = ({ apiBaseUrl, org, onDirClick, onMatDirClick, demoMode = false }) => {
  const [dirs, setDirs] = useState([]);
  const [matDirs, setMatDirs] = useState([]);
  const [dirDetails, setDirDetails] = useState({});
  const [matDirDetails, setMatDirDetails] = useState({});
  const [loading, setLoading] = useState(!demoMode);
  const [loadingCountIds, setLoadingCountIds] = useState(new Set());
  const [counts, setCounts] = useState({});
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('directories');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!demoMode) fetchDirs();
  }, [org, demoMode]);

  const addLoadingCounts = (ids) =>
    setLoadingCountIds(prev => new Set([...prev, ...ids]));

  const removeLoadingCount = (id) =>
    setLoadingCountIds(prev => { const n = new Set(prev); n.delete(id); return n; });

  const fetchDirCounts = (orgId, dirsList) => {
    addLoadingCounts(dirsList.map(d => d.id));
    dirsList.forEach(async (dir) => {
      try {
        const res = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}/dirs/${dir.id}/products`);
        setCounts(prev => ({ ...prev, [dir.id]: res.data.length }));
      } catch {
        setCounts(prev => ({ ...prev, [dir.id]: 0 }));
      } finally {
        removeLoadingCount(dir.id);
      }
    });
  };

  const fetchMatDirCounts = (orgId, matDirsList) => {
    addLoadingCounts(matDirsList.map(d => d.id));
    matDirsList.forEach(async (matDir) => {
      try {
        const res = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}/matdirs/${matDir.id}/groups`);
        setCounts(prev => ({ ...prev, [matDir.id]: res.data.length }));
      } catch {
        setCounts(prev => ({ ...prev, [matDir.id]: 0 }));
      } finally {
        removeLoadingCount(matDir.id);
      }
    });
  };

  const fetchDirs = async () => {
    setLoading(true);
    setError(null);
    setCounts({});

    try {
      const orgId = org.id || org.organizationId;
      const { data: orgDetail } = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}`);

      const dirsList = [];
      const dirDetailsMap = {};
      Object.entries(orgDetail.projectdirs || {}).forEach(([dirId, dir]) => {
        dirsList.push({ id: dirId, name: dir.name || dirId, directorySize: dir.directorySize || 0, lastSynced: dir.lastSynced });
        dirDetailsMap[dirId] = dir;
      });

      const matDirsList = [];
      const matDirDetailsMap = {};
      Object.entries(orgDetail.materialDirs || {}).forEach(([matDirId, matDir]) => {
        matDirsList.push({ id: matDirId, name: matDir.name || matDirId, directorySize: matDir.materialdirectorySize || 0, lastSynced: matDir.lastSynced });
        matDirDetailsMap[matDirId] = matDir;
      });

      setDirs(dirsList);
      setDirDetails(dirDetailsMap);
      setMatDirs(matDirsList);
      setMatDirDetails(matDirDetailsMap);
      setLoading(false);

      // Lazy-load counts after table is visible
      fetchDirCounts(orgId, dirsList);
      fetchMatDirCounts(orgId, matDirsList);
    } catch (err) {
      setError('Failed to fetch directories');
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
    const orgId = org.id || org.organizationId;
    const isDir = viewMode === 'directories';

    if (isDir) {
      setDirs(prev => prev.map(d => d.id === itemId ? { ...d, lastSynced } : d));
    } else {
      setMatDirs(prev => prev.map(d => d.id === itemId ? { ...d, lastSynced } : d));
    }

    // Re-fetch sizes
    axios.get(`${apiBaseUrl}/api/orgs/${orgId}`)
      .then(res => {
        const orgDetail = res.data;
        const dirsList = [];
        const dirDetailsMap = {};
        Object.entries(orgDetail.projectdirs || {}).forEach(([dirId, dir]) => {
          dirsList.push({ id: dirId, name: dir.name || dirId, directorySize: dir.directorySize || 0, lastSynced: dir.lastSynced });
          dirDetailsMap[dirId] = dir;
        });
        const matDirsList = [];
        const matDirDetailsMap = {};
        Object.entries(orgDetail.materialDirs || {}).forEach(([matDirId, matDir]) => {
          matDirsList.push({ id: matDirId, name: matDir.name || matDirId, directorySize: matDir.materialdirectorySize || 0, lastSynced: matDir.lastSynced });
          matDirDetailsMap[matDirId] = matDir;
        });
        setDirs(dirsList);
        setDirDetails(dirDetailsMap);
        setMatDirs(matDirsList);
        setMatDirDetails(matDirDetailsMap);

        // Re-fetch count for the synced item
        removeLoadingCount(itemId);
        if (isDir) {
          fetchDirCounts(orgId, [{ id: itemId }]);
        } else {
          fetchMatDirCounts(orgId, [{ id: itemId }]);
        }
      })
      .catch(err => console.error('Failed to fetch updated directory details:', err));
  };

  const orgId = org.id || org.organizationId;
  const isDirectoryView = viewMode === 'directories';
  const displayDirs = isDirectoryView ? dirs : matDirs;
  const displayDetails = isDirectoryView ? dirDetails : matDirDetails;
  const countLabel = isDirectoryView ? 'Projects' : 'Material Groups';

  const filteredDirs = displayDirs.filter(dir =>
    dir.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const chartDetails = {};
  displayDirs.forEach(dir => {
    const dirDetail = displayDetails[dir.id];
    chartDetails[dir.id] = {
      orgSize: dir.directorySize || 0,
      projectdirs: dirDetail?.projects ? { default: { directorySize: dir.directorySize, projects: dirDetail.projects } } : {},
      materialDirs: dirDetail?.materialgroups ? { default: { materialdirectorySize: dir.directorySize, materialgroups: dirDetail.materialgroups } } : {},
      lastSynced: dir.lastSynced
    };
  });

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
        <h1 className="page-title">Directories in {org.name}</h1>
        <div className="view-toggle">
          <button onClick={() => setViewMode('directories')} className={`toggle-button ${viewMode === 'directories' ? 'active' : ''}`}>
            Directories
          </button>
          <button onClick={() => setViewMode('materials')} className={`toggle-button ${viewMode === 'materials' ? 'active' : ''}`}>
            Material Directories
          </button>
        </div>
      </div>

      {filteredDirs.length > 0 && (
        <div className="charts-grid">
          <StorageBarChart data={filteredDirs} details={chartDetails} />
          <CostBarChart data={filteredDirs} details={chartDetails} />
        </div>
      )}

      <div className="data-card full-height">
        <div className="card-header">
          <h2 className="card-title">{isDirectoryView ? 'Directories' : 'Material Directories'}</h2>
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
                <th>{countLabel}</th>
                <th>Size</th>
                <th>Last Synced</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDirs.map((dir) => {
                const isLoadingCount = loadingCountIds.has(dir.id);
                return (
                  <tr
                    key={dir.id}
                    onClick={() => isDirectoryView ? onDirClick?.(dir) : onMatDirClick?.(dir)}
                    className={isDirectoryView ? 'clickable' : (onMatDirClick ? 'clickable' : '')}
                  >
                    <td className="table-name link">{dir.name}</td>
                    <td>{isLoadingCount ? <span className="cell-spinner" /> : (counts[dir.id] ?? 0)}</td>
                    <td>{formatBytes(dir.directorySize || 0)}</td>
                    <td className="table-date">{formatDateTimeIST(dir.lastSynced)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <SyncButton
                        apiBaseUrl={apiBaseUrl}
                        syncEndpoint={`/api/sync/${isDirectoryView ? 'dir' : 'matdir'}/${orgId}/${dir.id}`}
                        syncData={{ dirName: dir.name }}
                        itemId={dir.id}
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

export default DirectoryPage;
