# System Architecture

## Overview

The Storage Dashboard is a three-tier system:

```
┌─────────────────────────────────────────────────────────┐
│  React StorageDashboard (Frontend)                      │
│  - Interactive drill-down navigation                    │
│  - Recharts visualizations                              │
│  - Breadcrumb trail                                     │
└────────────────┬────────────────────────────────────────┘
                 │ HTTP (REST API)
                 │
┌────────────────▼────────────────────────────────────────┐
│  Express API (Backend)                                  │
│  - DynamoDB reads (no S3 access)                       │
│  - Sync orchestration                                  │
│  - Data aggregation                                    │
└────────────────┬────────────────────────────────────────┘
                 │ AWS SDK
                 │
        ┌────────┴──────────┐
        │                   │
┌───────▼────────┐  ┌──────▼──────────┐
│  DynamoDB      │  │  spawn child    │
│  (Queries)     │  │  process        │
│                │  │  (sync_sizes.js)│
└────────────────┘  └────────┬────────┘
                             │
                    ┌────────┴──────────┐
                    │                   │
              ┌─────▼────────┐   ┌──────▼──────────┐
              │  S3 Bucket   │   │  Firestore JSON │
              │ (ListObjects)│   │  (cross-ref)    │
              └──────────────┘   └─────────────────┘
```

## Component Details

### 1. sync_sizes.js (Node.js Script)

**Purpose:** Extract data from S3 and Firestore, calculate costs, populate DynamoDB

**Process:**
1. Load `firestore_organizations_nested_export.json`
2. Build lookup maps: org ID → name, dir ID → name, product ID → name
3. Scan S3 bucket with pagination (ListObjectsV2)
   - Track `assets/{orgId}/{dirId}/{productId}/*` → assetsSize
   - Track `assets/configurations/{productId}/master.json` → masterJsonSize
4. Aggregate sizes bottom-up:
   - Product level: assetsSize + masterJsonSize
   - Directory level: sum of products
   - Org level: sum of directories
5. Calculate costs for each level:
   - S3 Storage: totalSizeGB × $0.025/month
   - S3 Sync: totalSizeGB × $0.0007/month
   - DynamoDB: assetCount × $0.00025 per write
6. Write to DynamoDB with structure:
   - pk = `ORG#{orgId}`
   - sk = `ORG`, `DIR#{dirId}`, or `DIR#{dirId}#PRODUCT#{productId}`

**Scoped Syncs:**
- `--org`: Only process `assets/{orgId}/*`
- `--org --dir`: Only process `assets/{orgId}/{dirId}/*`
- `--org --dir --product`: Only process `assets/{orgId}/{dirId}/{productId}/*`

**Pagination:**
- S3 ListObjectsV2 returns max 1000 objects per request
- Handles ContinuationToken for subsequent pages
- Logs progress every 10k objects

### 2. query_api.js (Express Backend)

**Purpose:** Read from DynamoDB and serve REST API for frontend

**Architecture:**
- Single Express app with CORS enabled
- All endpoints read from DynamoDB (no S3 access)
- Sync endpoints spawn child `sync_sizes.js` process
- Child process runs independently, API returns when complete

**Endpoints:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | /api/orgs | Scan for all ORG-level entries |
| GET | /api/orgs/:orgId/dirs | Query DIR-level entries for org |
| GET | /api/orgs/:orgId/dirs/:dirId/products | Query PRODUCT-level entries for dir |
| POST | /api/sync/org/:orgId | Spawn sync for org, wait for completion |
| POST | /api/sync/dir/:orgId/:dirId | Spawn sync for directory |
| POST | /api/sync/product/:orgId/:dirId/:productId | Spawn sync for product |

**DynamoDB Queries:**

```javascript
// Fetch all orgs
Query: FilterExpression = level == 'ORG'

// Fetch dirs for org
Query: pk = 'ORG#org-123' AND begins_with(sk, 'DIR#')
Filter: level == 'DIR'

// Fetch products for dir
Query: pk = 'ORG#org-123' AND begins_with(sk, 'DIR#dir-456#PRODUCT#')
```

### 3. React StorageDashboard (Frontend)

**Architecture:**

```
StorageDashboard (Router)
├── LandingPage
│   ├── StorageBarChart (orgs)
│   ├── CostBarChart (orgs)
│   └── Table
│       └── SyncButton (per org)
├── DirectoryPage
│   ├── StorageBarChart (dirs)
│   ├── CostBarChart (dirs)
│   └── Table
│       └── SyncButton (per dir)
└── ProductPage
    ├── StorageBarChart (products)
    ├── CostBarChart (products)
    └── Table
        └── SyncButton (per product)

Breadcrumb (persistent across all views)
```

**State Flow:**

1. User loads dashboard → view = 'orgs'
2. Click org row → setSelectedOrg, setView('dirs')
3. Click dir row → setSelectedDir, setView('products')
4. Click breadcrumb → reset state, change view
5. Click sync button → POST to API → onSyncComplete → refetch data

**Components:**

| Component | Purpose |
|-----------|---------|
| StorageDashboard | Main container, state management, navigation |
| LandingPage | Organizations view with charts and table |
| DirectoryPage | Directories view (same layout, diff API endpoint) |
| ProductPage | Products view (same layout, diff API endpoint) |
| Breadcrumb | Navigation trail, clickable links |
| StorageBarChart | Recharts BarChart, stacked (assetsSize + masterJsonSize) |
| CostBarChart | Recharts BarChart, stacked (s3Storage + s3Sync + dynamoDB) |
| SyncButton | Async button with loading spinner, calls API |
| CostBreakdownTooltip | Hover tooltip showing cost breakdown |

## Data Flow

### Sync Process

```
User clicks "Sync" button
  ↓
POST /api/sync/org/org-123
  ↓
Express spawns child process:
  node sync_sizes.js --org org-123
  ↓
  1. Load Firestore export
  2. Build lookup
  3. ListObjectsV2 S3 bucket, filter org-123 paths
  4. Aggregate sizes and costs
  5. PUT items to DynamoDB
  ↓
Child process exits
  ↓
Express responds with status: 'success'
  ↓
React calls onSyncComplete()
  ↓
React re-fetches from /api/orgs/{orgId}/dirs
  ↓
Table updates with new data
```

### Query Process

```
React mounts DirectoryPage
  ↓
useEffect calls axios.get(/api/orgs/:orgId/dirs)
  ↓
Express queries DynamoDB:
  Query(pk='ORG#org-123', sk begins_with 'DIR#')
  Filter(level='DIR')
  ↓
DynamoDB returns dir items
  ↓
Express responds with JSON array
  ↓
React setState(dirs)
  ↓
StorageBarChart + CostBarChart + Table render
```

## DynamoDB Schema

### Table: ikarus-delta-size-registry

**Indexes:**
- Primary Key: pk (String) + sk (String)

**Item Structure:**
```json
{
  "pk": "ORG#org-123",
  "sk": "ORG",
  "level": "ORG",
  "name": "Acme Manufacturing",
  "assetsSize": 1099511627776,
  "masterJsonSize": 107374182,
  "totalSize": 1099619001958,
  "sizeReadable": "1.00 TB",
  "totalAssets": 1500,
  "s3StorageCost": 25.00,
  "s3SyncCost": 0.77,
  "dynamoDbCost": 0.38,
  "totalCost": 26.15,
  "lastSyncedAt": "2025-05-07T10:30:00Z"
}
```

**Common Queries:**
- Scan with level filter → orgs
- Query pk + sk prefix → hierarchical data
- Composite key ensures uniqueness and enables fast lookups

## Error Handling

### sync_sizes.js
- Catches S3 errors (credentials, permissions, throttling)
- Catches Firestore load errors (file not found)
- Catches DynamoDB write errors (per item, continues)
- Exits with code 1 on fatal errors, 0 on success

### query_api.js
- Catches DynamoDB query errors → 500 with error message
- Catches sync spawn errors → 500 with spawn error
- Catches sync exit errors → 500 with sync output

### React
- Catches axios errors → shows error message in UI
- Handles loading states with spinners
- Refresh on error allows retry

## Performance Considerations

### S3 Scanning
- Pagination limit: 1000 objects/request
- For 1M objects: ~1000 requests
- Each request includes cost (API calls)
- Scoped syncs reduce data transfer

### DynamoDB
- Writes batched in `writeToDynamoDB` loop
- Typical: 50-100 items per org
- Query operations fast (indexed)
- Scan operations expensive (use filters)

### React Rendering
- Recharts optimizes bar chart rendering
- Sorting/filtering operates on in-memory arrays
- No pagination on large tables (consider adding)

## Scaling Considerations

1. **Large Buckets (>10M objects)**
   - Use scoped syncs frequently instead of full
   - Schedule syncs at off-peak hours
   - Consider splitting by org/dir

2. **Large Organizations**
   - Implement table pagination (20-50 rows/page)
   - Add virtual scrolling for products list

3. **Cost Optimization**
   - Use DynamoDB on-demand instead of provisioned
   - Cache API responses in React
   - Batch write operations to DynamoDB

4. **High Concurrency**
   - Use SQS for sync queue instead of child process
   - Implement request rate limiting
   - Add Redis cache for frequently accessed data
