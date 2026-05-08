import React, { useState, useEffect } from 'react';
import LandingPage from './LandingPage';
import DirectoryPage from './DirectoryPage';
import ProductPage from './ProductPage';
import MaterialGroupPage from './MaterialGroupPage';
import MaterialPage from './MaterialPage';
import Breadcrumb from './Breadcrumb';
import './StorageDashboard.css';

const StorageDashboard = ({ apiBaseUrl = 'http://localhost:3001', demoMode = false }) => {
  const [view, setView] = useState('orgs'); // orgs, dirs, products, matdirs, matgroups, materials
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [selectedDir, setSelectedDir] = useState(null);
  const [selectedMatDir, setSelectedMatDir] = useState(null);
  const [selectedGroup, setSelectedGroup] = useState(null);

  const handleOrgClick = (org) => {
    setSelectedOrg(org);
    setSelectedDir(null);
    setSelectedMatDir(null);
    setSelectedGroup(null);
    setView('dirs');
  };

  const handleDirClick = (dir) => {
    setSelectedDir(dir);
    setSelectedMatDir(null);
    setSelectedGroup(null);
    setView('products');
  };

  const handleMatDirClick = (matDir) => {
    setSelectedMatDir(matDir);
    setSelectedDir(null);
    setSelectedGroup(null);
    setView('matgroups');
  };

  const handleGroupClick = (group) => {
    setSelectedGroup(group);
    setView('materials');
  };

  const handleBreadcrumbClick = (level) => {
    if (level === 'orgs') {
      setView('orgs');
      setSelectedOrg(null);
      setSelectedDir(null);
      setSelectedMatDir(null);
      setSelectedGroup(null);
    } else if (level === 'dirs') {
      setView('dirs');
      setSelectedDir(null);
      setSelectedMatDir(null);
      setSelectedGroup(null);
    } else if (level === 'products') {
      setView('products');
      setSelectedMatDir(null);
      setSelectedGroup(null);
    } else if (level === 'matgroups') {
      setView('matgroups');
      setSelectedGroup(null);
    } else if (level === 'materials') {
      setView('materials');
    }
  };

  return (
    <div className="dashboard-shell">
      {(view === 'dirs' || view === 'products' || view === 'matgroups' || view === 'materials') && (
        <Breadcrumb
          view={view}
          selectedOrg={selectedOrg}
          selectedDir={selectedDir}
          selectedMatDir={selectedMatDir}
          selectedGroup={selectedGroup}
          onBreadcrumbClick={handleBreadcrumbClick}
        />
      )}

      <div className="dashboard-content">
        {view === 'orgs' && (
          <LandingPage
            apiBaseUrl={apiBaseUrl}
            onOrgClick={handleOrgClick}
            demoMode={demoMode}
          />
        )}

        {view === 'dirs' && selectedOrg && (
          <DirectoryPage
            apiBaseUrl={apiBaseUrl}
            org={selectedOrg}
            onDirClick={handleDirClick}
            onMatDirClick={handleMatDirClick}
            demoMode={demoMode}
          />
        )}

        {view === 'products' && selectedOrg && selectedDir && (
          <ProductPage
            apiBaseUrl={apiBaseUrl}
            org={selectedOrg}
            dir={selectedDir}
            demoMode={demoMode}
          />
        )}

        {view === 'matgroups' && selectedOrg && selectedMatDir && (
          <MaterialGroupPage
            apiBaseUrl={apiBaseUrl}
            org={selectedOrg}
            matDir={selectedMatDir}
            onGroupClick={handleGroupClick}
            demoMode={demoMode}
          />
        )}

        {view === 'materials' && selectedOrg && selectedMatDir && selectedGroup && (
          <MaterialPage
            apiBaseUrl={apiBaseUrl}
            org={selectedOrg}
            matDir={selectedMatDir}
            group={selectedGroup}
            demoMode={demoMode}
          />
        )}
      </div>
    </div>
  );
};

export default StorageDashboard;
