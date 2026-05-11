# Project Structure

## File Organization

```
ikarus-delta-storage-fix/
├── Backend (Node.js)
│   ├── sync_sizes.js                              # S3 scanner & DynamoDB writer
│   ├── query_api.js                               # Express API server
│   └── package.json                               # Dependencies
│
├── Frontend (React)
│   └── src/components/storage-dashboard/
│       ├── StorageDashboard.jsx                   # Main container, router
│       ├── LandingPage.jsx                        # Org-level view
│       ├── DirectoryPage.jsx                      # Dir-level view
│       ├── ProductPage.jsx                        # Product-level view
│       ├── Breadcrumb.jsx                         # Navigation trail
│       ├── StorageBarChart.jsx                    # Storage chart (recharts)
│       ├── CostBarChart.jsx                       # Cost chart (recharts)
│       ├── SyncButton.jsx                         # Sync action button
│       └── CostBreakdownTooltip.jsx               # Hover tooltip
│
├── Configuration
│   ├── .env.example                               # Environment template
│   ├── firestore_organizations_nested_export.json # Org hierarchy (place here)
│   └── firestore_organizations_nested_export.example.json  # Example format
│
├── Documentation
│   ├── README.md                                  # Complete system documentation
│   ├── QUICKSTART.md                              # 5-minute setup guide
│   ├── ARCHITECTURE.md                            # Technical architecture
│   ├── DEPLOYMENT.md                              # Production deployment
│   └── PROJECT_STRUCTURE.md                       # This file
```

## File Descriptions

### Backend Files

#### sync_sizes.js
- **Type:** Node.js command-line script
- **Purpose:** Scan S3 bucket, cross-reference Firestore, calculate costs, write to DynamoDB
- **Key Functions:**
  - `main()` - Entry point
  - `parseArgs()` - Parse CLI flags (--org, --dir, --product)
  - `scanS3()` - List and process S3 objects with pagination
  - `calculateCosts()` - Aggregate sizes and calculate costs
  - `writeToDynamoDB()` - Batch write items to DynamoDB
- **Dependencies:** aws-sdk, dotenv, fs
- **Execution:** `node sync_sizes.js [--org orgId] [--dir dirId] [--product productId]`
- **Output:** Writes to DynamoDB table, logs to console

#### query_api.js
- **Type:** Express HTTP server
- **Purpose:** Serve REST API for React dashboard
- **Key Endpoints:**
  - GET /api/orgs - All organizations
  - GET /api/orgs/:orgId/dirs - Directories for org
  - GET /api/orgs/:orgId/dirs/:dirId/products - Products for dir
  - POST /api/sync/org/:orgId - Trigger org sync
  - POST /api/sync/dir/:orgId/:dirId - Trigger dir sync
  - POST /api/sync/product/:orgId/:dirId/:productId - Trigger product sync
- **Dependencies:** express, aws-sdk, dotenv
- **Execution:** `node query_api.js` (runs on port 3001)
- **Database:** DynamoDB read-only queries

#### package.json
- **Type:** NPM manifest
- **Contents:**
  - Runtime dependencies (aws-sdk, express, axios, recharts, dotenv)
  - Development dependencies (react-scripts)
  - Scripts for sync, API, and dev commands
- **Usage:** `npm install` to install all dependencies

### Frontend Files

#### StorageDashboard.jsx
- **Type:** React component (container)
- **Purpose:** Main application container, manages navigation state
- **State:**
  - view: 'orgs' | 'dirs' | 'products'
  - selectedOrg: Current org object
  - selectedDir: Current dir object
- **Children:**
  - Breadcrumb (conditional)
  - LandingPage | DirectoryPage | ProductPage (conditional)
- **Props:**
  - apiBaseUrl: Base URL for API calls (default: http://localhost:3001)

#### LandingPage.jsx
- **Type:** React component (view)
- **Purpose:** Display organizations with charts and table
- **Components Used:**
  - StorageBarChart (shows assetsSize + masterJsonSize)
  - CostBarChart (shows S3 storage + S3 sync + DynamoDB costs)
  - Table with org rows (clickable, triggers drill-down)
- **Features:**
  - Fetches from GET /api/orgs
  - Per-row sync button (POST /api/sync/org/:orgId)
  - Click row to view directories

#### DirectoryPage.jsx
- **Type:** React component (view)
- **Purpose:** Display directories for selected org
- **Structure:** Same as LandingPage, scoped to org
- **Features:**
  - Fetches from GET /api/orgs/:orgId/dirs
  - Per-row sync button (POST /api/sync/dir/:orgId/:dirId)
  - Click row to view products

#### ProductPage.jsx
- **Type:** React component (view)
- **Purpose:** Display products for selected directory
- **Structure:** Same layout as dir/org pages
- **Features:**
  - Fetches from GET /api/orgs/:orgId/dirs/:dirId/products
  - Per-row sync button (POST /api/sync/product/:orgId/:dirId/:productId)
  - No further drill-down (leaf level)

#### Breadcrumb.jsx
- **Type:** React component (UI)
- **Purpose:** Display navigation trail and enable back-navigation
- **Shows:**
  - All Orgs → (Org Name) → (Dir Name)
  - Each segment clickable and links back
- **Props:**
  - view: Current view level
  - selectedOrg: Current org
  - selectedDir: Current dir
  - onBreadcrumbClick: Callback to navigate

#### StorageBarChart.jsx
- **Type:** React component (chart)
- **Purpose:** Display storage usage by item (org/dir/product)
- **Chart Type:** Recharts BarChart (stacked)
- **Data Series:**
  - assetsSize (blue)
  - masterJsonSize (green)
- **Features:**
  - Sort button (ascending/descending)
  - Hover tooltip with values
  - Responsive width

#### CostBarChart.jsx
- **Type:** React component (chart)
- **Purpose:** Display monthly cost breakdown
- **Chart Type:** Recharts BarChart (stacked)
- **Data Series:**
  - s3StorageCost (amber)
  - s3SyncCost (purple)
  - dynamoDbCost (pink)
- **Features:**
  - Sort button (ascending/descending)
  - CostBreakdownTooltip on hover
  - Responsive width

#### SyncButton.jsx
- **Type:** React component (UI)
- **Purpose:** Trigger sync and show loading state
- **Features:**
  - POST to syncEndpoint
  - Loading spinner while syncing
  - Error message display
  - onSyncComplete callback when done
- **Props:**
  - apiBaseUrl: API base URL
  - syncEndpoint: Endpoint path (e.g., '/api/sync/org/org-123')
  - onSyncComplete: Callback function

#### CostBreakdownTooltip.jsx
- **Type:** React component (UI)
- **Purpose:** Tooltip showing cost details on hover
- **Shows:**
  - S3 Storage cost
  - S3 Sync cost
  - DynamoDB cost
  - Total cost
- **Props:**
  - item: Data object with cost fields

### Configuration Files

#### .env.example
- **Type:** Environment template (commit to repo)
- **Purpose:** Template for local .env configuration
- **Contents:**
  ```
  AWS_REGION
  AWS_ACCESS_KEY_ID
  AWS_SECRET_ACCESS_KEY
  S3_BUCKET_NAME
  DYNAMODB_TABLE_NAME
  FIRESTORE_EXPORT_PATH
  ```
- **Usage:** Copy to `.env` and fill in your values

#### firestore_organizations_nested_export.json
- **Type:** JSON data file (place in root)
- **Purpose:** Organization hierarchy from Firestore
- **Structure:**
  ```
  [
    {
      id, name,
      directories: [ { id, name, configs: [ { id, name, config } ] } ],
      material-directories: [ ... ]
    }
  ]
  ```
- **Source:** Export from Firestore admin panel or API

#### firestore_organizations_nested_export.example.json
- **Type:** Example JSON (reference)
- **Purpose:** Show expected data structure
- **Usage:** Reference for creating actual export file

### Documentation Files

#### README.md
- **Type:** Markdown documentation
- **Contents:**
  - System overview
  - Setup instructions
  - API documentation
  - Feature descriptions
  - Troubleshooting
  - Performance notes
- **Audience:** All users (developers, ops, managers)

#### QUICKSTART.md
- **Type:** Markdown guide
- **Contents:**
  - 8-step quick setup
  - Common commands
  - Troubleshooting
  - Next steps
- **Audience:** New users getting started

#### ARCHITECTURE.md
- **Type:** Technical documentation
- **Contents:**
  - System diagrams
  - Data flow descriptions
  - Component details
  - DynamoDB schema
  - Error handling
  - Performance considerations
- **Audience:** Developers, architects

#### DEPLOYMENT.md
- **Type:** Operations guide
- **Contents:**
  - Deployment options (Lambda, EC2, ECS, Docker)
  - Sync job scheduling (EventBridge, Cron, Batch)
  - Frontend deployment (S3, embedded, Vercel)
  - Security hardening
  - Monitoring & alerts
  - Rollback procedures
- **Audience:** DevOps engineers, operators

#### PROJECT_STRUCTURE.md
- **Type:** Reference guide (this file)
- **Contents:**
  - File organization
  - File descriptions
  - Dependencies map
- **Audience:** Developers, new contributors

## Dependencies Map

### Backend Dependencies
- **aws-sdk** (2.1477.0) → S3, DynamoDB operations
- **express** (4.18.2) → HTTP server framework
- **dotenv** (16.3.1) → Environment variable loading
- **axios** (1.6.2) → HTTP client (not used in backend, in package for consistency)

### Frontend Dependencies
- **react** (18.2.0) → UI framework
- **react-dom** (18.2.0) → React DOM rendering
- **recharts** (2.10.3) → Chart components
- **axios** (1.6.2) → HTTP client for API calls
- **tailwindcss** (3.3.5) → Utility CSS framework

## Data Flow Map

```
User Input
  ↓
React Component
  ↓
axios.get/post to Express API
  ↓
Express Route Handler
  ↓
├─ DynamoDB Query → JSON Response → React setState
└─ spawn sync_sizes.js → await completion → Response
  ↓
Sync Process
  ↓
├─ Load Firestore JSON
├─ Scan S3 with pagination
├─ Aggregate sizes & costs
└─ PUT to DynamoDB
```

## Integration Points

### Backend → Frontend
- Express API endpoints called via axios
- JSON response serialization
- CORS handling for cross-origin requests

### Backend → AWS Services
- S3: ListObjectsV2 pagination
- DynamoDB: Query, Scan, Put operations
- Secrets Manager/Parameter Store (optional)

### Firestore → Backend
- JSON file loaded at sync start
- Cross-referenced to S3 paths
- Used for name lookups in aggregation

### React App → Dashboard
- Import StorageDashboard component
- Pass apiBaseUrl prop
- Component self-contained, no global state needed

## Extending the System

### Add New Metrics
1. Add fields to DynamoDB items (sync_sizes.js)
2. Add columns to React tables
3. Add to charts/tooltips

### Add New Endpoints
1. Create route in query_api.js
2. Query DynamoDB appropriately
3. Call from React component

### Add Sync Triggers
1. Add POST endpoint in query_api.js
2. Spawn sync_sizes.js with appropriate flags
3. Add trigger button in React

### Customize Charts
1. Modify recharts props in StorageBarChart/CostBarChart
2. Adjust data mapping/aggregation
3. Add new chart types (PieChart, LineChart, etc.)
