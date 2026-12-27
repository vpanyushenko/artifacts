#!/bin/bash
# Main and this branch in turns, on one machine, in the order given: the first take is on a cold one.
bad=0
for side in "$@"; do SIDE=$side node trial/own.ts || bad=1; done
exit $bad
