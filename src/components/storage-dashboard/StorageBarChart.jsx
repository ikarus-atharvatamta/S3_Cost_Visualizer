import React, { useState, useEffect } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,

} from 'chart.js';
import './StorageBarChart.css';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const StorageBarChart = ({ data, details = {}, hoveredOrgId = null }) => {
  const [sortOrder, setSortOrder] = useState('desc');
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1440);

  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const itemsToShow = windowWidth >= 1440 ? 30 : windowWidth > 1024 ? 16 : 12;

  const formatStorageValue = (bytes) => {
    const GB = 1024 ** 3;
    if (bytes < GB) {
      return {
        value: parseFloat((bytes / (1024 ** 2)).toFixed(2)),
        unit: 'MB'
      };
    }
    return {
      value: parseFloat((bytes / GB).toFixed(2)),
      unit: 'GB'
    };
  };

  const sortedData = [...data].sort((a, b) => {
    const sizeA = details[a.id]?.orgSize || 0;
    const sizeB = details[b.id]?.orgSize || 0;
    return sortOrder === 'desc' ? sizeB - sizeA : sizeA - sizeB;
  }).slice(0, itemsToShow);

  const labels = sortedData.map(item => {
    const name = (item.name || 'Unknown').substring(0, 20);
    return name.length > 20 ? name.substring(0, 17) + '...' : name;
  });

  const getLastSyncedDate = (orgId) => {
    const detail = details[orgId];
    if (!detail || !detail.lastSynced) return 'Never';
    const date = new Date(detail.lastSynced);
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

  const projectData = sortedData.map((item, idx) => {
    const projectBytes = Object.values(details[item.id]?.projectdirs || {}).reduce((sum, dir) => sum + (dir.directorySize || 0), 0);
    const formatted = formatStorageValue(projectBytes);
    return {
      x: idx,
      y: formatted.value,
      unit: formatted.unit,
      lastSynced: getLastSyncedDate(item.id)
    };
  });

  const materialsData = sortedData.map((item, idx) => {
    const materialBytes = Object.values(details[item.id]?.materialDirs || {}).reduce((sum, dir) => sum + (dir.materialdirectorySize || 0), 0);
    const formatted = formatStorageValue(materialBytes);
    return {
      x: idx,
      y: formatted.value,
      unit: formatted.unit,
      lastSynced: getLastSyncedDate(item.id)
    };
  });

  const getBarColor = (orgIndex, baseColor, darkColor) => {
    const orgId = sortedData[orgIndex]?.id;
    if (hoveredOrgId && hoveredOrgId !== orgId) {
      return baseColor + '40'; // 40 = 25% opacity
    }
    return baseColor;
  };

  const getBorderColor = (orgIndex, baseColor) => {
    const orgId = sortedData[orgIndex]?.id;
    if (hoveredOrgId && hoveredOrgId !== orgId) {
      return baseColor + '40'; // 40 = 25% opacity
    }
    return baseColor;
  };

  const chartData = {
    labels,
    datasets: [
      {
        label: 'Projects',
        data: projectData,
        backgroundColor: projectData.map((_, idx) => getBarColor(idx, '#3b82f6', '#1e40af')),
        borderColor: projectData.map((_, idx) => getBorderColor(idx, '#1e40af')),
        borderWidth: 1,
        borderRadius: 4,
        hoverBackgroundColor: '#1e40af'
      },
      {
        label: 'Materials',
        data: materialsData,
        backgroundColor: materialsData.map((_, idx) => getBarColor(idx, '#10b981', '#047857')),
        borderColor: materialsData.map((_, idx) => getBorderColor(idx, '#047857')),
        borderWidth: 1,
        borderRadius: 4,
        hoverBackgroundColor: '#047857'
      }
    ]
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'x',
    plugins: {
      legend: {
        position: 'top',
        labels: {
          padding: 20,
          font: { size: 13, weight: 500 },
          usePointStyle: true
        }
      },
      title: {
        display: false
      },
      tooltip: {
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        padding: 12,
        titleFont: { size: 13, weight: 'bold' },
        bodyFont: { size: 12 },
        cornerRadius: 6,
        displayColors: true,
        callbacks: {
          label: function (context) {
            const dataPoint = context.raw;
            return context.dataset.label + ': ' + dataPoint.y.toFixed(2) + ' ' + (dataPoint.unit || 'GB');
          },
          afterLabel: function (context) {
            const dataPoint = context.raw;
            return 'Last Synced: ' + dataPoint.lastSynced;
          }
        }
      }
    },
    scales: {
      x: {
        stacked: true,
        grid: { display: false },
        ticks: {
          font: { size: 11 },
          maxRotation: 45,
          minRotation: 45
        }
      },
      y: {
        stacked: true,
        title: {
          display: true,
          text: 'Storage (MB/GB)',
          font: { size: 13, weight: 'bold' }
        },
        ticks: {
          font: { size: 11 }
        },
        grid: {
          color: 'rgba(0, 0, 0, 0.05)'
        }
      }
    }
  };

  const handleSort = () => {
    setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc');
  };

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2 className="chart-title">Storage Usage</h2>
        <button
          onClick={handleSort}
          className="chart-sort-button"
        >
          Sort {sortOrder === 'desc' ? '↓' : '↑'}
        </button>
      </div>
      <div className="chart-container">
        <Bar data={chartData} options={options} />
      </div>
    </div>
  );
};

export default StorageBarChart;
