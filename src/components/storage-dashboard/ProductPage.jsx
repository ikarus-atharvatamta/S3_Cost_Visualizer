import React, { useState, useEffect } from 'react';
import axios from 'axios';
import StorageBarChart from './StorageBarChart';
import CostBarChart from './CostBarChart';
import SyncButton from './SyncButton';
import Loading from './Loading';
import './InnerPage.css';

const ProductPage = ({ apiBaseUrl, org, dir, demoMode = false }) => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(!demoMode);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!demoMode) {
      fetchProducts();
    }
  }, [org, dir, demoMode]);

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);

    try {
      const orgId = org.id || org.organizationId;
      const dirId = dir.id;
      const response = await axios.get(`${apiBaseUrl}/api/orgs/${orgId}/dirs/${dirId}/products`);
      setProducts(response.data);
    } catch (err) {
      setError('Failed to fetch products');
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
    setProducts(prev => prev.map(product => product.id === itemId ? { ...product, lastSynced } : product));

    // Fetch updated product details to get new size data
    const orgId = org.id || org.organizationId;
    const dirId = dir.id;
    axios.get(`${apiBaseUrl}/api/orgs/${orgId}/dirs/${dirId}/products`)
      .then(res => {
        setProducts(res.data);
      })
      .catch(err => console.error('Failed to fetch updated products:', err));
  };

  const orgId = org.id || org.organizationId;
  const dirId = dir.id;

  const createProductDetails = () => {
    return Object.fromEntries(
      products.map(p => [p.id, {
        orgSize: p.projectSize || 0,
        projectdirs: { default: { directorySize: p.projectSize || 0 } },
        materialDirs: {},
        lastSynced: p.lastSynced
      }])
    );
  };

  const productDetails = createProductDetails();

  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchQuery.toLowerCase())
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

  return (
    <div className="inner-page">
      <div className="page-header-with-toggle">
        <h1 className="page-title">Products in {dir.name}</h1>
      </div>

      {filteredProducts.length > 0 && (
        <div className="charts-grid">
          <StorageBarChart data={filteredProducts} details={productDetails} />
          <CostBarChart data={filteredProducts} details={productDetails} />
        </div>
      )}

      <div className="data-card full-height">
        <div className="card-header">
          <h2 className="card-title">Products</h2>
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
                <th>Project Size</th>
                <th>Last Synced</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.id}>
                  <td className="table-name">{product.name}</td>
                  <td>{formatBytes(product.projectSize || 0)}</td>
                  <td className="table-date">
                    {formatDateTimeIST(product.lastSynced)}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <SyncButton
                      apiBaseUrl={apiBaseUrl}
                      syncEndpoint={`/api/sync/product/${orgId}/${dirId}/${product.id}`}
                      syncData={{ productName: product.name }}
                      itemId={product.id}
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

export default ProductPage;
