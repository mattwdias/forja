#!/bin/bash
# Cria (ou atualiza) toda a infraestrutura da Forja na AWS e faz o primeiro deploy. Pode rodar de novo à vontade.
# Uso, com credenciais de administrador no ambiente:
#   MAIL_FROM='Forja <voce@email.com>' ALERT_EMAIL=voce@email.com bash infra/bootstrap.sh
# Variáveis opcionais:
#   AWS_REGION (sa-east-1)  GITHUB_REPO (dono/repo do git remote)  MAIL_FROM (remetente dos e-mails, verificado no SES)
#   SES_VERIFY="a@x.com b@y.com" (enquanto o SES está em sandbox, só envia para endereços verificados)
#   ALERT_EMAIL (alerta de gasto acima de US$ 1)  MODELS=1 (envia os modelos de voz de backend/data/ai)  SKIP_DEPLOY=1
#   CDN=false (conta nova: até o suporte da AWS liberar o CloudFront, sobe só API, Lambdas e banco)
set -euo pipefail
cd "$(dirname "$0")/.."
STACK=forja
export AWS_DEFAULT_REGION=${AWS_REGION:-sa-east-1}
REPO=${GITHUB_REPO:-$(git remote get-url origin | sed -E 's#(git@github.com:|https://github.com/)##; s#\.git$##')}
aws sts get-caller-identity --query Account --output text >/dev/null || { echo 'Sem credenciais AWS.'; exit 1; }
# formato do "sub" no token do GitHub (repositórios novos usam ids fixos: repo:dono@id/repo@id)
SUBJECT=$(gh api "repos/$REPO/actions/oidc/customization/sub" --jq 'select(.use_immutable_subject) | .sub_claim_prefix' 2>/dev/null || true)

# segredo entre CloudFront e API: nasce uma vez e fica no SSM (SecureString)
SECRET=$(aws ssm get-parameter --name /forja/env/FORJA_ORIGIN_SECRET --with-decryption --query Parameter.Value --output text 2>/dev/null || true)
if [ -z "$SECRET" ]; then
  SECRET=$(openssl rand -hex 32)
  aws ssm put-parameter --name /forja/env/FORJA_ORIGIN_SECRET --type SecureString --value "$SECRET" --overwrite >/dev/null
fi
OIDC=true
if aws iam list-open-id-connect-providers --query 'OpenIDConnectProviderList[].Arn' --output text | grep -q token.actions.githubusercontent.com; then
  aws cloudformation describe-stack-resource --stack-name "$STACK" --logical-resource-id OidcProvider >/dev/null 2>&1 || OIDC=false
fi

echo "== CloudFormation ($STACK em $AWS_DEFAULT_REGION)"
aws cloudformation deploy --stack-name "$STACK" --template-file infra/forja.yml --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset \
  --parameter-overrides "GitHubRepo=$REPO" "OriginSecret=$SECRET" "CreateOidcProvider=$OIDC" "AlertEmail=${ALERT_EMAIL:-}" "EnableCdn=${CDN:-true}" "GitHubSubjectPrefix=${SUBJECT:-}"
out() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
URL=$(out SiteUrl); BUCKET=$(out BucketName)

# configuração das Lambdas (lida a cada partida): /forja/env/<VARIÁVEL>
put() { aws ssm put-parameter --name "/forja/env/$1" --type "${3:-String}" --value "$2" --overwrite >/dev/null; }
put FORJA_PUBLIC_URL "$URL"  # com CDN, o CloudFront; sem, o próprio API Gateway (.../prod/)
if [ -n "${MAIL_FROM:-}" ]; then
  put FORJA_MAIL_FROM "$MAIL_FROM"
  ADDR=$(echo "$MAIL_FROM" | sed -E 's/.*<([^>]+)>.*/\1/')
  for e in $ADDR ${SES_VERIFY:-}; do
    if ! aws sesv2 get-email-identity --email-identity "$e" >/dev/null 2>&1; then
      aws sesv2 create-email-identity --email-identity "$e" >/dev/null
      echo "   SES: a AWS mandou um e-mail de verificação para $e (clique no link)."
    fi
  done
fi

# modelos de voz: data/ai/hf/<repo>/<revisão>/<arquivo> -> site/ai/hf/<repo>/resolve/main/<arquivo> (mesmo caminho que o app pede)
if [ "${MODELS:-}" = 1 ] && [ -d backend/data/ai ]; then
  echo "== Modelos de voz"
  for d in backend/data/ai/hf/*/*/*/; do
    repo=$(echo "$d" | awk -F/ '{print $5"/"$6}')
    aws s3 sync "$d" "s3://$BUCKET/site/ai/hf/$repo/resolve/main/" --cache-control 'public, max-age=31536000, immutable' --only-show-errors
  done
  [ -d backend/data/ai/npm ] && aws s3 sync backend/data/ai/npm "s3://$BUCKET/site/ai/npm/" --cache-control 'public, max-age=31536000, immutable' --exclude '*' --include '*.js' --include '*.mjs' --include '*.wasm' --only-show-errors
  for f in $(aws s3api list-objects-v2 --bucket "$BUCKET" --prefix site/ai/npm/ --query "Contents[?ends_with(Key, '.mjs')].Key" --output text); do
    aws s3 cp "s3://$BUCKET/$f" "s3://$BUCKET/$f" --content-type text/javascript --metadata-directive REPLACE --cache-control 'public, max-age=31536000, immutable' --only-show-errors
  done
fi

# GitHub: a função que o workflow assume (não é segredo)
ROLE=$(out GitHubRoleArn)
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  gh variable set AWS_ROLE_ARN --repo "$REPO" --body "$ROLE" >/dev/null && echo "   GitHub: variável AWS_ROLE_ARN gravada em $REPO"
else echo "   GitHub: crie a variável de repositório AWS_ROLE_ARN = $ROLE"; fi

[ "${SKIP_DEPLOY:-}" = 1 ] || bash infra/deploy.sh
echo; echo "Site: $URL"
