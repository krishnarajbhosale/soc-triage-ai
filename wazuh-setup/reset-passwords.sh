#!/bin/bash
# Reset Wazuh API passwords
cd /var/ossec

# Try to find the password tool
TOOL=$(find / -name "wazuh_passwords_tool*" -type f 2>/dev/null | head -1)

if [ -z "$TOOL" ]; then
  echo "Password tool not found, trying wazuh-passwords-tool..."
  TOOL=$(find / -name "wazuh-passwords-tool*" -type f 2>/dev/null | head -1)
fi

if [ -z "$TOOL" ]; then
  echo "Trying Python script..."
  python3 /var/ossec/api/scripts/wazuh_passwords_tool.py -u wazuh -p Krishna1234
else
  echo "Found tool at: $TOOL"
  $TOOL -u wazuh -p Krishna1234
  $TOOL -u wazuh-wazuh -p Krishna1234
fi

echo "Done. Try credentials: wazuh / Krishna1234"
