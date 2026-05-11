import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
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

// Reads chart._hoveredOrgId / _sortedData / _glowPhase directly from the
// chart instance — no plugin options, bypasses Chart.js deep-merge entirely.
const hoverLabelGlowPlugin = {
  id: 'hoverLabelGlow',

  // Draw a pulsing column highlight *behind* the bars
  beforeDatasetsDraw(chart) {
    const hoveredOrgId = chart._hoveredOrgId;
    const sortedData = chart._sortedData;
    if (!hoveredOrgId || !sortedData) return;

    const idx = sortedData.findIndex(d => d.id === hoveredOrgId);
    if (idx < 0) return;

    let barX = null, barWidth = null;
    for (let i = 0; i < chart.data.datasets.length; i++) {
      const meta = chart.getDatasetMeta(i);
      const el = meta?.data?.[idx];
      if (el && meta.visible !== false) { barX = el.x; barWidth = el.width; break; }
    }
    if (barX === null || !barWidth) return;

    const ca = chart.chartArea;
    const phase = chart._glowPhase ?? 0;
    const pulse = (Math.sin(phase) + 1) / 2;
    const alpha = pulse * 0.18 + 0.08;

    const ctx = chart.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ca.left, ca.top, ca.right - ca.left, ca.bottom - ca.top);
    ctx.clip();

    const grad = ctx.createLinearGradient(0, ca.bottom, 0, ca.top);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(1, `rgba(255,255,255,${alpha * 0.5})`);
    ctx.fillStyle = grad;
    ctx.fillRect(barX - barWidth / 2 - 4, ca.top, barWidth + 8, ca.bottom - ca.top);
    ctx.restore();
  },

  // Draw glowing white border around each bar segment in the hovered column
  afterDatasetsDraw(chart) {
    const hoveredOrgId = chart._hoveredOrgId;
    const sortedData = chart._sortedData;
    if (!hoveredOrgId || !sortedData) return;

    const idx = sortedData.findIndex(d => d.id === hoveredOrgId);
    if (idx < 0) return;

    const phase = chart._glowPhase ?? 0;
    const alpha = (Math.sin(phase) + 1) / 2 * 0.7 + 0.3;

    const ctx = chart.ctx;
    ctx.save();
    ctx.shadowColor = `rgba(255,255,255,${alpha})`;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.9})`;
    ctx.lineWidth = 1.5;

    for (let i = 0; i < chart.data.datasets.length; i++) {
      const meta = chart.getDatasetMeta(i);
      const el = meta?.data?.[idx];
      if (!el || meta.visible === false) continue;
      const barH = Math.abs(el.base - el.y);
      if (barH < 1) continue;
      ctx.strokeRect(el.x - el.width / 2, Math.min(el.y, el.base), el.width, barH);
    }

    ctx.restore();
  },

  // Draw glowing x-axis label text on top
  afterDraw(chart) {
    const hoveredOrgId = chart._hoveredOrgId;
    const sortedData = chart._sortedData;
    if (!hoveredOrgId || !sortedData) return;

    const idx = sortedData.findIndex(d => d.id === hoveredOrgId);
    if (idx < 0) return;

    const scale = chart.scales.x;
    const items = scale._labelItems;
    if (!items?.[idx]) return;

    const { translation: [x, y], rotation } = items[idx];
    const raw = items[idx].label;
    const label = Array.isArray(raw) ? raw[0] : raw;
    if (!label) return;

    const phase = chart._glowPhase ?? 0;
    const alpha = (Math.sin(phase) + 1) / 2 * 0.7 + 0.3;

    const ctx = chart.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.shadowColor = `rgba(255,255,255,${alpha})`;
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Sora, sans-serif';
    ctx.textAlign = scale.labelRotation > 0 ? 'right' : 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
};

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, hoverLabelGlowPlugin);

const CostBarChart = ({ data, details = {}, hoveredOrgId = null }) => {
  const [sortOrder, setSortOrder] = useState('desc');
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1440);
  const glowPhaseRef = useRef(0);
  const animFrameRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Sync hover state + drive animation via chart.draw() — no React re-renders, no update() calls
  useEffect(() => {
    cancelAnimationFrame(animFrameRef.current);
    if (!chartRef.current) return;

    chartRef.current._hoveredOrgId = hoveredOrgId;

    if (!hoveredOrgId) {
      glowPhaseRef.current = 0;
      chartRef.current._glowPhase = 0;
      chartRef.current.draw();
      return;
    }

    let lastTs = null;
    const animate = (ts) => {
      const delta = lastTs ? ts - lastTs : 16.67;
      lastTs = ts;
      glowPhaseRef.current += 0.22 * (delta / 50);
      if (chartRef.current) {
        chartRef.current._glowPhase = glowPhaseRef.current;
        chartRef.current.draw();
      }
      animFrameRef.current = requestAnimationFrame(animate);
    };
    animFrameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [hoveredOrgId]);

  // Keep _sortedData current after every render so the plugin index lookup is always fresh
  useLayoutEffect(() => {
    if (chartRef.current) chartRef.current._sortedData = sortedData; // eslint-disable-line
  });

  const itemsToShow = windowWidth >= 1440 ? 30 : windowWidth > 1024 ? 16 : 12;

  const calculateCosts = (orgId) => {
    const detail = details[orgId];
    if (!detail) return { s3: 0, sync: 0, dynamodb: 0 };
    const totalSizeGB = (detail.orgSize || 0) / (1024 ** 3);
    return {
      s3: totalSizeGB * 0.023,
      sync: (totalSizeGB / 100) * 0.0004,
      dynamodb: (totalSizeGB / 100) * 0.25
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
    return new Date(detail.lastSynced).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    });
  };

  const s3StorageData = sortedData.map((item, idx) => ({
    x: idx, y: parseFloat(calculateCosts(item.id).s3.toFixed(2)), lastSynced: getLastSyncedDate(item.id)
  }));
  const s3SyncData = sortedData.map((item, idx) => ({
    x: idx, y: parseFloat(calculateCosts(item.id).sync.toFixed(2)), lastSynced: getLastSyncedDate(item.id)
  }));
  const dynamoDbData = sortedData.map((item, idx) => ({
    x: idx, y: parseFloat(calculateCosts(item.id).dynamodb.toFixed(2)), lastSynced: getLastSyncedDate(item.id)
  }));

  const getBarBg = (orgIndex, baseColor) => {
    const orgId = sortedData[orgIndex]?.id;
    if (hoveredOrgId && orgId !== hoveredOrgId) return baseColor + '28';
    return baseColor;
  };

  const chartData = {
    labels,
    datasets: [
      {
        label: 'S3 Storage',
        data: s3StorageData,
        backgroundColor: s3StorageData.map((_, idx) => getBarBg(idx, '#f59e0b')),
        borderWidth: 0,
        borderRadius: 4,
        hoverBackgroundColor: '#d97706'
      },
      {
        label: 'S3 Sync',
        data: s3SyncData,
        backgroundColor: s3SyncData.map((_, idx) => getBarBg(idx, '#8b5cf6')),
        borderWidth: 0,
        borderRadius: 4,
        hoverBackgroundColor: '#6d28d9'
      },
      {
        label: 'DynamoDB',
        data: dynamoDbData,
        backgroundColor: dynamoDbData.map((_, idx) => getBarBg(idx, '#ec4899')),
        borderWidth: 0,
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
        labels: { padding: 20, font: { size: 13, weight: 500 }, usePointStyle: true }
      },
      title: { display: false },
      tooltip: {
        backgroundColor: 'rgba(0,0,0,0.8)',
        padding: 12,
        titleFont: { size: 13, weight: 'bold' },
        bodyFont: { size: 12 },
        footerFont: { size: 12, weight: 'bold' },
        cornerRadius: 6,
        displayColors: true,
        callbacks: {
          label: (ctx) => ctx.dataset.label + ': $' + ctx.raw.y.toFixed(4),
          afterLabel: (ctx) => 'Last Synced: ' + ctx.raw.lastSynced,
          footer: (ctx) => {
            const sum = ctx.reduce((s, item) => s + parseFloat(item.raw.y), 0);
            return 'Total: $' + sum.toFixed(4) + '/mo';
          }
        }
      }
    },
    scales: {
      x: {
        stacked: true,
        grid: { display: false },
        ticks: {
          color: (ctx) => {
            const orgId = sortedData[ctx.index]?.id;
            if (orgId === hoveredOrgId) return '#ffffff';
            return hoveredOrgId ? 'rgba(255,255,255,0.2)' : '#9ca3af';
          },
          font: { size: 11 },
          maxRotation: 45,
          minRotation: 45
        }
      },
      y: {
        stacked: true,
        title: { display: true, text: 'Monthly Cost (USD)', font: { size: 13, weight: 'bold' } },
        ticks: { font: { size: 11 }, callback: (v) => v.toFixed(0) },
        grid: { color: 'rgba(0,0,0,0.05)' }
      }
    }
  };

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2 className="chart-title">Monthly Costs</h2>
        <button onClick={() => setSortOrder(s => s === 'desc' ? 'asc' : 'desc')} className="chart-sort-button">
          Sort {sortOrder === 'desc' ? '↓' : '↑'}
        </button>
      </div>
      <div className="chart-container">
        <Bar ref={chartRef} data={chartData} options={options} />
      </div>
    </div>
  );
};

export default CostBarChart;
