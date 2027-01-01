#!/bin/bash
# Builds the last commit, and starts it on the machine. From the root of the repository:
#   AWS_PROFILE=chatdraw AWS_REGION=ap-northeast-2 apps/server/aws/release.sh
set -euo pipefail
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo 'Commit your changes first.'; exit 1; }
here=apps/server/aws
version=$(git rev-parse --short HEAD)
images=$(aws ecr describe-repositories --repository-names chatdraw --query 'repositories[0].repositoryUri' --output text)
machine=$(aws ec2 describe-instances --filters Name=tag:Name,Values=chatdraw Name=instance-state-name,Values=running --query 'Reservations[0].Instances[0].InstanceId' --output text)

docker build --platform linux/arm64 -f apps/server/Dockerfile -t "$images:server-$version" .
docker build --platform linux/arm64 -f $here/caddy.Dockerfile -t "$images:caddy-$version" $here
aws ecr get-login-password | docker login --username AWS --password-stdin "${images%%/*}"
docker push "$images:server-$version"
docker push "$images:caddy-$version"

steps="export VERSION=$version COMPOSE=$(base64 < $here/compose.yaml | tr -d '\n')
echo $(base64 < $here/on-machine.sh | tr -d '\n') | base64 -d | bash"
id=$(aws ssm send-command --instance-ids "$machine" --document-name AWS-RunShellScript --comment "chatdraw $version" \
  --parameters "$(jq -n --arg steps "$steps" '{commands: [$steps]}')" --query Command.CommandId --output text)
# One wait gives up after 100 seconds.
for _ in 1 2 3 4; do aws ssm wait command-executed --command-id "$id" --instance-id "$machine" 2> /dev/null && break; done
aws ssm get-command-invocation --command-id "$id" --instance-id "$machine" --query '[Status,StandardOutputContent,StandardErrorContent]' --output text | tail -30
[ "$(aws ssm get-command-invocation --command-id "$id" --instance-id "$machine" --query Status --output text)" = Success ]

# CloudFront only keeps files that get a new name in every version, so there is nothing to clear there.
site=https://chatdraw.app
curl -sf --retry 5 --retry-all-errors $site/health && echo
for file in $(curl -sf $site/ | grep -oE '/live/assets/[A-Za-z0-9._-]+\.(js|css)' | sort -u); do curl -sf -o /dev/null "$site$file" && echo "$file"; done
