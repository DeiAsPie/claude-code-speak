#!/usr/bin/env bash
# Save the text on stdin as the last reply, private to the user.
# Usage: save-reply.sh <state dir> <file>
# The directory gets mode 0700 and the file mode 0600, also when they exist from an older script with a wider mode.
set -euo pipefail
umask 077
mkdir --parents "$1"
chmod 700 "$1"
cat > "$2"
chmod 600 "$2"
