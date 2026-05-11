#!/usr/bin/env node

require('dotenv').config();
const AWS = require('aws-sdk');
const fs = require('fs');
const path = require('path');

const AWS_REGION = process.env.AWS_REGION || 'ap-south-1';
const S3_BUCKET = process.env.S3_BUCKET_NAME || 'ikarus-delta-hierarchial-assets-storage';
const DYNAMODB_TABLE = process.env.DYNAMODB_TABLE_NAME || 'ikarus-delta-size-registry';
const FIRESTORE_PATH = process.env.FIRESTORE_EXPORT_PATH || './firestore_organizations_nested_export.json';

const s3 = new AWS.S3({ region: AWS_REGION });
const dynamodb = new AWS.DynamoDB.DocumentClient({ region: AWS_REGION });

const scope = parseScope();

async function main() {
  try {
    console.log('Loading Firestore hierarchy...');
    const firebaseHierarchy = loadFirestoreExport();

    console.log('Building org/dir/product lookup...');
    const lookup = buildLookup(firebaseHierarchy);

    console.log('Scanning S3 bucket for scope:', JSON.stringify(scope));
    const sizeData = await scanS3(lookup);

    console.log('Writing to DynamoDB...');
    await writeToDynamoDB(sizeData);

    console.log('✓ Sync complete');
    console.log(`Processed ${Object.keys(sizeData).length} organizations`);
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

function loadFirestoreExport() {
  try {
    const data = fs.readFileSync(FIRESTORE_PATH, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.warn(`Warning: Could not load Firestore export from ${FIRESTORE_PATH}. Using empty hierarchy.`);
    return {};
  }
}

function buildLookup(data) {
  const lookup = {
    orgs: {},
    dirs: {},
    projects: {},
    materialDirs: {},
    materialGroups: {},
    materials: {}
  };

  // Handle both array and object formats
  const orgsArray = Array.isArray(data) ? data : Object.entries(data).map(([id, org]) => ({ id, ...org }));

  orgsArray.forEach(org => {
    lookup.orgs[org.id] = { id: org.id, name: org.name };

    // Process directories and projects
    if (org.directories) {
      Object.entries(org.directories).forEach(([dirId, dir]) => {
        lookup.dirs[`${org.id}/${dirId}`] = { id: dirId, name: dir.name, orgId: org.id };

        if (dir.projects) {
          Object.entries(dir.projects).forEach(([projectId, project]) => {
            lookup.projects[`${org.id}/${dirId}/${projectId}`] = {
              id: projectId,
              name: project.name,
              orgId: org.id,
              dirId: dirId
            };
          });
        }
      });
    }

    // Process material directories
    if (org.materialDirs) {
      Object.entries(org.materialDirs).forEach(([matDirId, matDir]) => {
        lookup.materialDirs[`${org.id}/${matDirId}`] = { id: matDirId, name: matDir.name, orgId: org.id };

        if (matDir.materialGroups) {
          Object.entries(matDir.materialGroups).forEach(([matGroupId, matGroup]) => {
            lookup.materialGroups[`${org.id}/${matDirId}/${matGroupId}`] = {
              id: matGroupId,
              name: matGroup.name,
              orgId: org.id,
              materialDirId: matDirId
            };

            if (matGroup.materials) {
              Object.entries(matGroup.materials).forEach(([materialId, material]) => {
                lookup.materials[`${org.id}/${matDirId}/${matGroupId}/${materialId}`] = {
                  id: materialId,
                  name: material.name,
                  orgId: org.id,
                  materialDirId: matDirId,
                  materialGroupId: matGroupId
                };
              });
            }
          });
        }
      });
    }
  });

  return lookup;
}

async function scanS3(lookup) {
  const data = {
    orgs: {}
  };

  let continuationToken = null;
  let objectCount = 0;
  let processedCount = 0;
  const foundOrgIds = new Set();
  const missingOrgIds = new Set();

  do {
    const params = {
      Bucket: S3_BUCKET,
      ContinuationToken: continuationToken,
      MaxKeys: 1000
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

async function writeToDynamoDB(data) {
  let writeCount = 0;

  for (const orgId in data.orgs) {
    try {
      // If scope is restricted (syncing only a part), fetch existing org and merge
      if (scope.orgId) {
        const existingOrg = await dynamodb.get({
          TableName: DYNAMODB_TABLE,
          Key: { orgId }
        }).promise();

        const existing = existingOrg.Item || {};
        const synced = data.orgs[orgId];

        // Merge based on scope level
        const merged = {
          orgId,
          name: synced.name || existing.name,
          lastSynced: new Date().toISOString()
        };

        // Merge projectdirs
        if (scope.dirId) {
          merged.projectdirs = existing.projectdirs || {};
          merged.projectdirs[scope.dirId] = synced.projectdirs[scope.dirId];
        } else {
          merged.projectdirs = synced.projectdirs;
        }

        // Merge materialDirs
        if (scope.matDirId) {
          merged.materialDirs = existing.materialDirs || {};
          merged.materialDirs[scope.matDirId] = synced.materialDirs[scope.matDirId];
        } else {
          merged.materialDirs = synced.materialDirs;
        }

        // Recalculate total org size
        merged.orgSize = 0;
        if (merged.projectdirs) {
          Object.values(merged.projectdirs).forEach(dir => {
            merged.orgSize += dir.directorySize || 0;
          });
        }
        if (merged.materialDirs) {
          Object.values(merged.materialDirs).forEach(matDir => {
            merged.orgSize += matDir.materialdirectorySize || 0;
          });
        }

        await dynamodb.put({
          TableName: DYNAMODB_TABLE,
          Item: merged
        }).promise();
      } else {
        // Full sync - replace entire org
        const orgDoc = {
          orgId: orgId,
          name: data.orgs[orgId].name,
          orgSize: data.orgs[orgId].orgSize,
          lastSynced: new Date().toISOString(),
          projectdirs: data.orgs[orgId].projectdirs,
          materialDirs: data.orgs[orgId].materialDirs
        };

        await dynamodb.put({
          TableName: DYNAMODB_TABLE,
          Item: orgDoc
        }).promise();
      }

      writeCount++;
      if (writeCount % 10 === 0) {
        console.log(`Wrote ${writeCount} organizations...`);
      }
    } catch (err) {
      console.error(`Failed to write org ${orgId}:`, err.message);
    }
  }

  console.log(`Total organizations written: ${writeCount}`);
}

main();
