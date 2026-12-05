"""part26 R23 -- the desktop startup window contract.

The pre-R430 ``tauri.conf.json`` shipped ``width 1440 x height 900``
with ``fullscreen: false`` and no ``maximized`` key, so the installed
app opened in a smallish restored window.  The part26 Phase-15
requirement: start MAXIMIZED -- a normal decorated, resizable desktop
window (never fullscreen/kiosk), exactly as the Tauri v2 window
configuration reference prescribes (``maximized: true`` on the window
object; the native title bar and close/minimize/maximize controls stay).

The installed-app dimension (first launch, relaunch, DPI 100-200%,
multi-monitor, taskbar avoidance) is the uninstaller-matrix lane's
territory and is honestly reported there; this file pins the config
truth the binary is built from.
"""

from __future__ import annotations

import json
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
TAURI_CONF = TOOLKIT / "src-tauri" / "tauri.conf.json"


def _window_config() -> dict:
    conf = json.loads(TAURI_CONF.read_text(encoding="utf-8"))
    windows = conf["app"]["windows"]
    assert windows, "the app must configure at least one window"
    return windows[0]


def test_startup_window_is_maximized() -> None:
    window = _window_config()
    assert window.get("maximized") is True, (
        "the main window must start maximized (part26 R23) -- add "
        '"maximized": true to the app.windows entry in tauri.conf.json'
    )


def test_maximized_is_not_fullscreen_or_kiosk() -> None:
    window = _window_config()
    assert window.get("fullscreen") is False, (
        "maximized is NOT fullscreen -- the decorated window keeps its "
        "title bar and system controls"
    )
    assert not window.get("kiosk", False), "kiosk mode is forbidden here"


def test_window_stays_decorated_and_resizable() -> None:
    window = _window_config()
    assert window.get("resizable") is True, (
        "the maximized window must remain user-resizable after restore"
    )
    assert "decorations" not in window or window["decorations"] is not False, (
        "the native title bar must not be stripped"
    )
    # the restore geometry stays declared for the un-maximize path
    assert window.get("width") == 1440 and window.get("height") == 900
    assert window.get("minWidth") == 1024 and window.get("minHeight") == 700
