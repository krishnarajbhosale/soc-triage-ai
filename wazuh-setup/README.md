# Wazuh Password Reset

If Wazuh API shows "Invalid credentials", run these commands in order:

## Step 1 - Wait for full initialization (10-15 minutes after docker compose up)
docker compose ps
# All should show "healthy" before proceeding

## Step 2 - Check what users exist
docker compose exec wazuh.manager curl -k \
  https://localhost:55000/security/users \
  -H "Authorization: Basic $(echo -n 'wazuh-wazuh:wazuh-wazuh' | base64)"

## Step 3 - Reset password using the change_password endpoint
docker compose exec wazuh.manager curl -k -X PUT \
  https://localhost:55000/security/users/1 \
  -H "Content-Type: application/json" \
  -d '{"password":"Krishna1234"}' \
  -u "wazuh-wazuh:wazuh-wazuh"

## Step 4 - Try the internal password changer
docker compose exec wazuh.indexer bash -c \
  "/usr/share/wazuh-indexer/plugins/opensearch-security/tools/hash.sh -p Krishna1234"

## Step 5 - Update backend/.env
WAZUH_USER=wazuh-wazuh
WAZUH_PASSWORD=Krishna1234
