#!/bin/zsh
set -eu
cd -- "${0:A:h}"
if ! command -v python3 >/dev/null || ! python3 -I -B -c 'import sys; sys.exit(sys.version_info < (3, 9))'; then
  print '拾年需要 Python 3.9 或更高版本。请安装后再双击。'
  exit 1
fi
exec python3 -I -B ./server.py --open "$@"
