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
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('directories');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!demoMode) {
      fetchDirs();
    }
  }, [org, demoMode]);

  const fetchDirs = async () => {
    setLoading(true);
    setError(null);

    try {
      const orgId = org.id || org.organizationId;

      // Fetch full org data to get both projectdirs and materialDirs
      const detailResponse = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}`);
      const orgDetail = detailResponse.data;

      // Build projectdirs list and details map
      const dirsList = [];
      const dirDetails = {};
      if (orgDetail.projectdirs) {
        Object.entries(orgDetail.projectdirs).forEach(([dirId, dir]) => {
          dirsList.push({
            id: dirId,
            name: dir.name || dirId,
            directorySize: dir.directorySize || 0,
            projectCount: dir.projects ? Object.keys(dir.projects).length : 0,
            lastSynced: dir.lastSynced
          });
          dirDetails[dirId] = dir;
        });
      }
      setDirs(dirsList);
      setDirDetails(dirDetails);

      // Build material directories list and details map
      const matDirsList = [];
      const matDirDetails = {};
      if (orgDetail.materialDirs) {
        Object.entries(orgDetail.materialDirs).forEach(([matDirId, matDir]) => {
          matDirsList.push({
            id: matDirId,
            name: matDir.name || matDirId,
            directorySize: matDir.materialdirectorySize || 0,
            materialCount: matDir.materialgroups ? Object.keys(matDir.materialgroups).length : 0,
            lastSynced: matDir.lastSynced
          });
          matDirDetails[matDirId] = matDir;
        });
      }
      setMatDirs(matDirsList);
      setMatDirDetails(matDirDetails);
    } catch (err) {
      setError('Failed to fetch directories');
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
    if (viewMode === 'directories') {
      setDirs(prev => prev.map(dir => dir.id === itemId ? { ...dir, lastSynced } : dir));
      setDirDetails(prev => ({
        ...prev,
        [itemId]: {
          ...prev[itemId],
          lastSynced
        }
      }));
    } else {
      setMatDirs(prev => prev.map(dir => dir.id === itemId ? { ...dir, lastSynced } : dir));
      setMatDirDetails(prev => ({
        ...prev,
        [itemId]: {
          ...prev[itemId],
          lastSynced
        }
      }));
    }

    // Fetch updated org details to get new size data
    const orgId = org.id || org.organizationId;
    axios.get(`${apiBaseUrl}/api/orgs/${orgId}`)
      .then(res => {
        const orgDetail = res.data;
        if (orgDetail.projectdirs) {
          const dirsList = [];
          const dirDetails = {};
          Object.entries(orgDetail.projectdirs).forEach(([dirId, dir]) => {
            dirsList.push({
              id: dirId,
              name: dir.name || dirId,
              directorySize: dir.directorySize || 0,
              projectCount: dir.projects ? Object.keys(dir.projects).length : 0,
              lastSynced: dir.lastSynced
            });
            dirDetails[dirId] = dir;
          });
          setDirs(dirsList);
          setDirDetails(dirDetails);
        }
        if (orgDetail.materialDirs) {
          const matDirsList = [];
          const matDirDetails = {};
          Object.entries(orgDetail.materialDirs).forEach(([matDirId, matDir]) => {
            matDirsList.push({
              id: matDirId,
              name: matDir.name || matDirId,
              directorySize: matDir.materialdirectorySize || 0,
              materialCount: matDir.materialgroups ? Object.keys(matDir.materialgroups).length : 0,
              lastSynced: matDir.lastSynced
            });
            matDirDetails[matDirId] = matDir;
          });
          setMatDirs(matDirsList);
          setMatDirDetails(matDirDetails);
        }
      })
      .catch(err => console.error('Failed to fetch updated directory details:', err));
  };

  const orgId = org.id || org.organizationId;

  // Determine which data to display based on viewMode
  const displayDirs = viewMode === 'directories' ? dirs : matDirs;
  const displayDetails = viewMode === 'directories' ? dirDetails : matDirDetails;

  // Filter based on search query
  const filteredDirs = displayDirs.filter(dir =>
    dir.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Create chart-compatible format
  const chartData = displayDirs;

  const chartDetails = {};
  displayDirs.forEach(dir => {
    const dirDetail = displayDetails[dir.id];
    console.log(`${viewMode}: ${dir.name}, Size: ${dir.directorySize}, Detail:`, dirDetail);
    chartDetails[dir.id] = {
      orgSize: dir.directorySize || 0,
      projectdirs: dirDetail?.projects ? { default: { directorySize: dir.directorySize, projects: dirDetail.projects } } : {},
      materialDirs: dirDetail?.materialgroups ? { default: { materialdirectorySize: dir.directorySize, materialgroups: dirDetail.materialgroups } } : {},
      lastSynced: dir.lastSynced
    };
  });
  console.log('Chart Details:', chartDetails);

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

  const isDirectoryView = viewMode === 'directories';
  const countLabel = isDirectoryView ? 'Projects' : 'Material Groups';
  const dirCountField = isDirectoryView ? 'projectCount' : 'materialCount';

  return (
    <div className="inner-page">
      <div className="page-header-with-toggle">
        <h1 className="page-title">Directories in {org.name}</h1>
        <div className="view-toggle">
          <button
            onClick={() => setViewMode('directories')}
            className={`toggle-button ${viewMode === 'directories' ? 'active' : ''}`}
          >
            Directories
          </button>
          <button
            onClick={() => setViewMode('materials')}
            className={`toggle-button ${viewMode === 'materials' ? 'active' : ''}`}
          >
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
          <h2 className="card-title">
            {isDirectoryView ? 'Directories' : 'Material Directories'}
          </h2>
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
                <th>{countLabel}</th>
                <th>Size</th>
                <th>Last Synced</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDirs.map((dir) => (
                <tr
                  key={dir.id}
                  onClick={() => {
                    if (isDirectoryView && onDirClick) {
                      onDirClick(dir);
                    } else if (!isDirectoryView && onMatDirClick) {
                      onMatDirClick(dir);
                    }
                  }}
                  className={`${(isDirectoryView && onDirClick) || (!isDirectoryView && onMatDirClick) ? 'clickable' : ''}`}
                >
                  <td className={`table-name ${isDirectoryView ? 'link' : ''}`}>
                    {dir.name}
                  </td>
                  <td>{dir[dirCountField] || 0}</td>
                  <td>{formatBytes(dir.directorySize || 0)}</td>
                  <td className="table-date">
                    {formatDateTimeIST(dir.lastSynced)}
                  </td>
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
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default DirectoryPage;
