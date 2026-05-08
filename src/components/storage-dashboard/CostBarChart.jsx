import React, { useState, useEffect } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import './CostBarChart.css';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const CostBarChart = ({ data, details = {}, hoveredOrgId = null }) => {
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

  const calculateCosts = (orgId) => {
    const detail = details[orgId];
    if (!detail) return { s3: 0, sync: 0, dynamodb: 0 };

    // AWS pricing (approximate) - multiplied by 1000 to show in mills (thousandths of USD) for better visibility
    const s3StoragePerGB = 0.023 * 1000; // $0.023 per GB/month
    const s3RequestCost = 0.0004 * 1000; // $0.0004 per 10k requests
    const dynamoDbPerMillion = 0.25 * 1000; // $0.25 per million writes

    const totalSizeGB = (detail.orgSize || 0) / (1024 ** 3);
    const s3Cost = totalSizeGB * s3StoragePerGB;
    const syncCost = (totalSizeGB / 100) * s3RequestCost; // Rough estimate
    const dynamoDbCost = (totalSizeGB / 100) * dynamoDbPerMillion; // Rough estimate

    return {
      s3: s3Cost,
      sync: syncCost,
      dynamodb: dynamoDbCost
    };
  };

  const sortedData = [...data].sort((a, b) => {
    const costsA = calculateCosts(a.id);
    const costsB = calculateCosts(b.id);
    const totalA = costsA.s3 + costsA.sync + costsA.dynamodb;
    const totalB = costsB.s3 + costsB.sync + costsB.dynamodb;
    return sortOrder === 'desc' ? totalB - totalA : totalA - totalB;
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

  const s3StorageData = sortedData.map((item, idx) => ({
    x: idx,
    y: parseFloat(calculateCosts(item.id).s3.toFixed(2)),
    lastSynced: getLastSyncedDate(item.id)
  }));

  const s3SyncData = sortedData.map((item, idx) => ({
    x: idx,
    y: parseFloat(calculateCosts(item.id).sync.toFixed(2)),
    lastSynced: getLastSyncedDate(item.id)
  }));

  const dynamoDbData = sortedData.map((item, idx) => ({
    x: idx,
    y: parseFloat(calculateCosts(item.id).dynamodb.toFixed(2)),
    lastSynced: getLastSyncedDate(item.id)
  }));

  const getBarColor = (orgIndex, baseColor) => {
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
        label: 'S3 Storage',
        data: s3StorageData,
        backgroundColor: s3StorageData.map((_, idx) => getBarColor(idx, '#f59e0b')),
        borderColor: s3StorageData.map((_, idx) => getBorderColor(idx, '#d97706')),
        borderWidth: 1,
        borderRadius: 4,
        hoverBackgroundColor: '#d97706'
      },
      {
        label: 'S3 Sync',
        data: s3SyncData,
        backgroundColor: s3SyncData.map((_, idx) => getBarColor(idx, '#8b5cf6')),
        borderColor: s3SyncData.map((_, idx) => getBorderColor(idx, '#6d28d9')),
        borderWidth: 1,
        borderRadius: 4,
        hoverBackgroundColor: '#6d28d9'
      },
      {
        label: 'DynamoDB',
        data: dynamoDbData,
        backgroundColor: dynamoDbData.map((_, idx) => getBarColor(idx, '#ec4899')),
        borderColor: dynamoDbData.map((_, idx) => getBorderColor(idx, '#be185d')),
        borderWidth: 1,
        borderRadius: 4,
        hoverBackgroundColor: '#be185d'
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
        footerFont: { size: 12, weight: 'bold' },
        cornerRadius: 6,
        displayColors: true,
        callbacks: {
          label: function (context) {
            const dataPoint = context.raw;
            const costInUSD = dataPoint.y / 1000;
            return context.dataset.label + ': $' + costInUSD.toFixed(4);
          },
          afterLabel: function (context) {
            const dataPoint = context.raw;
            return 'Last Synced: ' + dataPoint.lastSynced;
          },
          footer: function (context) {
            let sum = 0;
            context.forEach(item => {
              sum += parseFloat(item.raw.y);
            });
            const totalInUSD = sum / 1000;
            return 'Total: $' + totalInUSD.toFixed(4) + '/mo';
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
          text: 'Monthly Cost (thousandths of USD)',
          font: { size: 13, weight: 'bold' }
        },
        ticks: {
          font: { size: 11 },
          callback: function (value) {
            return value.toFixed(0);
          }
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
        <h2 className="chart-title">Monthly Costs</h2>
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

export default CostBarChart;
