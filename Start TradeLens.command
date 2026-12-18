#!/bin/zsh
cd -- "${0:A:h}/TradeLens" || exit 1
exec /usr/bin/python3 -B server.py "$@"
