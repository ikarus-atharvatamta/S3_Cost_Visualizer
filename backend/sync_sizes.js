#!/usr/bin/env node

require('dotenv').config();
const AWS = require('aws-sdk');

const AWS_REGION = process.env.AWS_REGION || 'ap-south-1';
const ENTITY_REGION = process.env.ORG_TABLE_REGION || 'us-east-1';
const S3_BUCKET = process.env.S3_BUCKET_NAME || 'ikarus-delta-hierarchial-assets-storage';

const ORG_TABLE    = process.env.ORG_DYNAMODB_TABLE_NAME;
const DIR_TABLE    = process.env.DIR_TABLE_NAME;
const CONFIGS_TABLE  = process.env.CONFIGS_TABLE_NAME;
const MATDIR_TABLE   = process.env.MATDIR_TABLE_NAME;
const MATGROUP_TABLE = process.env.MATGROUP_TABLE_NAME;
const MATERIAL_TABLE = process.env.MATERIAL_TABLE_NAME;

const s3 = new AWS.S3({ region: AWS_REGION });
const entityDynamodb = new AWS.DynamoDB.DocumentClient({ region: ENTITY_REGION });

const scope = parseScope();

async function main() {
  try {
    console.log('Scanning S3 bucket for scope:', JSON.stringify(scope));
    const sizeData = await scanS3({ orgs: {}, dirs: {}, projects: {}, materialDirs: {}, materialGroups: {}, materials: {} });

    console.log('Writing sizes to entity tables...');
    await writeToDynamoDB(sizeData);

    console.log('✓ Sync complete');
    console.log(`Processed ${Object.keys(sizeData.orgs).length} organizations`);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

function parseScope() {
  const args = process.argv.slice(2);
  const result = {};

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--org' && args[i + 1]) {
      result.orgId = args[i + 1];
      i++;
    } else if (args[i] === '--dir' && args[i + 1]) {
      result.dirId = args[i + 1];
      i++;
    } else if (args[i] === '--product' && args[i + 1]) {
      result.projectId = args[i + 1];
      i++;
    } else if (args[i] === '--matdir' && args[i + 1]) {
      result.matDirId = args[i + 1];
      i++;
    } else if (args[i] === '--matgroup' && args[i + 1]) {
      result.matGroupId = args[i + 1];
      i++;
    } else if (args[i] === '--material' && args[i + 1]) {
      result.materialId = args[i + 1];
      i++;
    }
  }

  return result;
}


function buildS3Prefix(scope) {
  if (!scope.orgId) return '';

  if (scope.projectId && scope.dirId) {
    return `${scope.orgId}/dirs/${scope.dirId}/projs/${scope.projectId}/`;
  }
  if (scope.dirId) {
    return `${scope.orgId}/dirs/${scope.dirId}/`;
  }
  if (scope.materialId && scope.matGroupId && scope.matDirId) {
    return `${scope.orgId}/material_dirs/${scope.matDirId}/material_groups/${scope.matGroupId}/materials/${scope.materialId}/`;
  }
  if (scope.matGroupId && scope.matDirId) {
    return `${scope.orgId}/material_dirs/${scope.matDirId}/material_groups/${scope.matGroupId}/`;
  }
  if (scope.matDirId) {
    return `${scope.orgId}/material_dirs/${scope.matDirId}/`;
  }
  return `${scope.orgId}/`;
}

async function scanS3(lookup) {
  const data = {
    orgs: {}
  };

  const s3Prefix = buildS3Prefix(scope);
  if (s3Prefix) {
    console.log(`Using S3 prefix filter: "${s3Prefix}"`);
  }

  let continuationToken = null;
  let objectCount = 0;
  let processedCount = 0;
  const foundOrgIds = new Set();
  const missingOrgIds = new Set();

  do {
    const params = {
      Bucket: S3_BUCKET,
      ContinuationToken: continuationToken,
      MaxKeys: 1000,
      ...(s3Prefix && { Prefix: s3Prefix })
    };

    const response = await s3.listObjectsV2(params).promise();

    if (response.Contents) {
      for (const obj of response.Contents) {
        objectCount++;
        if (objectCount % 10000 === 0) {
          console.log(`Processed ${objectCount} objects...`);
        }

        const beforeOrgCount = Object.keys(data.orgs).length;
        processObject(obj, lookup, data);
        const afterOrgCount = Object.keys(data.orgs).length;
        if (afterOrgCount > beforeOrgCount) {
          processedCount++;
        }
      }
    }

    continuationToken = response.IsTruncated ? response.NextContinuationToken : null;
  } while (continuationToken);

  console.log(`Total objects scanned: ${objectCount}`);
  console.log(`Objects processed: ${processedCount}`);
  console.log(`Unmatched paths: ${data._unmatchedSamples ? data._unmatchedSamples.length : 0}`);

  if (data._unmatchedSamples && data._unmatchedSamples.length > 0) {
    console.log('\n⚠️  Sample of unmatched S3 paths (first 20):');
    data._unmatchedSamples.forEach((path, idx) => {
      console.log(`  ${idx + 1}. ${path}`);
    });
  }

  return data;
}

function processObject(obj, lookup, data) {
  const key = obj.Key;
  const size = obj.Size;

  // Extract orgId from key
  const orgId = key.split('/')[0];

  // If scope restricts to specific org, skip if not matching
  if (scope.orgId && scope.orgId !== orgId) return;

  // Create org entry even if not in lookup (auto-discover from S3)
  if (!lookup.orgs[orgId]) {
    lookup.orgs[orgId] = { id: orgId, name: orgId };
  }

  if (!data.orgs[orgId]) {
    const orgName = lookup.orgs[orgId]?.name || orgId;
    data.orgs[orgId] = {
      orgId,
      name: orgName,
      orgSize: 0,
      lastSynced: new Date().toISOString(),
      projectdirs: {},
      materialDirs: {}
    };
  }

  // Check if this is a project directory file: {orgId}/dirs/{dirId}/projs/{projectId}/{...}
  const projectMatch = key.match(/^([^\/]+)\/dirs\/([^\/]+)\/projs\/([^\/]+)\/(.+)$/);
  if (projectMatch) {
    const [, orgIdMatch, dirId, projectId] = projectMatch;

    // Check scope - skip if not matching scope
    if (scope.dirId && scope.dirId !== dirId) return;
    if (scope.projectId && scope.projectId !== projectId) return;

    // Auto-discover directory if not in lookup
    const dirKey = `${orgIdMatch}/${dirId}`;
    if (!lookup.dirs[dirKey]) {
      lookup.dirs[dirKey] = { id: dirId, name: dirId, orgId: orgIdMatch };
    }

    // Initialize directory
    if (!data.orgs[orgIdMatch].projectdirs[dirId]) {
      const dirName = lookup.dirs[dirKey]?.name || dirId;
      data.orgs[orgIdMatch].projectdirs[dirId] = {
        name: dirName,
        directorySize: 0,
        lastSynced: new Date().toISOString(),
        projects: {}
      };
    }

    // Initialize project
    if (!data.orgs[orgIdMatch].projectdirs[dirId].projects[projectId]) {
      const projectName = lookup.projects[`${orgIdMatch}/${dirId}/${projectId}`]?.name || projectId;
      data.orgs[orgIdMatch].projectdirs[dirId].projects[projectId] = {
        name: projectName,
        projectSize: 0,
        lastSynced: new Date().toISOString()
      };
    }

    // Add size to all levels
    data.orgs[orgIdMatch].projectdirs[dirId].projects[projectId].projectSize += size;
    data.orgs[orgIdMatch].projectdirs[dirId].directorySize += size;
    data.orgs[orgIdMatch].orgSize += size;
    return;
  }

  // Check if this is a material file: {orgId}/material_dirs/{matDirId}/material_groups/{matGroupId}/materials/{materialId}/{...}
  const materialMatch = key.match(/^([^\/]+)\/material_dirs\/([^\/]+)\/material_groups\/([^\/]+)\/materials\/([^\/]+)\/(.+)$/);

  if (materialMatch) {
    const [, orgIdMatch, matDirId, matGroupId, materialId] = materialMatch;

    // Check scope - skip if not matching scope
    if (scope.matDirId && scope.matDirId !== matDirId) return;
    if (scope.matGroupId && scope.matGroupId !== matGroupId) return;
    if (scope.materialId && scope.materialId !== materialId) return;

    // Initialize material directory
    if (!data.orgs[orgIdMatch].materialDirs[matDirId]) {
      const matDirName = lookup.materialDirs[`${orgIdMatch}/${matDirId}`]?.name || matDirId;
      data.orgs[orgIdMatch].materialDirs[matDirId] = {
        name: matDirName,
        materialdirectorySize: 0,
        lastSynced: new Date().toISOString(),
        materialgroups: {}
      };
    }

    // Initialize material group
    if (!data.orgs[orgIdMatch].materialDirs[matDirId].materialgroups[matGroupId]) {
      const matGroupName = lookup.materialGroups[`${orgIdMatch}/${matDirId}/${matGroupId}`]?.name || matGroupId;
      data.orgs[orgIdMatch].materialDirs[matDirId].materialgroups[matGroupId] = {
        name: matGroupName,
        materialGroupSize: 0,
        lastSynced: new Date().toISOString(),
        materials: {}
      };
    }

    // Initialize material
    if (!data.orgs[orgIdMatch].materialDirs[matDirId].materialgroups[matGroupId].materials[materialId]) {
      const materialName = lookup.materials[`${orgIdMatch}/${matDirId}/${matGroupId}/${materialId}`]?.name || materialId;
      data.orgs[orgIdMatch].materialDirs[matDirId].materialgroups[matGroupId].materials[materialId] = {
        name: materialName,
        materialSize: 0,
        lastSynced: new Date().toISOString()
      };
    }

    // Add size to all levels
    data.orgs[orgIdMatch].materialDirs[matDirId].materialgroups[matGroupId].materials[materialId].materialSize += size;
    data.orgs[orgIdMatch].materialDirs[matDirId].materialgroups[matGroupId].materialGroupSize += size;
    data.orgs[orgIdMatch].materialDirs[matDirId].materialdirectorySize += size;
    data.orgs[orgIdMatch].orgSize += size;
    return;
  }

  // Log unmatched paths to understand S3 structure
  if (!data._unmatchedSamples) {
    data._unmatchedSamples = [];
  }
  if (data._unmatchedSamples.length < 20) {
    data._unmatchedSamples.push(key);
  }
}

async function updateEntitySize(table, organizationId, entityPath, size) {
  const now = new Date().toISOString();
  try {
    await entityDynamodb.update({
      TableName: table,
      Key: { organizationId, entityPath },
      UpdateExpression: 'SET #d.#size = :size, #d.#lastSynced = :ts',
      ExpressionAttributeNames: { '#d': 'data', '#size': 'size', '#lastSynced': 'lastSynced' },
      ExpressionAttributeValues: { ':size': size, ':ts': now },
      ConditionExpression: 'attribute_exists(organizationId)'
    }).promise();
    return true;
  } catch (err) {
    if (err.code === 'ConditionalCheckFailedException') {
      console.log(`  Skipping unknown entity in ${table}: ${entityPath}`);
      return false;
    }
    throw err;
  }
}

function getBatchSize(total) {
  if (total <= 100)  return total;
  if (total <= 1000) return 200;
  if (total <= 5000) return 500;
  return 1000;
}

async function writeToDynamoDB(data) {
  let writeCount = 0;
  let skipCount = 0;
  let errorCount = 0;

  for (const orgId in data.orgs) {
    const org = data.orgs[orgId];

    // Build the full list of update tasks upfront
    const tasks = [];

    tasks.push(() => updateEntitySize(ORG_TABLE, orgId, `organization#${orgId}`, org.orgSize));

    for (const [dirId, dir] of Object.entries(org.projectdirs || {})) {
      tasks.push(() => updateEntitySize(DIR_TABLE, orgId, `directories#${dirId}`, dir.directorySize));
      for (const [projectId, project] of Object.entries(dir.projects || {})) {
        tasks.push(() => updateEntitySize(CONFIGS_TABLE, orgId, `directories#${dirId}#configs#${projectId}`, project.projectSize));
      }
    }

    for (const [matDirId, matDir] of Object.entries(org.materialDirs || {})) {
      tasks.push(() => updateEntitySize(MATDIR_TABLE, orgId, `material-directories#${matDirId}`, matDir.materialdirectorySize));
      for (const [matGroupId, matGroup] of Object.entries(matDir.materialgroups || {})) {
        tasks.push(() => updateEntitySize(MATGROUP_TABLE, orgId, `material-directories#${matDirId}#material-groups#${matGroupId}`, matGroup.materialGroupSize));
        for (const [materialId, material] of Object.entries(matGroup.materials || {})) {
          tasks.push(() => updateEntitySize(MATERIAL_TABLE, orgId, `material-directories#${matDirId}#material-groups#${matGroupId}#materials#${materialId}`, material.materialSize));
        }
      }
    }

    const batchSize = getBatchSize(tasks.length);
    console.log(`  Writing sizes for org ${orgId}: ${tasks.length} entities (orgSize=${org.orgSize}), batch size=${batchSize}`);

    // Run in parallel batches
    for (let i = 0; i < tasks.length; i += batchSize) {
      const batch = tasks.slice(i, i + batchSize);
      const results = await Promise.allSettled(batch.map(t => t()));
      for (const r of results) {
        if (r.status === 'fulfilled') {
          r.value ? writeCount++ : skipCount++;
        } else {
          console.error(`  Update failed: ${r.reason?.message}`);
          errorCount++;
        }
      }
      if ((i + batchSize) % 1000 === 0) {
        console.log(`  Progress: ${Math.min(i + batchSize, tasks.length)}/${tasks.length} updates done`);
      }
    }
  }

  console.log(`Write complete: ${writeCount} updated, ${skipCount} skipped (not in DB), ${errorCount} errors`);
  if (errorCount > 0) {
    throw new Error(`${errorCount} entity updates failed`);
  }
}

main();
