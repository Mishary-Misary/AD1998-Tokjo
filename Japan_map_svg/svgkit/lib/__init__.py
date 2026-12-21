import sys

# Windows の既定の文字コード（cp932）で表示できない文字があっても、止まらないようにする
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors="replace")
    except Exception:  # noqa: BLE001
        pass
