import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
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

// All hover effects in one afterDraw hook — reads chart._* directly,
// no plugin options, no option-merging issues.
// Unregister-before-register ensures HMR always picks up the latest code.
const hoverLabelGlowPlugin = {
  id: 'hoverLabelGlow',
  afterDraw(chart) {
    const hoveredOrgId = chart._hoveredOrgId;
    const sortedData = chart._sortedData;
    if (!hoveredOrgId || !sortedData) return;

    const idx = sortedData.findIndex(d => d.id === hoveredOrgId);
    if (idx < 0) return;

    const phase = chart._glowPhase ?? 0;
    const alpha = (Math.sin(phase) + 1) / 2 * 0.7 + 0.3;

    const ctx = chart.ctx;
    const scale = chart.scales.x;
    const items = scale._labelItems;
    if (!items?.[idx]?.translation) return;
    const { translation: [lx, ly], rotation } = items[idx];
    const raw = items[idx].label;
    const label = Array.isArray(raw) ? raw[0] : raw;
    if (!label) return;
    ctx.save();
    ctx.translate(lx, ly);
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

ChartJS.unregister(hoverLabelGlowPlugin);
ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend, hoverLabelGlowPlugin);

const StorageBarChart = ({ data, details = {}, hoveredOrgId = null, sortOrder = 'desc', onSortChange }) => {
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1440);
  const glowPhaseRef = useRef(0);
  const animFrameRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    cancelAnimationFrame(animFrameRef.current);
    if (!chartRef.current) return;

    chartRef.current._hoveredOrgId = hoveredOrgId;
    chartRef.current.update('none');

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

  // Ensure chart updates when data/details/sortOrder/hover change
  useEffect(() => {
    if (chartRef.current) {
      chartRef.current.update('none');
    }
  }, [data, details, sortOrder, hoveredOrgId]);

  useLayoutEffect(() => {
    if (chartRef.current) chartRef.current._sortedData = sortedData; // eslint-disable-line
  });

  const itemsToShow = windowWidth >= 1440 ? 30 : windowWidth > 1024 ? 16 : 12;
  const toGB = (bytes) => parseFloat((bytes / (1024 ** 3)).toFixed(3));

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
    return new Date(detail.lastSynced).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
    });
  };

  const projectData = sortedData.map((item, idx) => {
    const projectBytes = Object.values(details[item.id]?.projectdirs || {}).reduce((sum, dir) => sum + (dir.directorySize || 0), 0);
    return { x: idx, y: toGB(projectBytes), lastSynced: getLastSyncedDate(item.id) };
  });

  const materialsData = sortedData.map((item, idx) => {
    const materialBytes = Object.values(details[item.id]?.materialDirs || {}).reduce((sum, dir) => sum + (dir.materialdirectorySize || 0), 0);
    return { x: idx, y: toGB(materialBytes), lastSynced: getLastSyncedDate(item.id) };
  });

  const hexToRgba = (hex, alpha) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const getBarBg = (orgIndex, baseColor) => {
    const orgId = sortedData[orgIndex]?.id;
    if (hoveredOrgId && orgId !== hoveredOrgId) return hexToRgba(baseColor, 0.15);
    return hexToRgba(baseColor, 1);
  };

  const chartData = {
    labels,
    datasets: [
      {
        label: 'Projects',
        data: projectData,
        backgroundColor: projectData.map((_, idx) => getBarBg(idx, '#3b82f6')),
        borderWidth: 0,
        borderRadius: 4,
        hoverBackgroundColor: '#1e40af'
      },
      {
        label: 'Materials',
        data: materialsData,
        backgroundColor: materialsData.map((_, idx) => getBarBg(idx, '#10b981')),
        borderWidth: 0,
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
        labels: { padding: 20, font: { size: 13, weight: 500 }, usePointStyle: true }
      },
      title: { display: false },
      tooltip: {
        backgroundColor: 'rgba(0,0,0,0.8)',
        padding: 12,
        titleFont: { size: 13, weight: 'bold' },
        bodyFont: { size: 12 },
        cornerRadius: 6,
        displayColors: true,
        callbacks: {
          label: (ctx) => ctx.dataset.label + ': ' + ctx.raw.y.toFixed(2) + ' ' + (ctx.raw.unit || 'GB'),
          afterLabel: (ctx) => 'Last Synced: ' + ctx.raw.lastSynced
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
        title: { display: true, text: 'Storage (GB)', font: { size: 13, weight: 'bold' } },
        ticks: { font: { size: 11 } },
        grid: { color: 'rgba(0,0,0,0.05)' }
      }
    }
  };

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h2 className="chart-title">Storage Usage</h2>
        <button onClick={() => onSortChange?.(sortOrder === 'desc' ? 'asc' : 'desc')} className="chart-sort-button">
          Sort {sortOrder === 'desc' ? '↓' : '↑'}
        </button>
      </div>
      <div className="chart-container">
        <Bar ref={chartRef} data={chartData} options={options} />
      </div>
    </div>
  );
};

export default StorageBarChart;
