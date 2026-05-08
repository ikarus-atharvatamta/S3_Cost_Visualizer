require('dotenv').config();
const AWS = require('aws-sdk');

const dynamodb = new AWS.DynamoDB.DocumentClient({ region: process.env.AWS_REGION });

dynamodb.scan({
  TableName: process.env.DYNAMODB_TABLE_NAME,
  FilterExpression: '#level = :level',
  ExpressionAttributeNames: { '#level': 'level' },
  ExpressionAttributeValues: { ':level': 'DIR' }
}, (err, data) => {
  if (err) console.error('Error:', err);
  else {
    console.log('Directories found:', data.Items.length);
    data.Items.forEach(item => {
      console.log(`  ${item.name} (orgId: ${item.orgId}, dirId: ${item.dirId})`);
    });
  }
  process.exit(0);
});
