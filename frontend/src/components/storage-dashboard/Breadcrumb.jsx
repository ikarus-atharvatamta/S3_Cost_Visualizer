import React from 'react';
import './Breadcrumb.css';

const Breadcrumb = ({ view, selectedOrg, selectedDir, selectedMatDir, selectedGroup, onBreadcrumbClick }) => {
  return (
    <nav className="breadcrumb-nav">
      <div className="breadcrumb-container">
        <ol className="breadcrumb-list">
          <li>
            <button
              onClick={() => onBreadcrumbClick('orgs')}
              className="breadcrumb-link"
            >
              All Orgs
            </button>
          </li>

          {selectedOrg && (
            <>
              <li className="breadcrumb-separator">/</li>
              <li>
                <button
                  onClick={() => onBreadcrumbClick('dirs')}
                  className="breadcrumb-link"
                >
                  {selectedOrg.name}
                </button>
              </li>
            </>
          )}

          {selectedDir && (
            <>
              <li className="breadcrumb-separator">/</li>
              <li>
                <button
                  onClick={() => onBreadcrumbClick('products')}
                  className="breadcrumb-link"
                >
                  {selectedDir.name}
                </button>
              </li>
            </>
          )}

          {selectedMatDir && (
            <>
              <li className="breadcrumb-separator">/</li>
              <li>
                <button
                  onClick={() => onBreadcrumbClick('matgroups')}
                  className="breadcrumb-link"
                >
                  {selectedMatDir.name}
                </button>
              </li>
            </>
          )}

          {selectedGroup && (
            <>
              <li className="breadcrumb-separator">/</li>
              <li className="breadcrumb-current">{selectedGroup.name}</li>
            </>
          )}
        </ol>
      </div>
    </nav>
  );
};

export default Breadcrumb;
