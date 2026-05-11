# Sync Script Updates - Scoped Syncing

## Overview

The `sync_sizes.js` script has been updated to support scoped syncing. Now you can sync only specific organizations, directories, products, material directories, material groups, or materials without affecting other data in DynamoDB.

## Key Changes

### 1. Scope-Based Processing
The script now accepts scope IDs via command-line arguments to determine what level to sync:

```bash
# Full sync - all organizations
npm run sync

# Organization only
npm run sync:org -- --org orgId

# Directory + products
npm run sync:dir -- --org orgId --dir dirId

# Specific product
npm run sync:product -- --org orgId --dir dirId --product projectId

# Material directory
npm run sync:matdir -- --org orgId --matdir matDirId

# Material group
npm run sync:matgroup -- --org orgId --matdir matDirId --matgroup groupId

# Specific material
npm run sync:material -- --org orgId --matdir matDirId --matgroup groupId --material materialId
```

### 2. S3 Filtering
When a scope is provided, only S3 objects matching that scope are processed:
- `--org orgId`: Only files from `orgId/...`
- `--dir dirId`: Only files from `orgId/dirs/dirId/...`
- `--product projectId`: Only files from `orgId/dirs/dirId/projs/projectId/...`
- `--matdir matDirId`: Only files from `orgId/material_dirs/matDirId/...`
- `--matgroup groupId`: Only files from `orgId/material_dirs/matDirId/material_groups/groupId/...`
- `--material materialId`: Only files from `orgId/material_dirs/matDirId/material_groups/groupId/materials/materialId/...`

### 3. Smart DynamoDB Updates
When syncing a scoped item:

**Full Sync** (`npm run sync`):
- Replaces entire organization documents
- All organizations synced are overwritten

**Scoped Sync** (e.g., `--org orgId --dir dirId`):
- Fetches existing org from DynamoDB
- Merges only the changed directory
- Preserves other directories and material directories
- Recalculates total org size

**Example - Syncing a single product:**
```
Before:
{
  "orgId": "1nFb7OIZGQR2GsvZtVIB",
  "projectdirs": {
    "Gnwf4AQ3fRnyg5iUJjEf": {
      "projects": {
        "proj1": { size: 100 },
        "proj2": { size: 200 }
      }
    }
  }
}

Run: npm run sync:product -- --org 1nFb7OIZGQR2GsvZtVIB --dir Gnwf4AQ3fRnyg5iUJjEf --product proj1
(syncing new size: 150)

After:
{
  "orgId": "1nFb7OIZGQR2GsvZtVIB",
  "projectdirs": {
    "Gnwf4AQ3fRnyg5iUJjEf": {
      "projects": {
        "proj1": { size: 150 },  ← Updated
        "proj2": { size: 200 }   ← Preserved
      }
    }
  }
}
```

## API Integration

The dashboard sync buttons automatically call the correct endpoints with the right scope parameters:

- **Organization sync**: `POST /api/sync/org/:orgId`
  - Spawns: `sync_sizes.js --org orgId`
  
- **Directory sync**: `POST /api/sync/dir/:orgId/:dirId`
  - Spawns: `sync_sizes.js --org orgId --dir dirId`
  
- **Product sync**: `POST /api/sync/product/:orgId/:dirId/:productId`
  - Spawns: `sync_sizes.js --org orgId --dir dirId --product projectId`
  
- **Material Directory sync**: `POST /api/sync/matdir/:orgId/:matDirId`
  - Spawns: `sync_sizes.js --org orgId --matdir matDirId`
  
- **Material Group sync**: `POST /api/sync/matgroup/:orgId/:matDirId/:groupId`
  - Spawns: `sync_sizes.js --org orgId --matdir matDirId --matgroup groupId`
  
- **Material sync**: `POST /api/sync/material/:orgId/:matDirId/:groupId/:materialId`
  - Spawns: `sync_sizes.js --org orgId --matdir matDirId --matgroup groupId --material materialId`

## DynamoDB Output Format

The script writes to DynamoDB in this structure:

```json
{
  "orgId": "1nFb7OIZGQR2GsvZtVIB",
  "name": "Iron Dome",
  "orgSize": 1234567890,
  "lastSynced": "2025-05-08T10:30:00Z",
  "projectdirs": {
    "dirId": {
      "name": "Directory Name",
      "directorySize": 987654321,
      "lastSynced": "2025-05-08T10:30:00Z",
      "projects": {
        "projectId": {
          "name": "Project Name",
          "projectSize": 500000000,
          "lastSynced": "2025-05-08T10:30:00Z"
        }
      }
    }
  },
  "materialDirs": {
    "matDirId": {
      "name": "Material Directory",
      "materialDirectorySize": 246913575,
      "lastSynced": "2025-05-08T10:30:00Z",
      "material_groups": {
        "groupId": {
          "name": "Material Group",
          "materialGroupSize": 123456789,
          "lastSynced": "2025-05-08T10:30:00Z",
          "materials": {
            "materialId": {
              "name": "Material Name",
              "materialSize": 50000000,
              "lastSynced": "2025-05-08T10:30:00Z"
            }
          }
        }
      }
    }
  }
}
```

## Advantages

✅ **Non-Destructive**: Scoped syncs don't overwrite other data  
✅ **Targeted**: Sync only what changed without full bucket scan delay  
✅ **Accurate**: Proper merge logic preserves existing data while updating new data  
✅ **Fast**: Dashboard can immediately show updated sizes  
✅ **Concurrent**: Multiple syncs can run in parallel on different scopes  

## Testing

### Test 1: Sync entire organization
```bash
npm run sync:org -- --org 1nFb7OIZGQR2GsvZtVIB
```

### Test 2: Sync specific directory
```bash
npm run sync:dir -- --org 1nFb7OIZGQR2GsvZtVIB --dir Gnwf4AQ3fRnyg5iUJjEf
```

### Test 3: Use dashboard buttons
1. Navigate to organization in dashboard
2. Click "Sync" button on a specific product
3. Verify only that product's size updates
4. Check that other products in same directory retain their sizes

## Implementation Details

**Scope Parsing** (`parseScope()`):
- Extracts orgId, dirId, projectId, matDirId, matGroupId, materialId from arguments
- Returns object with provided scope values

**S3 Processing** (`processObject()`):
- Checks if key's orgId matches scope.orgId (if provided)
- Checks if key's dirId matches scope.dirId (if provided)
- Checks if key's projectId matches scope.projectId (if provided)
- Skips processing if any required scope ID doesn't match

**DynamoDB Writing** (`writeToDynamoDB()`):
- If no scope: overwrites entire org (full sync)
- If scope provided: fetches existing org, merges changes, recalculates org size
- Ensures partial syncs don't lose data from other directories/materials

