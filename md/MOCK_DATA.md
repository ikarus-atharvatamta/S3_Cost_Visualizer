# Mock Data Setup

Populate the dashboard with realistic mock data without needing the S3 bucket.

## Quick Start

### 1. Set Up .env

```bash
cp .env.example .env
# Edit .env with your AWS credentials
# You need AWS access to DynamoDB (not S3)
```

### 2. Seed Mock Data

```bash
node seed_mock_data.js
```

Output:
```
🌱 Seeding mock data...

📦 Processing org: Acme Manufacturing
  📁 Processing dir: Product Development
    ✓ High-Performance Widgets (100.0 GB)
    ✓ Standard Widgets (50.0 GB)
  ✓ Directory subtotal: 150.0 GB
  ...

✅ Successfully wrote 13/13 items to DynamoDB

📊 Dashboard is now populated with mock data!
```

### 3. Start the API

In a new terminal:
```bash
npm run api
```

### 4. Start the Dashboard

In another terminal:
```bash
npm run dev
```

Open **http://localhost:3001** → Dashboard shows:
- 3 organizations with realistic data
- 5 directories total
- 9 products total
- Real cost calculations
- Charts and tables populated

## Mock Data Structure

### Organizations (3)
1. **Acme Manufacturing** - 200 GB, $4.87/month
   - Product Development (2 products)
   - Manufacturing (2 products)

2. **Global Enterprises** - 320 GB, $7.79/month
   - R&D (2 products)
   - Operations (1 product)

3. **Innovate Labs** - 640 GB, $15.59/month
   - AI & ML (2 products)

### Features Demonstrated
- ✅ Storage calculations (assets + master.json)
- ✅ Cost breakdown (S3 storage + sync + DynamoDB)
- ✅ Hierarchical navigation (org → dir → product)
- ✅ Realistic data sizes (50GB to 480GB per product)
- ✅ Random asset counts (100-600 per product)

## Switching Between Modes

### View Empty UI (Demo Mode)
Edit `src/App.jsx`:
```jsx
const DEMO_MODE = true;  // Empty UI, no API calls
```

### View Real Data (Live Mode)
Edit `src/App.jsx`:
```jsx
const DEMO_MODE = false;  // Fetches from API
```

Save → Dashboard auto-refreshes

## Costs Calculation

Using ap-south-1 pricing:
- **S3 Storage**: $0.025 per GB/month
- **S3 Sync**: $0.0007 per GB/month  
- **DynamoDB**: $0.00025 per write

Example (100 GB):
- Storage: 100 × $0.025 = $2.50
- Sync: 100 × $0.0007 = $0.07
- DynamoDB: 300 items × $0.00025 = $0.075
- **Total: $2.65/month**

## Testing Features

With mock data you can:
- ✅ Test dashboard navigation (click org → dir → product)
- ✅ Test sorting (by storage or cost, asc/desc)
- ✅ Test sync buttons (show loading, but don't actually sync)
- ✅ Test breadcrumb navigation
- ✅ Test tooltips (hover over chart bars)
- ✅ View all UI elements populated

## Reset Data

To clear and re-seed:

```bash
# Delete DynamoDB table (recreate it)
aws dynamodb delete-table --table-name ikarus-delta-size-registry

# Recreate it, then re-seed
node seed_mock_data.js
```

Or just run seed again—it overwrites existing data:
```bash
node seed_mock_data.js
```

## Troubleshooting

**"Cannot find module 'aws-sdk'"**
```bash
npm install
```

**"DynamoDB table not found"**
- Create table with pk (String) and sk (String) keys
- Ensure .env has correct AWS credentials

**"Access Denied" error**
- Check AWS credentials in .env
- Verify IAM user has DynamoDB write permissions

**Dashboard shows "Loading..."**
- Ensure API is running: `npm run api`
- Check DEMO_MODE is false in src/App.jsx
- Check browser console for API errors
