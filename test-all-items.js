require('dotenv').config();
const AWS = require('aws-sdk');

const dynamodb = new AWS.DynamoDB.DocumentClient({ region: process.env.AWS_REGION });

dynamodb.scan({
  TableName: process.env.DYNAMODB_TABLE_NAME
}, (err, data) => {
  if (err) console.error('Error:', err);
  else {
    console.log('Total items:', data.Items.length);
    const byLevel = {};
    data.Items.forEach(item => {
      byLevel[item.level] = (byLevel[item.level] || 0) + 1;
      if (item.level === 'DIR') {
        console.log(`  DIR: ${item.name} (orgId: ${item.orgId}, dirId: ${item.dirId})`);
      }
    });
    console.log('\nSummary by level:', byLevel);
  }
  process.exit(0);
});
