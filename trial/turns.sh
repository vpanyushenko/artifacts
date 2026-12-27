#!/bin/bash
# Main and this branch in turns, on one machine, in the order given: the first take is on a cold one. One with @history opens its steps there.
bad=0
for take in "$@"; do way=; case $take in *@*) way=${take#*@};; esac; SIDE=${take%@*} WAY=$way node trial/own.ts || bad=1; done
exit $bad
