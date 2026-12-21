#!/bin/bash
# sheet.sh <run-dir>... : one contact sheet per run (asked / answered frames), for reviewing many levels at a glance (verification tooling)
exec node "$(dirname "$0")/sheet.mjs" "$@"
