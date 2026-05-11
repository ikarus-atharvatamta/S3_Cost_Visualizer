# Quick Setup Guide

## Step 1: Install Backend Dependencies

```bash
cd backend
npm install
```

## Step 2: Install Frontend Dependencies

```bash
cd ../frontend
npm install
```

## Step 3: Configure Environment Variables

### Backend Configuration
Create or update `backend/.env`:

```bash
# backend/.env
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key_here
AWS_SECRET_ACCESS_KEY=your_secret_key_here
S3_BUCKET_NAME=ikarus-delta-hierarchial-assets-storage
DYNAMODB_TABLE_NAME=ikarus-delta-size-registry
FIRESTORE_EXPORT_PATH=./docs/output_structure.json
ORG_TABLE_REGION=us-east-1
ORG_DYNAMODB_TABLE_NAME=Ikarus_Delta_Dev_Db
PORT=3003
```

### Frontend Configuration
Create or update `frontend/.env`:

```bash
# frontend/.env
VITE_API_BASE_URL=http://localhost:3003
```

## Step 4: Run the Application

### Terminal 1 - Start Backend API Server

```bash
cd backend
npm run dev
```

Expected output:
```
Server is running on http://localhost:3003
```

### Terminal 2 - Start Frontend Dev Server

```bash
cd frontend
npm run dev
```

Expected output:
```
Local:   http://localhost:3001
```

The frontend will automatically open in your browser.

## Step 5: Sync Data from S3 to DynamoDB

Open another terminal and run:

```bash
cd backend
npm run sync
```

This will:
1. Scan all objects in your S3 bucket
2. Extract size information for organizations, directories, products, and materials
3. Write the aggregated data to DynamoDB

## Available Commands

### Backend Commands
- `npm run dev` - Start API server
- `npm run sync` - Full S3 to DynamoDB sync
- `npm run sync:org -- --org orgId` - Sync specific organization
- `npm run sync:dir -- --org orgId --dir dirId` - Sync specific directory
- `npm run seed` - Seed mock data (for testing)
- `npm run test:dirs` - Test directory endpoints
- `npm run test:all` - Test all endpoints

### Frontend Commands
- `npm run dev` - Start dev server with hot reload
- `npm run build` - Build for production
- `npm run preview` - Preview production build locally

## Troubleshooting

### Port Already in Use (EADDRINUSE)
If you get an error like "port 3003 EADDRINUSE":

**Option 1:** Change the port in `backend/.env`
```
PORT=3004
```

Then update frontend `.env`:
```
VITE_API_BASE_URL=http://localhost:3004
```

**Option 2:** Kill the process using the port
```bash
# On Windows
netstat -ano | findstr :3003
taskkill /PID <PID> /F

# On Mac/Linux
lsof -ti:3003 | xargs kill -9
```

### AWS Credentials Error
Verify your AWS credentials:
1. Check that `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` are correct in `backend/.env`
2. Verify the IAM user has permissions for S3 (GetObject, ListBucket) and DynamoDB (PutItem, GetItem)
3. Make sure S3 bucket name and DynamoDB table names match your actual AWS resources

### Frontend Can't Connect to API
1. Verify backend is running on port 3003
2. Check `frontend/.env` has correct `VITE_API_BASE_URL`
3. Check browser console for CORS errors (should not happen - backend has CORS enabled)

### DynamoDB Item Size Exceeded
If you see "Item size has exceeded the maximum allowed size":
- Some organizations have too much data (>400KB)
- This requires splitting the data structure into separate DynamoDB items
- Contact your administrator for a data structure redesign

## Next Steps

1. **Dashboard**: Open http://localhost:3001 in your browser
2. **Sync Data**: Run `npm run sync` in the backend folder
3. **View Data**: Refresh the dashboard to see synced organizations
4. **Explore**: Click on organizations to see directories, products, and materials

For more details, see the main [README.md](./README.md).
