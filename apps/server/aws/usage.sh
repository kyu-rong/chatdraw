#!/bin/bash
# How much chatdraw was used on each of the last days. From the root of the repository:
#   AWS_PROFILE=chatdraw AWS_REGION=ap-northeast-2 apps/server/aws/usage.sh
set -euo pipefail
here=$(dirname "$0")
machine=$(aws ec2 describe-instances --filters Name=tag:Name,Values=chatdraw Name=instance-state-name,Values=running --query 'Reservations[0].Instances[0].InstanceId' --output text)
steps="cd /opt/chatdraw && echo $(base64 < "$here/usage.sql" | tr -d '\n') | base64 -d | docker compose exec -T db psql -U postgres chatdraw"
id=$(aws ssm send-command --instance-ids "$machine" --document-name AWS-RunShellScript --comment 'chatdraw usage' \
  --parameters "$(jq -n --arg steps "$steps" '{commands: [$steps]}')" --query Command.CommandId --output text)
aws ssm wait command-executed --command-id "$id" --instance-id "$machine" || true
aws ssm get-command-invocation --command-id "$id" --instance-id "$machine" --query '[StandardOutputContent,StandardErrorContent]' --output text
