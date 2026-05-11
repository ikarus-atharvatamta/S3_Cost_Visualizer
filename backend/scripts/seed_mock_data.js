#!/usr/bin/env node

require('dotenv').config();
const AWS = require('aws-sdk');

const AWS_REGION = process.env.AWS_REGION || 'ap-south-1';
const DYNAMODB_TABLE = process.env.DYNAMODB_TABLE_NAME || 'ikarus-delta-size-registry';

const dynamodb = new AWS.DynamoDB.DocumentClient({ region: AWS_REGION });

// Mock data structure
const mockOrganizations = [
  {
    id: 'org-acme-001',
    name: 'Acme Manufacturing',
    directories: [
      {
        id: 'dir-prod-001',
        name: 'Product Development',
        products: [
          { id: 'prod-widget-hp', name: 'High-Performance Widgets', assetsSize: 107374182400, masterJsonSize: 5368709120 },
          { id: 'prod-widget-std', name: 'Standard Widgets', assetsSize: 53687091200, masterJsonSize: 2684354560 }
        ]
      },
      {
        id: 'dir-mfg-001',
        name: 'Manufacturing',
        products: [
          { id: 'prod-assy-instr', name: 'Assembly Instructions', assetsSize: 26843545600, masterJsonSize: 1342177280 },
          { id: 'prod-qa-docs', name: 'QA Documentation', assetsSize: 21474836480, masterJsonSize: 1073741824 }
        ]
      }
    ]
  },
  {
    id: 'org-global-002',
    name: 'Global Enterprises',
    directories: [
      {
        id: 'dir-rd-001',
        name: 'R&D',
        products: [
          { id: 'prod-proto-ng', name: 'Next Generation Prototypes', assetsSize: 161061273600, masterJsonSize: 8053063680 },
          { id: 'prod-research', name: 'Research Data', assetsSize: 80530636800, masterJsonSize: 4026531840 }
        ]
      },
      {
        id: 'dir-ops-001',
        name: 'Operations',
        products: [
          { id: 'prod-supply-chain', name: 'Supply Chain Data', assetsSize: 42949672960, masterJsonSize: 2147483648 }
        ]
      }
    ]
  },
  {
    id: 'org-innovate-003',
    name: 'Innovate Labs',
    directories: [
      {
        id: 'dir-ai-001',
        name: 'AI & ML',
        products: [
          { id: 'prod-models', name: 'ML Models', assetsSize: 322122547200, masterJsonSize: 16106127360 },
          { id: 'prod-datasets', name: 'Training Datasets', assetsSize: 483183820800, masterJsonSize: 24159691520 }
        ]
      }
    ]
  }
];

const PRICING = {
  s3Storage: 0.025,
  s3Sync: 0.0007,
  dynamoWrite: 0.00025
};

function calculateCosts(assetsSize, masterJsonSize, assetCount) {
  const totalSize = assetsSize + masterJsonSize;
  const totalSizeGB = totalSize / (1024 ** 3);

  const s3StorageCost = totalSizeGB * PRICING.s3Storage;
  const s3SyncCost = totalSizeGB * PRICING.s3Sync;
  const dynamoDbCost = assetCount * PRICING.dynamoWrite;

  return {
    totalSize,
    totalSizeGB,
    s3StorageCost: parseFloat(s3StorageCost.toFixed(4)),
    s3SyncCost: parseFloat(s3SyncCost.toFixed(4)),
    dynamoDbCost: parseFloat(dynamoDbCost.toFixed(4)),
    totalCost: parseFloat((s3StorageCost + s3SyncCost + dynamoDbCost).toFixed(4))
  };
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function seedData() {
  console.log('🌱 Seeding mock data...\n');

  const items = [];
  const now = new Date().toISOString();

  // Process each organization
  for (const org of mockOrganizations) {
    console.log(`📦 Processing org: ${org.name}`);

    let orgTotalSize = 0;
    let orgTotalAssets = 0;
    let orgS3StorageCost = 0;
    let orgS3SyncCost = 0;
    let orgDynamoDbCost = 0;

    // Process each directory
    for (const dir of org.directories) {
      console.log(`  📁 Processing dir: ${dir.name}`);

      let dirTotalSize = 0;
      let dirTotalAssets = 0;
      let dirS3StorageCost = 0;
      let dirS3SyncCost = 0;
      let dirDynamoDbCost = 0;

      // Process each product
      for (const product of dir.products) {
        const assetCount = Math.floor(Math.random() * 500) + 100;
        const costs = calculateCosts(product.assetsSize, product.masterJsonSize, assetCount);

        const productItem = {
          pk: `ORG#${org.id}`,
          sk: `DIR#${dir.id}#PRODUCT#${product.id}`,
          orgId: org.id,
          dirId: dir.id,
          level: 'PRODUCT',
          name: product.name,
          assetsSize: product.assetsSize,
          masterJsonSize: product.masterJsonSize,
          totalSize: costs.totalSize,
          sizeReadable: formatBytes(costs.totalSize),
          totalAssets: assetCount,
          s3StorageCost: costs.s3StorageCost,
          s3SyncCost: costs.s3SyncCost,
          dynamoDbCost: costs.dynamoDbCost,
          totalCost: costs.totalCost,
          lastSyncedAt: now
        };

        items.push(productItem);
        console.log(`    ✓ ${product.name} (${productItem.sizeReadable})`);

        // Aggregate to directory
        dirTotalSize += costs.totalSize;
        dirTotalAssets += assetCount;
        dirS3StorageCost += costs.s3StorageCost;
        dirS3SyncCost += costs.s3SyncCost;
        dirDynamoDbCost += costs.dynamoDbCost;
      }

      // Create directory item
      const dirCosts = calculateCosts(0, 0, dirTotalAssets);
      const dirItem = {
        pk: `ORG#${org.id}`,
        sk: `DIR#${dir.id}`,
        orgId: org.id,
        dirId: dir.id,
        level: 'DIR',
        name: dir.name,
        assetsSize: dirTotalSize - Object.values(dir.products).reduce((sum, p) => sum + (p.masterJsonSize || 0), 0),
        masterJsonSize: Object.values(dir.products).reduce((sum, p) => sum + (p.masterJsonSize || 0), 0),
        totalSize: dirTotalSize,
        sizeReadable: formatBytes(dirTotalSize),
        totalAssets: dirTotalAssets,
        s3StorageCost: dirS3StorageCost,
        s3SyncCost: dirS3SyncCost,
        dynamoDbCost: dirDynamoDbCost,
        totalCost: dirS3StorageCost + dirS3SyncCost + dirDynamoDbCost,
        lastSyncedAt: now
      };

      items.push(dirItem);
      console.log(`  ✓ Directory subtotal: ${dirItem.sizeReadable}`);

      // Aggregate to org
      orgTotalSize += dirTotalSize;
      orgTotalAssets += dirTotalAssets;
      orgS3StorageCost += dirS3StorageCost;
      orgS3SyncCost += dirS3SyncCost;
      orgDynamoDbCost += dirDynamoDbCost;
    }

    // Create organization item
    const orgItem = {
      pk: `ORG#${org.id}`,
      sk: 'ORG',
      orgId: org.id,
      level: 'ORG',
      name: org.name,
      assetsSize: orgTotalSize - Object.values(org.directories).reduce((sum, d) =>
        sum + Object.values(d.products || {}).reduce((dsum, p) => dsum + (p.masterJsonSize || 0), 0), 0),
      masterJsonSize: Object.values(org.directories).reduce((sum, d) =>
        sum + Object.values(d.products || {}).reduce((dsum, p) => dsum + (p.masterJsonSize || 0), 0), 0),
      totalSize: orgTotalSize,
      sizeReadable: formatBytes(orgTotalSize),
      totalAssets: orgTotalAssets,
      s3StorageCost: orgS3StorageCost,
      s3SyncCost: orgS3SyncCost,
      dynamoDbCost: orgDynamoDbCost,
      totalCost: orgS3StorageCost + orgS3SyncCost + orgDynamoDbCost,
      lastSyncedAt: now
    };

    items.push(orgItem);
    console.log(`✓ Org total: ${orgItem.sizeReadable} (${(orgItem.totalCost).toFixed(2)} $/month)\n`);
  }

  // Write all items to DynamoDB
  console.log(`\n💾 Writing ${items.length} items to DynamoDB...`);

  let written = 0;
  for (const item of items) {
    try {
      await dynamodb.put({
        TableName: DYNAMODB_TABLE,
        Item: item
      }).promise();
      written++;
    } catch (err) {
      console.error(`❌ Failed to write item ${item.sk}:`, err.message);
    }
  }

  console.log(`\n✅ Successfully wrote ${written}/${items.length} items to DynamoDB`);
  console.log(`\n📊 Dashboard is now populated with mock data!`);
  console.log(`\n📝 Next steps:`);
  console.log(`   1. Update src/App.jsx: set demoMode={false}`);
  console.log(`   2. Start API: npm run api`);
  console.log(`   3. Start dashboard: npm run dev`);
  console.log(`   4. View at http://localhost:3001`);
}

seedData().catch(err => {
  console.error('Error seeding data:', err);
  process.exit(1);
});
