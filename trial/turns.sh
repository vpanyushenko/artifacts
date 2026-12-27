#!/bin/bash
# Main and this branch in turns, on one machine.
bad=0
for side in after hold after hold; do SIDE=$side node trial/own.ts || bad=1; done
exit $bad
