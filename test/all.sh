#!/bin/bash
# Runs every test; exits non-zero if any fails. Deploy only when this passes.
# Browser tests that need the real rota files (test/data/*.xlsx, never committed) skip themselves when the files are missing.
cd "$(dirname "$0")/.."; fail=0
for t in check-imports; do out=$(node tools/$t.mjs 2>&1); code=$?; if [ $code -ne 0 ]; then echo "✗ $t"; echo "$out" | head -8; fail=1; else echo "✓ $t"; fi; done
for t in mandarin parse.test nurses labor career plans daily changes board v24 field photo pdfgrid swap2 sites places journal roster v27 v28 v221 v223 v224 v225 noemoji outbox outboxui shared v230 v230ui v231 v2311 v232 kit hub bytag twopeople onephone looks quiet cloud mirror wide sw updates smoke; do
  out=$(timeout 600 node test/$t.mjs 2>&1); code=$?
  if [ $code -ne 0 ] || echo "$out" | grep -q "✗\|FAILED"; then echo "✗ $t"; echo "$out" | grep -E "✗|FAILED|Error" | head -6; fail=1; else echo "✓ $t"; fi
done
exit $fail
