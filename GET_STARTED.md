# Get Started - View Dashboard

## Quick Setup (2 minutes)

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Dev Server
```bash
npm run dev
```

This will:
- Start Vite dev server on `http://localhost:3000`
- Open browser automatically
- Show the Storage Dashboard UI in **demo mode** (empty tables/charts, no API calls)

### 3. View the Dashboard
Your browser should open to `http://localhost:3000` showing:
- Storage Bar Chart (empty)
- Cost Bar Chart (empty)
- Organizations Table with columns (no data rows)
- All UI controls visible and interactive

### 4. Test Navigation (Optional)
- Try clicking table row (hover effect works, navigation ready)
- Try clicking sort buttons (functionality ready)
- Try clicking sync buttons (UI shows loading state)

## When You Have Real Data

### Step A: Set Up Backend
```bash
# In a new terminal
cp .env.example .env
# Edit .env with your AWS credentials

# Sync S3 data to DynamoDB
npm run sync

# Start API server
npm run api:start
```

### Step B: Switch Dashboard to Real Mode
Edit `src/App.jsx`:
```jsx
<StorageDashboard
  apiBaseUrl="http://localhost:3001"
  demoMode={false}  // Change to false
/>
```

Save the file → dashboard auto-refreshes → shows real data from API

## File Structure Created

```
src/
├── App.jsx           # Main app component
├── main.jsx          # React entry point
├── index.css         # Styling
└── components/
    └── storage-dashboard/
        ├── StorageDashboard.jsx
        ├── LandingPage.jsx
        ├── DirectoryPage.jsx
        ├── ProductPage.jsx
        ├── Breadcrumb.jsx
        ├── StorageBarChart.jsx
        ├── CostBarChart.jsx
        ├── SyncButton.jsx
        └── CostBreakdownTooltip.jsx

public/
└── index.html        # HTML entry point

vite.config.js        # Vite config
tailwind.config.js    # Tailwind CSS config
postcss.config.js     # PostCSS config
```

## Available Scripts

```bash
# Development
npm run dev           # Start dev server with hot reload

# Build
npm run build         # Build for production
npm run preview       # Preview production build

# Backend (when ready)
npm run sync          # Full S3 sync to DynamoDB
npm run api           # Start Express API server
npm run api:start     # (Same as npm run api)
```

## Troubleshooting

**Port 3000 already in use?**
```bash
# Use different port
PORT=3001 npm run dev
```

**Node modules missing?**
```bash
rm -rf node_modules package-lock.json
npm install
```

**Tailwind styles not working?**
- Vite should auto-load tailwind
- Check `src/index.css` has @tailwind directives
- Restart dev server

**Hot reload not working?**
- Check browser console for errors
- Restart dev server: `npm run dev`

## Next Steps

1. View dashboard in demo mode: `npm run dev` ✓
2. Set up AWS credentials when S3/DynamoDB ready
3. Run sync: `npm run sync`
4. Start API: `npm run api`
5. Switch demoMode to false in App.jsx
6. See real data populate

See **README.md** for complete documentation.
