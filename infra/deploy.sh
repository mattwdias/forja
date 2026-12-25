#!/bin/bash
# Publica a versão atual do repositório na AWS: código das 3 Lambdas, rotas do API Gateway e o site.
# Roda no GitHub Actions a cada push na main (.github/workflows/deploy.yml) e também na sua máquina,
# com credenciais AWS no ambiente:  bash infra/deploy.sh
# A pilha precisa existir (infra/bootstrap.sh).
set -euo pipefail
cd "$(dirname "$0")/.."
STACK=${FORJA_STACK:-forja}
export AWS_DEFAULT_REGION=${AWS_REGION:-${AWS_DEFAULT_REGION:-sa-east-1}}
REGION=$AWS_DEFAULT_REGION
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
out() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
BUCKET=$(out BucketName); DIST=$(out DistributionId); API=$(out ApiId); URL=$(out SiteUrl); APIURL=$(out ApiUrl)
ID="$(git rev-parse --short=12 HEAD 2>/dev/null || echo local)-$(date -u +%Y%m%d%H%M%S)"
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
echo "== Versão $ID ($STACK em $REGION)"

echo "== 1/5 Frontend"
npm run build --silent

echo "== 2/5 Pacote das Lambdas"
mkdir -p "$WORK/pkg/backend"
cp package.json package-lock.json "$WORK/pkg/"
cp backend/package.json "$WORK/pkg/backend/"
npm -w backend run bundle --silent -- --log-level=warning --outfile="$WORK/pkg/backend/lambda.mjs"  # todo o TypeScript num arquivo só
cp -R frontend/dist "$WORK/pkg/backend/site"  # sem CDN o site vem da Lambda (http/app.ts)
# --ignore-scripts: o better-sqlite3 já traz o binário pronto para Linux (prebuilds/), nada a compilar
(cd "$WORK/pkg" && npm ci --omit=dev --workspace backend --include-workspace-root=false --ignore-scripts --no-audit --no-fund --loglevel=error)
# só o binário do SQLite da Lambda (linux-arm64) vai junto
find "$WORK/pkg/node_modules/better-sqlite3/prebuilds" -type f ! -name 'linux-arm64.node' -delete
rm -rf "$WORK/pkg/node_modules/better-sqlite3/deps" "$WORK/pkg/node_modules/better-sqlite3/src"
mv "$WORK/pkg/node_modules" "$WORK/pkg/backend/node_modules"
(cd "$WORK/pkg/backend" && zip -qr -X "$WORK/lambda.zip" .)
echo "   $(du -h "$WORK/lambda.zip" | cut -f1) compactado"
aws s3 cp "$WORK/lambda.zip" "s3://$BUCKET/releases/$ID.zip" --only-show-errors
for fn in app assistant voice; do
  aws lambda update-function-code --function-name "forja-backend-$fn" --s3-bucket "$BUCKET" --s3-key "releases/$ID.zip" --query LastUpdateStatus --output text >/dev/null
done
for fn in app assistant voice; do aws lambda wait function-updated-v2 --function-name "forja-backend-$fn"; done

echo "== 3/5 Rotas do API Gateway"
node infra/api.ts "$REGION" "$ACCOUNT" > "$WORK/api.json"
aws apigateway put-rest-api --rest-api-id "$API" --mode overwrite --fail-on-warnings --body "fileb://$WORK/api.json" --query name --output text >/dev/null
aws apigateway create-deployment --rest-api-id "$API" --stage-name prod --description "$ID" --query id --output text >/dev/null
# limite por segundo na API toda: protege a conta (e o grátis) de abuso
aws apigateway update-stage --rest-api-id "$API" --stage-name prod --patch-operations \
  'op=replace,path=/*/*/throttling/rateLimit,value=20' 'op=replace,path=/*/*/throttling/burstLimit,value=40' --query stageName --output text >/dev/null

echo "== 4/5 Site"
# ai/ são os modelos de voz (enviados uma vez pelo bootstrap): ficam fora do --delete
# (as mesmas regras de cache do http/app.ts: o que tem hash no nome nunca muda; páginas e workers são conferidos sempre)
SITE="s3://$BUCKET/site"; HASHED=(--include 'main-*' --include 'styles-*' --include 'chunk-*'); FRESH=(--include '*.html' --include 'sw.js' --include 'voz-*.js')
aws s3 cp frontend/dist "$SITE" --recursive --exclude '*' "${HASHED[@]}" --cache-control 'public, max-age=31536000, immutable' --only-show-errors
aws s3 sync frontend/dist "$SITE" --exclude 'main-*' --exclude 'styles-*' --exclude 'chunk-*' --exclude '*.html' --exclude 'sw.js' --exclude 'voz-*.js' --cache-control 'public, max-age=3600' --only-show-errors
aws s3 cp frontend/dist "$SITE" --recursive --exclude '*' "${FRESH[@]}" --cache-control 'no-cache' --only-show-errors
aws s3 sync frontend/dist "$SITE" --delete --size-only --exclude 'ai/*' --only-show-errors
[ -n "$DIST" ] && [ "$DIST" != None ] && aws cloudfront create-invalidation --distribution-id "$DIST" --paths '/*' --query Invalidation.Id --output text >/dev/null

echo "== 5/5 Conferindo"
CHECK="${URL%/}"; case "$CHECK" in https://*) ;; *) CHECK="$APIURL";; esac  # pilha antiga sem SiteUrl
for i in $(seq 1 12); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "$CHECK/api/health" || true)
  [ "$code" = 200 ] && break; sleep 5
done
[ "$code" = 200 ] || { echo "A API não respondeu (HTTP $code) em $CHECK/api/health"; exit 1; }
code=$(curl -s -o /dev/null -w '%{http_code}' "$CHECK/" || true)
[ "$code" = 200 ] || { echo "O site não abriu (HTTP $code) em $CHECK/"; exit 1; }
echo "== Pronto: $CHECK/"
