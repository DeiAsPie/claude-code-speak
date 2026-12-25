#!/usr/bin/env bash
# Save the text on stdin as the last reply, private to the user.
# Usage: save-reply.sh <state dir> <file>
# The directory gets mode 0700 and the file mode 0600, also when they exist from an older script with a wider mode.
set -euo pipefail
umask 077
mkdir --parents "$1"
chmod 700 "$1"
# Write a new private file (mktemp gives it mode 0600), then put it in place in one step.
# So the text is never in a wider file, and two sessions that save together leave one whole reply.
new="$(mktemp "$1/.save.XXXXXX")"
trap 'rm --force "$new"' EXIT
cat > "$new"
mv --force --no-target-directory "$new" "$2"
