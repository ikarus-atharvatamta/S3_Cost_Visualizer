# Deployment Guide

## Pre-Deployment Checklist

- [ ] AWS credentials use IAM roles (not hardcoded in code)
- [ ] DynamoDB table created with pk + sk indexes
- [ ] S3 bucket name and region verified
- [ ] Firestore export file accessible
- [ ] Environment variables configured
- [ ] All dependencies installed
- [ ] Sync tested successfully locally
- [ ] API responds on correct port
- [ ] React app builds without errors
- [ ] CORS configured for production domain

## Environment Setup

### Development

```bash
# .env (local, never commit)
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
S3_BUCKET_NAME=ikarus-delta-hierarchial-assets-storage
DYNAMODB_TABLE_NAME=ikarus-delta-size-registry
FIRESTORE_EXPORT_PATH=./firestore_organizations_nested_export.json
PORT=3001
```

### Production

Use AWS Secrets Manager or Parameter Store instead of .env:

```bash
# Store in AWS Secrets Manager
aws secretsmanager create-secret \
  --name ikarus-storage-dashboard/prod \
  --secret-string '{
    "AWS_REGION": "ap-south-1",
    "S3_BUCKET_NAME": "ikarus-delta-hierarchial-assets-storage",
    "DYNAMODB_TABLE_NAME": "ikarus-delta-size-registry",
    "FIRESTORE_EXPORT_PATH": "s3://ikarus-config/firestore_export.json"
  }'
```

## API Deployment

### Option 1: AWS Lambda + API Gateway

**Create Lambda function:**
```bash
# Package dependencies
zip -r lambda-package.zip node_modules query_api.js

# Create function
aws lambda create-function \
  --function-name ikarus-storage-dashboard-api \
  --runtime nodejs18.x \
  --role arn:aws:iam::ACCOUNT:role/lambda-role \
  --handler query_api.handler \
  --zip-file fileb://lambda-package.zip
```

**Convert Express to Lambda:**
```javascript
// query_api.js
const serverless = require('serverless-http');
const app = express();
// ... setup routes ...

module.exports.handler = serverless(app);
```

### Option 2: AWS EC2 / ECS / ELB

**EC2 Setup:**
```bash
# SSH into instance
ssh -i key.pem ec2-user@instance-ip

# Install Node.js
curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -
sudo yum install -y nodejs

# Clone repo and install
git clone <repo>
cd ikarus-delta-storage-fix
npm install

# Create systemd service
sudo cat > /etc/systemd/system/storage-api.service << EOF
[Unit]
Description=Ikarus Storage Dashboard API
After=network.target

[Service]
Type=simple
User=app
WorkingDirectory=/home/app/ikarus-delta-storage-fix
ExecStart=/usr/bin/node query_api.js
Restart=always
Environment="PORT=3001"
Environment="NODE_ENV=production"

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl enable storage-api
sudo systemctl start storage-api
```

### Option 3: Docker Container

**Dockerfile:**
```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY query_api.js .
COPY sync_sizes.js .

EXPOSE 3001

CMD ["node", "query_api.js"]
```

**Build and push:**
```bash
# Build
docker build -t ikarus-storage-dashboard-api:1.0 .

# Push to ECR
aws ecr get-login-password --region ap-south-1 | \
  docker login --username AWS --password-stdin ACCOUNT.dkr.ecr.ap-south-1.amazonaws.com

docker tag ikarus-storage-dashboard-api:1.0 \
  ACCOUNT.dkr.ecr.ap-south-1.amazonaws.com/ikarus-storage-dashboard-api:1.0

docker push ACCOUNT.dkr.ecr.ap-south-1.amazonaws.com/ikarus-storage-dashboard-api:1.0
```

**Deploy to ECS:**
```bash
aws ecs create-task-definition \
  --family ikarus-storage-dashboard \
  --container-definitions '[{
    "name": "api",
    "image": "ACCOUNT.dkr.ecr.ap-south-1.amazonaws.com/ikarus-storage-dashboard-api:1.0",
    "portMappings": [{"containerPort": 3001}],
    "environment": [
      {"name": "PORT", "value": "3001"},
      {"name": "NODE_ENV", "value": "production"}
    ]
  }]'

aws ecs create-service \
  --cluster ikarus-prod \
  --service-name storage-dashboard \
  --task-definition ikarus-storage-dashboard \
  --desired-count 2 \
  --load-balancers targetGroupArn=arn:aws:elasticloadbalancing:...
```

## Sync Job Deployment

### Option 1: AWS EventBridge + Lambda

**Lambda function for sync:**
```python
# lambda_sync.py
import boto3
import subprocess

s3 = boto3.client('s3')

def handler(event, context):
    org_id = event.get('orgId')
    
    cmd = ['node', 'sync_sizes.js']
    if org_id:
        cmd.extend(['--org', org_id])
    
    result = subprocess.run(cmd, capture_output=True, text=True)
    
    return {
        'statusCode': 200 if result.returncode == 0 else 500,
        'body': result.stdout
    }
```

**Schedule with EventBridge:**
```bash
# Daily sync at 2 AM UTC
aws events put-rule \
  --name ikarus-storage-sync-daily \
  --schedule-expression "cron(0 2 * * ? *)"

aws events put-targets \
  --rule ikarus-storage-sync-daily \
  --targets "Id"="1","Arn"="arn:aws:lambda:...:function:sync-handler"
```

### Option 2: Cron Job on EC2

```bash
# Add to crontab
crontab -e

# Daily sync at 2 AM
0 2 * * * cd /home/app/ikarus-delta-storage-fix && node sync_sizes.js >> /var/log/sync.log 2>&1

# Weekly full sync Sunday 3 AM
0 3 * * 0 cd /home/app/ikarus-delta-storage-fix && node sync_sizes.js >> /var/log/sync.log 2>&1

# Org-specific sync every 6 hours
0 */6 * * * cd /home/app/ikarus-delta-storage-fix && node sync_sizes.js --org org-123 >> /var/log/sync.log 2>&1
```

### Option 3: AWS Batch

**Job definition:**
```json
{
  "jobDefinitionName": "ikarus-sync-job",
  "type": "container",
  "containerProperties": {
    "image": "ACCOUNT.dkr.ecr.ap-south-1.amazonaws.com/ikarus-sync:1.0",
    "vcpus": 2,
    "memory": 1024,
    "environment": [
      {"name": "NODE_ENV", "value": "production"}
    ]
  }
}
```

**Submit job:**
```bash
aws batch submit-job \
  --job-name ikarus-daily-sync \
  --job-queue ikarus-prod-queue \
  --job-definition ikarus-sync-job
```

## Frontend Deployment

### Option 1: Static Hosting (S3 + CloudFront)

```bash
# Build React app
npm run build

# Upload to S3
aws s3 sync build/ s3://ikarus-dashboard-prod/

# Invalidate CloudFront cache
aws cloudfront create-invalidation \
  --distribution-id E123ABC \
  --paths "/*"
```

### Option 2: Embedded in Web App

Copy React component into main web app:
```bash
cp -r src/components/storage-dashboard /path/to/web-app/src/components/
```

Update web app to include the component.

### Option 3: Standalone React App on Vercel

```bash
# Initialize Vercel
vercel link

# Deploy
vercel --prod
```

**vercel.json:**
```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "build",
  "env": {
    "REACT_APP_API_URL": "@api-url"
  }
}
```

## Security Hardening

### 1. IAM Roles

**For API service:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "dynamodb:Query",
        "dynamodb:Scan",
        "dynamodb:GetItem"
      ],
      "Resource": "arn:aws:dynamodb:ap-south-1:*:table/ikarus-delta-size-registry"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::ikarus-delta-hierarchial-assets-storage"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::ikarus-delta-hierarchial-assets-storage/assets/configurations/*"
    }
  ]
}
```

### 2. Encryption

```bash
# Enable DynamoDB encryption at rest
aws dynamodb update-table \
  --table-name ikarus-delta-size-registry \
  --sse-specification Enabled=true,SSEType=KMS

# Enable S3 bucket encryption
aws s3api put-bucket-encryption \
  --bucket ikarus-delta-hierarchial-assets-storage \
  --server-side-encryption-configuration '{...}'
```

### 3. CORS Configuration

**Production API:**
```javascript
// query_api.js
const cors = require('cors');

app.use(cors({
  origin: 'https://yourdomain.com',
  credentials: true,
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
}));
```

### 4. Rate Limiting

```javascript
const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100
});

app.use('/api/', limiter);
```

## Monitoring & Alerts

### CloudWatch Metrics

```bash
# Monitor API latency
aws cloudwatch put-metric-alarm \
  --alarm-name storage-api-latency \
  --alarm-description "Alert if API latency > 1s" \
  --metric-name Duration \
  --namespace AWS/Lambda \
  --statistic Average \
  --period 300 \
  --threshold 1000 \
  --comparison-operator GreaterThanThreshold

# Monitor DynamoDB throttling
aws cloudwatch put-metric-alarm \
  --alarm-name dynamodb-throttle \
  --metric-name ConsumedWriteCapacityUnits \
  --namespace AWS/DynamoDB \
  --threshold 100
```

### Logging

```bash
# Enable CloudWatch logs for Lambda
aws logs create-log-group --log-group-name /aws/lambda/ikarus-sync
aws logs put-retention-policy \
  --log-group-name /aws/lambda/ikarus-sync \
  --retention-in-days 30
```

## Rollback Plan

1. **API Update Failed:**
   - Revert Lambda function: `aws lambda update-function-code --function-name ikarus-storage-dashboard-api --s3-bucket ... --s3-key previous-version.zip`
   - Or restart previous ECS task definition

2. **Data Corruption:**
   - Restore DynamoDB from backup
   - Re-run sync to refresh all data

3. **Sync Job Issues:**
   - Check CloudWatch logs for errors
   - Run manual sync with scoped flags
   - Verify S3 bucket access and Firestore file

## Maintenance

### Regular Tasks

- Weekly: Monitor API latency and DynamoDB metrics
- Monthly: Review and optimize DynamoDB capacity
- Quarterly: Audit IAM permissions, update dependencies
- Yearly: Disaster recovery drill, cost optimization review

### Backup Strategy

```bash
# Daily DynamoDB backup
aws dynamodb create-backup \
  --table-name ikarus-delta-size-registry \
  --backup-name ikarus-backup-$(date +%Y%m%d)

# Archive old backups to S3
aws s3 cp s3://backups/ s3://archive/ --recursive
```
