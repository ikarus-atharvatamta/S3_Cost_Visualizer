# Testing Guide

## Local Development Testing

### Prerequisites

- Node.js 14+
- AWS account with test credentials
- DynamoDB table created locally (via LocalStack) or in AWS
- S3 bucket access verified

## Unit Testing

### Testing sync_sizes.js

#### Test 1: Firestore Load
```javascript
// Test that Firestore export loads correctly
node -e "
const fs = require('fs');
const data = JSON.parse(fs.readFileSync('./firestore_organizations_nested_export.json'));
console.log('Orgs:', data.length);
console.log('First org:', data[0].name);
"
```

#### Test 2: S3 Access
```javascript
// Test S3 bucket access
const AWS = require('aws-sdk');
const s3 = new AWS.S3({ region: 'ap-south-1' });

s3.listObjectsV2({ Bucket: 'ikarus-delta-hierarchial-assets-storage', MaxKeys: 10 }).promise()
  .then(data => console.log('Objects:', data.Contents.length))
  .catch(err => console.error('Error:', err.message));
```

#### Test 3: DynamoDB Write
```javascript
// Test DynamoDB connectivity
const AWS = require('aws-sdk');
const db = new AWS.DynamoDB.DocumentClient({ region: 'ap-south-1' });

db.put({
  TableName: 'ikarus-delta-size-registry',
  Item: {
    pk: 'ORG#test',
    sk: 'ORG',
    level: 'ORG',
    name: 'Test Org',
    totalSize: 1000,
    totalCost: 25
  }
}).promise()
  .then(() => console.log('Write successful'))
  .catch(err => console.error('Error:', err.message));
```

### Testing query_api.js

#### Test 1: Server Startup
```bash
# Start API
node query_api.js

# In another terminal, check health
curl http://localhost:3001/api/orgs
```

#### Test 2: GET /api/orgs
```bash
curl -X GET http://localhost:3001/api/orgs
# Should return JSON array of organizations
```

#### Test 3: GET /api/orgs/:orgId/dirs
```bash
curl -X GET http://localhost:3001/api/orgs/org-123/dirs
# Should return JSON array of directories
```

#### Test 4: POST /api/sync/org/:orgId
```bash
# This triggers a spawn, so ensure sync_sizes.js works first
curl -X POST http://localhost:3001/api/sync/org/org-123

# Monitor the console for sync progress
# Should return { status: 'success', message: '...' }
```

### Testing React Components

#### Test 1: StorageDashboard Loads
```jsx
import StorageDashboard from './components/storage-dashboard/StorageDashboard';

function TestApp() {
  return <StorageDashboard apiBaseUrl="http://localhost:3001" />;
}

export default TestApp;
```

Open in browser, should see "Loading..." then the UI.

#### Test 2: API Integration
In browser console:
```javascript
// Test API call
fetch('http://localhost:3001/api/orgs')
  .then(r => r.json())
  .then(data => console.log('Orgs:', data))
  .catch(e => console.error('Error:', e));
```

#### Test 3: Component Navigation
1. Load dashboard
2. Click an organization row → should navigate to dirs view
3. Click a directory row → should navigate to products view
4. Click breadcrumb "All Orgs" → should return to landing page
5. Verify breadcrumb shows correct path at each level

#### Test 4: Sync Button
1. In any view, click "Sync" button
2. Button should show "Syncing..." spinner
3. Wait for sync to complete
4. Row data should refresh
5. LastSyncedAt should update

## Integration Testing

### End-to-End Workflow

**Setup:**
```bash
# Terminal 1: Start API
npm start

# Terminal 2: Run sync
node sync_sizes.js --org org-123
# Wait for completion
```

**Test:**
```bash
# Terminal 3: Check results
curl http://localhost:3001/api/orgs/org-123/dirs
# Should see populated directory data
```

**React UI:**
1. Load dashboard
2. Verify org appears in table
3. Click org → navigate to dirs
4. Verify dirs appear
5. Click dir → navigate to products
6. Verify products appear
7. Click sync button in products table
8. Verify data refreshes

### Test Data Scenarios

#### Scenario 1: Small Dataset
- Create minimal Firestore export (1 org, 1 dir, 1 product)
- Create few S3 objects
- Run sync, verify results
- Check costs calculation

#### Scenario 2: Large Dataset
- Use production-like data
- Run full sync, monitor time
- Check DynamoDB write capacity
- Verify pagination works

#### Scenario 3: Scoped Sync
```bash
# Sync only one org
node sync_sizes.js --org org-123
# Results should match full sync, but faster

# Sync only one dir
node sync_sizes.js --org org-123 --dir dir-456
# Results should be subset of org

# Sync only one product
node sync_sizes.js --org org-123 --dir dir-456 --product prod-789
# Results should be single product
```

## Performance Testing

### Sync Performance

```bash
# Measure full sync time
time node sync_sizes.js

# Scoped sync time
time node sync_sizes.js --org org-123
```

**Expected Times:**
- 1000 objects: < 10 seconds
- 10,000 objects: < 1 minute
- 100,000 objects: 5-10 minutes
- 1,000,000 objects: 30-60 minutes

### API Response Times

```bash
# Measure API response
time curl http://localhost:3001/api/orgs

# With load
for i in {1..100}; do
  curl -s http://localhost:3001/api/orgs > /dev/null &
done
wait
```

**Expected Times:**
- /api/orgs: < 100ms
- /api/orgs/:orgId/dirs: < 50ms
- /api/orgs/:orgId/dirs/:dirId/products: < 50ms

### React Component Rendering

Open browser DevTools:
1. Performance tab
2. Record while navigating
3. Check component render times
4. Charts should render < 500ms

## Error Scenarios

### Test 1: Missing Firestore File
```bash
# Rename the file
mv firestore_organizations_nested_export.json firestore.bak

# Try sync
node sync_sizes.js
# Should show warning, continue with empty hierarchy

# Restore file
mv firestore.bak firestore_organizations_nested_export.json
```

### Test 2: S3 Access Denied
```bash
# Use invalid AWS key
export AWS_ACCESS_KEY_ID=invalid
node sync_sizes.js
# Should error: "Access Denied"
```

### Test 3: DynamoDB Table Missing
```bash
# Use non-existent table
export DYNAMODB_TABLE_NAME=nonexistent
node sync_sizes.js
# Should error when trying to write
```

### Test 4: Invalid S3 Path
Manually verify paths in sync script match actual S3 structure.

### Test 5: API Port Already in Use
```bash
# Try to start with occupied port
PORT=3001 node query_api.js
# Should error: "EADDRINUSE"
# Change port: PORT=3002 node query_api.js
```

## Debugging

### Enable Verbose Logging

**sync_sizes.js:**
```bash
# Add debug output
node -e "
require('dotenv').config();
const fs = require('fs');
const data = JSON.parse(fs.readFileSync('./firestore_organizations_nested_export.json'));
console.log('DEBUG: Loaded', data.length, 'orgs');
console.log('DEBUG: First org:', JSON.stringify(data[0], null, 2));
" | head -50
```

**query_api.js:**
```javascript
// Add logging to routes
app.get('/api/orgs', async (req, res) => {
  console.log('DEBUG: GET /api/orgs called');
  try {
    const result = await dynamodb.scan({...}).promise();
    console.log('DEBUG: Returned', result.Items.length, 'items');
    res.json(result.Items);
  } catch (err) {
    console.error('DEBUG: Error -', err);
    res.status(500).json({error: err.message});
  }
});
```

**React:**
```javascript
// Add console logs to components
useEffect(() => {
  console.log('DEBUG: Fetching orgs');
  fetchOrgs();
}, []);

const fetchOrgs = async () => {
  try {
    console.log('DEBUG: Making request to', apiBaseUrl);
    const response = await axios.get(`${apiBaseUrl}/api/orgs`);
    console.log('DEBUG: Got response with', response.data.length, 'items');
    setOrgs(response.data);
  } catch (err) {
    console.error('DEBUG: Error -', err);
  }
};
```

## Monitoring in Production

### CloudWatch Metrics

```bash
# Monitor API latency
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Duration \
  --start-time 2025-05-07T00:00:00Z \
  --end-time 2025-05-07T23:59:59Z \
  --period 3600 \
  --statistics Average,Maximum

# Monitor DynamoDB operations
aws cloudwatch get-metric-statistics \
  --namespace AWS/DynamoDB \
  --metric-name ConsumedReadCapacityUnits \
  --start-time 2025-05-07T00:00:00Z \
  --end-time 2025-05-07T23:59:59Z \
  --period 3600 \
  --statistics Sum
```

### Log Monitoring

```bash
# Watch API logs
aws logs tail /aws/lambda/ikarus-storage-dashboard-api --follow

# Watch sync logs
aws logs tail /aws/lambda/ikarus-sync --follow

# Search for errors
aws logs filter-log-events \
  --log-group-name /aws/lambda/ikarus-storage-dashboard-api \
  --filter-pattern "ERROR"
```

## Test Checklist

- [ ] Firestore export loads correctly
- [ ] S3 bucket accessible with given credentials
- [ ] DynamoDB table exists and is writable
- [ ] Sync completes without errors
- [ ] DynamoDB populated with correct data
- [ ] API starts on configured port
- [ ] GET /api/orgs returns data
- [ ] GET /api/orgs/:orgId/dirs returns data
- [ ] GET /api/orgs/:orgId/dirs/:dirId/products returns data
- [ ] POST /api/sync/org/:orgId triggers sync
- [ ] React component loads
- [ ] Navigation between levels works
- [ ] Breadcrumb updates correctly
- [ ] Sync button shows loading state
- [ ] Data refreshes after sync completes
- [ ] Charts render correctly
- [ ] Sort buttons work
- [ ] Tooltips appear on hover
- [ ] Error messages display properly
- [ ] API response times acceptable
- [ ] DynamoDB costs reasonable
