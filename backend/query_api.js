require('dotenv').config();
const http = require('http');
const express = require('express');
const AWS = require('aws-sdk');
const { Server } = require('socket.io');
const { spawn } = require('child_process');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3002;

const ENTITY_REGION = process.env.ORG_TABLE_REGION || 'us-east-1';

const ORG_TABLE    = process.env.ORG_DYNAMODB_TABLE_NAME;
const DIR_TABLE    = process.env.DIR_TABLE_NAME;
const CONFIGS_TABLE  = process.env.CONFIGS_TABLE_NAME;
const MATDIR_TABLE   = process.env.MATDIR_TABLE_NAME;
const MATGROUP_TABLE = process.env.MATGROUP_TABLE_NAME;
const MATERIAL_TABLE = process.env.MATERIAL_TABLE_NAME;

const entityDynamodb = new AWS.DynamoDB.DocumentClient({ region: ENTITY_REGION });

app.use(express.json());

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function queryEntityTable(table, organizationId, entityPathPrefix) {
  const result = await entityDynamodb.query({
    TableName: table,
    KeyConditionExpression: 'organizationId = :orgId AND begins_with(entityPath, :prefix)',
    ExpressionAttributeValues: { ':orgId': organizationId, ':prefix': entityPathPrefix }
  }).promise();
  return result.Items || [];
}

// GET /api/orgs
app.get('/api/orgs', async (req, res) => {
  try {
    const result = await entityDynamodb.scan({ TableName: ORG_TABLE }).promise();
    const orgs = (result.Items || [])
      .filter(item => item.entityPath?.startsWith('organization#'))
      .map(item => ({
        id: item.organizationId,
        organizationId: item.organizationId,
        name: item.data?.name || 'Unknown',
        createdAt: item.data?.createdAt,
        createdBy: item.data?.createdBy,
        orgSize: item.data?.size || 0,
        sizeReadable: formatBytes(item.data?.size || 0),
        lastSynced: item.data?.lastSynced || null,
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

// GET /api/orgs/:orgId
app.get('/api/orgs/:orgId', async (req, res) => {
  try {
    const { orgId } = req.params;
    const [orgResult, dirItems, matDirItems] = await Promise.all([
      entityDynamodb.get({
        TableName: ORG_TABLE,
        Key: { organizationId: orgId, entityPath: `organization#${orgId}` }
      }).promise(),
      queryEntityTable(DIR_TABLE, orgId, 'directories#'),
      queryEntityTable(MATDIR_TABLE, orgId, 'material-directories#')
    ]);

    if (!orgResult.Item) {
      return res.json({ orgId, name: orgId, orgSize: 0, lastSynced: null, projectdirs: {}, materialDirs: {} });
    }

    const projectdirs = {};
    for (const item of dirItems.filter(i => /^directories#[^#]+$/.test(i.entityPath))) {
      const dirId = item.data?.id || item.entityPath.replace('directories#', '');
      projectdirs[dirId] = { name: item.data?.name || dirId, directorySize: item.data?.size || 0, lastSynced: item.data?.lastSynced || null, projects: {} };
    }

    const materialDirs = {};
    for (const item of matDirItems.filter(i => /^material-directories#[^#]+$/.test(i.entityPath))) {
      const matDirId = item.data?.id || item.entityPath.replace('material-directories#', '');
      materialDirs[matDirId] = { name: item.data?.name || matDirId, materialdirectorySize: item.data?.size || 0, lastSynced: item.data?.lastSynced || null, materialgroups: {} };
    }

    const org = orgResult.Item;
    res.json({ orgId, name: org.data?.name || orgId, orgSize: org.data?.size || 0, lastSynced: org.data?.lastSynced || null, projectdirs, materialDirs });
  } catch (err) {
    console.error('Error fetching org:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId/dirs
app.get('/api/orgs/:orgId/dirs', async (req, res) => {
  try {
    const { orgId } = req.params;
    const items = await queryEntityTable(DIR_TABLE, orgId, 'directories#');
    res.json(items
      .filter(item => /^directories#[^#]+$/.test(item.entityPath))
      .map(item => {
        const dirId = item.data?.id || item.entityPath.replace('directories#', '');
        return { id: dirId, orgId, name: item.data?.name || dirId, directorySize: item.data?.size || 0, lastSynced: item.data?.lastSynced || null };
      }));
  } catch (err) {
    console.error('Error fetching directories:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId/dirs/:dirId/products
app.get('/api/orgs/:orgId/dirs/:dirId/products', async (req, res) => {
  try {
    const { orgId, dirId } = req.params;
    const items = await queryEntityTable(CONFIGS_TABLE, orgId, `directories#${dirId}#configs#`);
    res.json(items.map(item => {
      const projectId = item.data?.id || item.entityPath.split('#configs#')[1];
      return { id: projectId, orgId, dirId, name: item.data?.name || projectId, projectSize: item.data?.size || 0, lastSynced: item.data?.lastSynced || null };
    }));
  } catch (err) {
    console.error('Error fetching products:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId/matdirs/:matDirId/groups
app.get('/api/orgs/:orgId/matdirs/:matDirId/groups', async (req, res) => {
  try {
    const { orgId, matDirId } = req.params;
    const items = await queryEntityTable(MATGROUP_TABLE, orgId, `material-directories#${matDirId}#material-groups#`);
    res.json(items
      .filter(item => /^material-directories#[^#]+#material-groups#[^#]+$/.test(item.entityPath))
      .map(item => {
        const groupId = item.data?.id || item.entityPath.split('#material-groups#')[1];
        return { id: groupId, orgId, matDirId, name: item.data?.name || groupId, groupSize: item.data?.size || 0, lastSynced: item.data?.lastSynced || null };
      }));
  } catch (err) {
    console.error('Error fetching material groups:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orgs/:orgId/matdirs/:matDirId/groups/:groupId/materials
app.get('/api/orgs/:orgId/matdirs/:matDirId/groups/:groupId/materials', async (req, res) => {
  try {
    const { orgId, matDirId, groupId } = req.params;
    const items = await queryEntityTable(MATERIAL_TABLE, orgId, `material-directories#${matDirId}#material-groups#${groupId}#materials#`);
    res.json(items.map(item => {
      const materialId = item.data?.id || item.entityPath.split('#materials#')[1];
      return { id: materialId, orgId, matDirId, groupId, name: item.data?.name || materialId, materialSize: item.data?.size || 0, lastSynced: item.data?.lastSynced || null };
    }));
  } catch (err) {
    console.error('Error fetching materials:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── Sync routes ──────────────────────────────────────────────

app.post('/api/sync/org/:orgId', (req, res) => {
  const { orgId } = req.params;
  log('REQUEST', `POST /api/sync/org/${orgId}`);
  triggerSync(['--org', orgId], res, orgId);
});

app.post('/api/sync/dir/:orgId/:dirId', (req, res) => {
  const { orgId, dirId } = req.params;
  log('REQUEST', `POST /api/sync/dir/${orgId}/${dirId}`);
  triggerSync(['--org', orgId, '--dir', dirId], res, orgId);
});

app.post('/api/sync/product/:orgId/:dirId/:productId', (req, res) => {
  const { orgId, dirId, productId } = req.params;
  log('REQUEST', `POST /api/sync/product/${orgId}/${dirId}/${productId}`);
  triggerSync(['--org', orgId, '--dir', dirId, '--product', productId], res, orgId);
});

app.post('/api/sync/matdir/:orgId/:matDirId', (req, res) => {
  const { orgId, matDirId } = req.params;
  log('REQUEST', `POST /api/sync/matdir/${orgId}/${matDirId}`);
  triggerSync(['--org', orgId, '--matdir', matDirId], res, orgId);
});

app.post('/api/sync/matgroup/:orgId/:matDirId/:groupId', (req, res) => {
  const { orgId, matDirId, groupId } = req.params;
  log('REQUEST', `POST /api/sync/matgroup/${orgId}/${matDirId}/${groupId}`);
  triggerSync(['--org', orgId, '--matdir', matDirId, '--matgroup', groupId], res, orgId);
});

app.post('/api/sync/material/:orgId/:matDirId/:groupId/:materialId', (req, res) => {
  const { orgId, matDirId, groupId, materialId } = req.params;
  log('REQUEST', `POST /api/sync/material/${orgId}/${matDirId}/${groupId}/${materialId}`);
  triggerSync(['--org', orgId, '--matdir', matDirId, '--matgroup', groupId, '--material', materialId], res, orgId);
});

// ── Sync engine ──────────────────────────────────────────────

const SYNC_TIMEOUT_MS = 600000; // 10 minutes

function log(tag, ...msg) {
  console.log(`[${new Date().toISOString()}] [${tag}]`, ...msg);
}

// io is assigned after the http server is created below
let io;

function triggerSync(args, res, orgId) {
  const label = args.join(' ');
  const startTime = Date.now();
  log('SYNC', `Starting: node sync_sizes.js ${label}`);

  // Respond immediately so the client isn't blocked
  res.json({ status: 'started' });

  const proc = spawn('node', [path.join(__dirname, 'sync_sizes.js'), ...args], {
    stdio: 'pipe',
    detached: false
  });

  log('SYNC', `Child process spawned (pid ${proc.pid})`);

  let errorOutput = '';

  const killTimer = setTimeout(() => {
    log('SYNC', `TIMEOUT after ${SYNC_TIMEOUT_MS / 60000} min — killing pid ${proc.pid}`);
    proc.kill('SIGTERM');
    io?.to(orgId).emit('sync:error', { orgId, error: `Sync timed out after ${SYNC_TIMEOUT_MS / 60000} minutes` });
  }, SYNC_TIMEOUT_MS);

  proc.stdout.on('data', (data) => {
    const text = data.toString();
    text.split('\n').filter(l => l.trim()).forEach(line => {
      log('SYNC:stdout', line);
      io?.to(orgId).emit('sync:log', { orgId, message: line });
    });
  });

  proc.stderr.on('data', (data) => {
    const text = data.toString();
    errorOutput += text;
    text.split('\n').filter(l => l.trim()).forEach(line => log('SYNC:stderr', line));
  });

  proc.on('close', (code) => {
    clearTimeout(killTimer);
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    log('SYNC', `Process exited — code=${code} elapsed=${elapsed}s args="${label}"`);

    if (code === 0) {
      io?.to(orgId).emit('sync:done', { orgId });
    } else {
      log('SYNC', `Non-zero exit — stderr:\n${errorOutput}`);
      io?.to(orgId).emit('sync:error', { orgId, error: errorOutput || 'Sync failed' });
    }
  });

  proc.on('error', (err) => {
    clearTimeout(killTimer);
    log('SYNC', `Spawn error: ${err.message}`);
    io?.to(orgId).emit('sync:error', { orgId, error: err.message });
  });
}

// ── HTTP + Socket.IO server ──────────────────────────────────

const httpServer = http.createServer(app);

io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

io.on('connection', (socket) => {
  log('SOCKET', `Client connected: ${socket.id}`);

  socket.on('join:sync', (orgId) => {
    socket.join(orgId);
    log('SOCKET', `Client ${socket.id} joined room: ${orgId}`);
  });

  socket.on('disconnect', () => {
    log('SOCKET', `Client disconnected: ${socket.id}`);
  });
});

const server = httpServer.listen(PORT, () => {
  console.log(`Storage Dashboard API running on http://localhost:${PORT}`);
  console.log(`Entity region: ${ENTITY_REGION}`);
  console.log(`ORG_TABLE: ${ORG_TABLE} | DIR_TABLE: ${DIR_TABLE} | CONFIGS_TABLE: ${CONFIGS_TABLE}`);
  console.log(`MATDIR_TABLE: ${MATDIR_TABLE} | MATGROUP_TABLE: ${MATGROUP_TABLE} | MATERIAL_TABLE: ${MATERIAL_TABLE}`);
});

server.timeout = 660000;
