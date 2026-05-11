import React from 'react';

const CostBreakdownTooltip = ({ item }) => {
  if (!item) return null;

  return (
    <div className="bg-white border border-gray-300 rounded shadow-lg p-3 text-sm">
      <p className="font-semibold text-gray-800">{item.name}</p>
      <div className="mt-2 space-y-1 text-gray-700">
        <p>S3 Storage: ${(item.s3StorageCost || 0).toFixed(2)}</p>
        <p>S3 Sync: ${(item.s3SyncCost || 0).toFixed(2)}</p>
        <p>DynamoDB: ${(item.dynamoDbCost || 0).toFixed(2)}</p>
        <p className="font-semibold border-t pt-1 mt-1">Total: ${(item.totalCost || 0).toFixed(2)}</p>
      </div>
    </div>
  );
};

export default CostBreakdownTooltip;
