require('dotenv').config();
const express = require('express');
const AWS = require('aws-sdk');
const { spawn } = require('child_process');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3002;

const AWS_REGION = process.env.AWS_REGION || 'ap-south-1';
const DYNAMODB_TABLE = process.env.DYNAMODB_TABLE_NAME || 'ikarus-delta-size-registry';
const ORG_TABLE_REGION = process.env.ORG_TABLE_REGION || 'us-east-1';
const ORG_DYNAMODB_TABLE = process.env.ORG_DYNAMODB_TABLE_NAME || 'Ikarus_Delta_Dev_Db';

const dynamodb = new AWS.DynamoDB.DocumentClient({ region: AWS_REGION });
const orgDynamodb = new AWS.DynamoDB.DocumentClient({ region: ORG_TABLE_REGION });

app.use(express.json());

// Enable CORS for frontend
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// GET /api/orgs - fetch all orgs from Ikarus_Delta_Dev_Db
app.get('/api/orgs', async (req, res) => {
  try {
    const params = {
      TableName: ORG_DYNAMODB_TABLE
    };

    const result = await orgDynamodb.scan(params).promise();

    // Transform org data to match dashboard expectations
    const orgs = (result.Items || []).map(item => ({
      id: item.organizationId,
      organizationId: item.organizationId,
      name: item.data?.name || item.name || 'Unknown',
      createdAt: item.data?.createdAt || item.createdAt,
      createdBy: item.data?.createdBy || item.createdBy,
      totalAssets: 0,
      sizeReadable: '0 B',
      s3StorageCost: 0,
      s3SyncCost: 0,
      dynamoDbCost: 0,
      totalCost: 0
    }));

    res.json(orgs);
  } catch (err) {
    console.error('Error fetching orgs:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId - fetch single org document with nested structure
app.get('/api/orgs/:orgId', async (req, res) => {
  try {
    const { orgId } = req.params;

    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (!result.Item) {
      // Return default structure if org not found in size registry
      return res.json({
        orgId: orgId,
        name: orgId,
        orgSize: 0,
        lastSynced: null,
        projectdirs: {},
        materialDirs: {}
      });
    }

    res.json(result.Item);
  } catch (err) {
    console.error('Error fetching org:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId/dirs - fetch all directories for an org
app.get('/api/orgs/:orgId/dirs', async (req, res) => {
  try {
    const { orgId } = req.params;

    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (!result.Item) {
      return res.json([]);
    }

    const dirs = Object.entries(result.Item.projectdirs || {}).map(([dirId, dir]) => ({
      id: dirId,
      orgId,
      name: dir.name,
      directorySize: dir.directorySize,
      lastSynced: dir.lastSynced,
      projectCount: Object.keys(dir.projects || {}).length
    }));

    res.json(dirs);
  } catch (err) {
    console.error('Error fetching directories:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId/dirs/:dirId/products - fetch all products for a directory
app.get('/api/orgs/:orgId/dirs/:dirId/products', async (req, res) => {
  try {
    const { orgId, dirId } = req.params;

    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (!result.Item || !result.Item.projectdirs[dirId]) {
      return res.json([]);
    }

    const products = Object.entries(result.Item.projectdirs[dirId].projects || {}).map(([projectId, project]) => ({
      id: projectId,
      orgId,
      dirId,
      name: project.name,
      projectSize: project.projectSize,
      lastSynced: project.lastSynced
    }));

    res.json(products);
  } catch (err) {
    console.error('Error fetching products:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId/matdirs/:matDirId/groups - fetch all material groups for a material directory
app.get('/api/orgs/:orgId/matdirs/:matDirId/groups', async (req, res) => {
  try {
    const { orgId, matDirId } = req.params;
    console.log(`Fetching material groups for orgId: ${orgId}, matDirId: ${matDirId}`);

    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (!result.Item) {
      console.log(`Org ${orgId} not found`);
      return res.json([]);
    }

    if (!result.Item.materialDirs) {
      console.log(`No materialDirs found for org ${orgId}`);
      return res.json([]);
    }

    if (!result.Item.materialDirs[matDirId]) {
      console.log(`Material directory ${matDirId} not found for org ${orgId}`);
      console.log(`Available matDirs:`, Object.keys(result.Item.materialDirs || {}));
      return res.json([]);
    }

    const matDir = result.Item.materialDirs[matDirId];
    console.log(`Material directory data:`, matDir);

    const groups = Object.entries(matDir.materialgroups || {}).map(([groupId, group]) => ({
      id: groupId,
      orgId,
      matDirId,
      name: group.name || groupId,
      groupSize: group.materialGroupSize || 0,
      lastSynced: group.lastSynced,
      materialCount: Object.keys(group.materials || {}).length
    }));

    console.log(`Found ${groups.length} material groups`);
    res.json(groups);
  } catch (err) {
    console.error('Error fetching material groups:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId/matdirs/:matDirId/groups/:groupId/materials - fetch all materials for a material group
app.get('/api/orgs/:orgId/matdirs/:matDirId/groups/:groupId/materials', async (req, res) => {
  try {
    const { orgId, matDirId, groupId } = req.params;

    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (!result.Item || !result.Item.materialDirs[matDirId] || !result.Item.materialDirs[matDirId].materialgroups[groupId]) {
      return res.json([]);
    }

    const materials = Object.entries(result.Item.materialDirs[matDirId].materialgroups[groupId].materials || {}).map(([materialId, material]) => ({
      id: materialId,
      orgId,
      matDirId,
      groupId,
      name: material.name || materialId,
      materialSize: material.materialSize || 0,
      lastSynced: material.lastSynced
    }));

    res.json(materials);
  } catch (err) {
    console.error('Error fetching materials:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sync/org/:orgId - trigger sync for an org
app.post('/api/sync/org/:orgId', async (req, res) => {
  const { orgId } = req.params;
  const { orgName } = req.body;

  triggerSync(['--org', orgId], res, async () => {
    // Update org name and lastSynced timestamp after sync
    if (orgName) {
      await updateOrgLastSynced(orgId, orgName);
    }
  });
});

// POST /api/sync/dir/:orgId/:dirId - trigger sync for a dir
app.post('/api/sync/dir/:orgId/:dirId', async (req, res) => {
  const { orgId, dirId } = req.params;
  const { dirName } = req.body;

  triggerSync(['--org', orgId, '--dir', dirId], res, async () => {
    // Update directory lastSynced timestamp
    if (dirName) {
      await updateDirLastSynced(orgId, dirId, dirName);
    }
  });
});

// POST /api/sync/product/:orgId/:dirId/:productId - trigger sync for a product
app.post('/api/sync/product/:orgId/:dirId/:productId', async (req, res) => {
  const { orgId, dirId, productId } = req.params;
  const { productName } = req.body;

  triggerSync(['--org', orgId, '--dir', dirId, '--product', productId], res, async () => {
    // Update product lastSynced timestamp
    if (productName) {
      await updateProductLastSynced(orgId, dirId, productId, productName);
    }
  });
});

// POST /api/sync/matdir/:orgId/:matDirId - trigger sync for a material directory
app.post('/api/sync/matdir/:orgId/:matDirId', async (req, res) => {
  const { orgId, matDirId } = req.params;
  const { dirName } = req.body;

  triggerSync(['--org', orgId, '--matdir', matDirId], res, async () => {
    // Update material directory lastSynced timestamp
    if (dirName) {
      await updateMatDirLastSynced(orgId, matDirId, dirName);
    }
  });
});

// POST /api/sync/matgroup/:orgId/:matDirId/:groupId - trigger sync for a material group
app.post('/api/sync/matgroup/:orgId/:matDirId/:groupId', async (req, res) => {
  const { orgId, matDirId, groupId } = req.params;
  const { groupName } = req.body;

  triggerSync(['--org', orgId, '--matdir', matDirId, '--matgroup', groupId], res, async () => {
    // Update material group lastSynced timestamp
    if (groupName) {
      await updateMatGroupLastSynced(orgId, matDirId, groupId, groupName);
    }
  });
});

// POST /api/sync/material/:orgId/:matDirId/:groupId/:materialId - trigger sync for a material
app.post('/api/sync/material/:orgId/:matDirId/:groupId/:materialId', async (req, res) => {
  const { orgId, matDirId, groupId, materialId } = req.params;
  const { materialName } = req.body;

  triggerSync(['--org', orgId, '--matdir', matDirId, '--matgroup', groupId, '--material', materialId], res, async () => {
    // Update material lastSynced timestamp
    if (materialName) {
      await updateMaterialLastSynced(orgId, matDirId, groupId, materialId, materialName);
    }
  });
});

async function updateOrgLastSynced(orgId, orgName) {
  try {
    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (result.Item) {
      result.Item.name = orgName;
      result.Item.lastSynced = new Date().toISOString();

      await dynamodb.put({
        TableName: DYNAMODB_TABLE,
        Item: result.Item
      }).promise();
    }
  } catch (err) {
    console.error(`Failed to update org ${orgId}:`, err.message);
  }
}

async function updateDirLastSynced(orgId, dirId, dirName) {
  try {
    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (result.Item && result.Item.projectdirs[dirId]) {
      result.Item.projectdirs[dirId].name = dirName;
      result.Item.projectdirs[dirId].lastSynced = new Date().toISOString();

      await dynamodb.put({
        TableName: DYNAMODB_TABLE,
        Item: result.Item
      }).promise();
    }
  } catch (err) {
    console.error(`Failed to update dir ${dirId}:`, err.message);
  }
}

async function updateProductLastSynced(orgId, dirId, productId, productName) {
  try {
    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (result.Item && result.Item.projectdirs[dirId] && result.Item.projectdirs[dirId].projects[productId]) {
      result.Item.projectdirs[dirId].projects[productId].name = productName;
      result.Item.projectdirs[dirId].projects[productId].lastSynced = new Date().toISOString();

      await dynamodb.put({
        TableName: DYNAMODB_TABLE,
        Item: result.Item
      }).promise();
    }
  } catch (err) {
    console.error(`Failed to update product ${productId}:`, err.message);
  }
}

async function updateMatDirLastSynced(orgId, matDirId, matDirName) {
  try {
    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (result.Item && result.Item.materialDirs[matDirId]) {
      result.Item.materialDirs[matDirId].name = matDirName;
      result.Item.materialDirs[matDirId].lastSynced = new Date().toISOString();

      await dynamodb.put({
        TableName: DYNAMODB_TABLE,
        Item: result.Item
      }).promise();
    }
  } catch (err) {
    console.error(`Failed to update material directory ${matDirId}:`, err.message);
  }
}

async function updateMatGroupLastSynced(orgId, matDirId, groupId, groupName) {
  try {
    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (result.Item && result.Item.materialDirs[matDirId] && result.Item.materialDirs[matDirId].materialgroups[groupId]) {
      result.Item.materialDirs[matDirId].materialgroups[groupId].name = groupName;
      result.Item.materialDirs[matDirId].materialgroups[groupId].lastSynced = new Date().toISOString();

      await dynamodb.put({
        TableName: DYNAMODB_TABLE,
        Item: result.Item
      }).promise();
    }
  } catch (err) {
    console.error(`Failed to update material group ${groupId}:`, err.message);
  }
}

async function updateMaterialLastSynced(orgId, matDirId, groupId, materialId, materialName) {
  try {
    const result = await dynamodb.get({
      TableName: DYNAMODB_TABLE,
      Key: { orgId }
    }).promise();

    if (result.Item && result.Item.materialDirs[matDirId] && result.Item.materialDirs[matDirId].materialgroups[groupId] && result.Item.materialDirs[matDirId].materialgroups[groupId].materials[materialId]) {
      result.Item.materialDirs[matDirId].materialgroups[groupId].materials[materialId].name = materialName;
      result.Item.materialDirs[matDirId].materialgroups[groupId].materials[materialId].lastSynced = new Date().toISOString();

      await dynamodb.put({
        TableName: DYNAMODB_TABLE,
        Item: result.Item
      }).promise();
    }
  } catch (err) {
    console.error(`Failed to update material ${materialId}:`, err.message);
  }
}

function triggerSync(args, res, onComplete) {
  const proc = spawn('node', [path.join(__dirname, 'sync_sizes.js'), ...args], {
    stdio: 'pipe',
    detached: false
  });

  let output = '';
  let errorOutput = '';

  proc.stdout.on('data', (data) => {
    output += data.toString();
  });

  proc.stderr.on('data', (data) => {
    errorOutput += data.toString();
  });

  proc.on('close', async (code) => {
    if (code === 0) {
      if (onComplete) {
        await onComplete();
      }
      res.json({
        status: 'success',
        message: 'Sync completed',
        output: output.split('\n').filter(l => l.trim())
      });
    } else {
      res.status(500).json({
        status: 'error',
        message: 'Sync failed',
        error: errorOutput
      });
    }
  });

  proc.on('error', (err) => {
    res.status(500).json({
      status: 'error',
      message: 'Failed to start sync',
      error: err.message
    });
  });
}

app.listen(PORT, () => {
  console.log(`Storage Dashboard API running on http://localhost:${PORT}`);
  console.log(`DynamoDB Table: ${DYNAMODB_TABLE}`);
  console.log(`AWS Region: ${AWS_REGION}`);
});
