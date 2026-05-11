# Ikarus Storage Dashboard

AWS S3 storage cost dashboard with hierarchical navigation and real-time sync.

## Project Structure

```
ikarus-delta-storage-fix/
├── frontend/              # React + Vite frontend
│   ├── src/              # React components and assets
│   ├── index.html        # HTML entry point
│   ├── package.json      # Frontend dependencies
│   ├── vite.config.js    # Vite configuration
│   ├── tailwind.config.js
│   └── .env              # Frontend environment (VITE_API_BASE_URL)
│
├── backend/              # Express API + Sync
│   ├── query_api.js      # REST API server
│   ├── sync_sizes.js     # S3 to DynamoDB sync script
│   ├── seed_mock_data.js # Mock data seeding
│   ├── docs/             # Firestore export and documentation
│   ├── package.json      # Backend dependencies
│   └── .env              # Backend environment (AWS credentials, DB config)
│
├── .gitignore
└── README.md
```

## Setup

### Prerequisites
- Node.js >= 14.0.0
- AWS credentials with S3 and DynamoDB access
- npm or yarn

### Installation

1. **Install Backend Dependencies**
   ```bash
   cd backend
   npm install
   ```

2. **Install Frontend Dependencies**
   ```bash
   cd ../frontend
   npm install
   ```

3. **Configure Environment Variables**

   **Backend** (`backend/.env`):
   ```env
   AWS_REGION=ap-south-1
   AWS_ACCESS_KEY_ID=your_access_key
   AWS_SECRET_ACCESS_KEY=your_secret_key
   S3_BUCKET_NAME=your_bucket_name
   DYNAMODB_TABLE_NAME=your_table_name
   FIRESTORE_EXPORT_PATH=./docs/output_structure.json
   ORG_TABLE_REGION=us-east-1
   ORG_DYNAMODB_TABLE_NAME=your_org_table
   PORT=3003
   ```

   **Frontend** (`frontend/.env`):
   ```env
   VITE_API_BASE_URL=http://localhost:3003
   ```

## Running the Application

### Development Mode

**Terminal 1 - Start Backend API:**
```bash
cd backend
npm run dev
# Server runs on http://localhost:3003
```

**Terminal 2 - Start Frontend:**
```bash
cd frontend
npm run dev
# Frontend runs on http://localhost:3001 (opens automatically)
```

### Production Build

**Build Frontend:**
```bash
cd frontend
npm run build
# Output in dist/
```

**Run Backend:**
```bash
cd backend
npm start
```

## Sync Operations

### Full S3 to DynamoDB Sync
Scans entire S3 bucket and syncs all organizations to DynamoDB:
```bash
cd backend
npm run sync
```

### Sync Specific Organization
```bash
npm run sync:org -- --org orgId
```

### Sync Specific Directory
```bash
npm run sync:dir -- --org orgId --dir dirId
```

### Sync Specific Product
```bash
npm run sync:product -- --org orgId --dir dirId --product productId
```

## Features

- **Hierarchical Organization**: Organizations → Directories → Products → Materials
- **Material Directories**: Material Directories → Material Groups → Materials
- **Real-time Sync**: Sync data directly from dashboard or via CLI
- **Storage Analytics**: View storage sizes at all hierarchy levels
- **Cost Tracking**: Estimated S3 costs based on storage size
- **Search**: Filter items at every hierarchy level
- **Dark Theme**: Modern dark UI with responsive charts

## API Endpoints

See `backend/query_api.js` for complete API documentation.

**Key Endpoints:**
- `GET /api/orgs` - List all organizations
- `GET /api/orgs/{orgId}` - Organization details
- `GET /api/orgs/{orgId}/dirs/{dirId}/products` - Products in directory
- `POST /api/sync/org/{orgId}` - Sync organization
- `POST /api/sync/dir/{orgId}/{dirId}` - Sync directory
- `POST /api/sync/product/{orgId}/{dirId}/{productId}` - Sync product

## Scripts

### Backend Scripts
- `npm run dev` - Start API server
- `npm run sync` - Full S3 sync
- `npm run seed` - Seed mock data
- `npm run test:dirs` - Test directory endpoints
- `npm run test:all` - Test all endpoints

### Frontend Scripts
- `npm run dev` - Start dev server
- `npm run build` - Build for production
- `npm run preview` - Preview production build

## Troubleshooting

**Port Already in Use:**
- Change port in backend/.env or frontend vite.config.js

**AWS Credentials Error:**
- Verify credentials in `backend/.env`
- Check AWS IAM permissions for S3 and DynamoDB

**DynamoDB Item Size Exceeded:**
- Some organizations exceed 400KB limit
- Requires data structure optimization (split into separate items)

## License

MIT
