"""Pin the instance-wide UI language setting.

The dashboard keeps a per-browser override in localStorage. This setting is
the fallback when a browser has no override yet: a new origin, a different
port or hostname, or a fresh browser profile should still open in the
instance's chosen language instead of always falling back to Simplified.
"""
import os
import sys
import tempfile
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "backend"))
_TMP = tempfile.mkdtemp(prefix="wb-ui-language-")
_ACCOUNTS = os.path.join(_TMP, "accounts")
os.makedirs(_ACCOUNTS, exist_ok=True)

import wb_settings as S

PASS = FAIL = 0


def check(label, cond, extra=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print("  [PASS] " + label)
    else:
        FAIL += 1
        print("  [FAIL] " + label + ("  " + str(extra) if extra else ""))


check("custom default is Vietnamese", S.ui_language(_ACCOUNTS) == "vi")
check("set returns the stored value", S.set_ui_language(_ACCOUNTS, "zh-Hant") == "zh-Hant")
check("read back Traditional Chinese", S.ui_language(_ACCOUNTS) == "zh-Hant")
check("set English", S.set_ui_language(_ACCOUNTS, "en") == "en")
check("read back English", S.ui_language(_ACCOUNTS) == "en")
check("set Vietnamese", S.set_ui_language(_ACCOUNTS, "vi") == "vi")
check("read back Vietnamese", S.ui_language(_ACCOUNTS) == "vi")
check("back to Simplified", S.set_ui_language(_ACCOUNTS, "zh") == "zh")
check("read back Simplified", S.ui_language(_ACCOUNTS) == "zh")

for bad in ("", "zh-TW", "EN", None, True, 1):
    try:
        S.set_ui_language(_ACCOUNTS, bad)
    except ValueError:
        check("reject %r" % (bad,), True)
    else:
        check("reject %r" % (bad,), False, "no ValueError")

# Exercise the actual settings-save handler as well as the storage layer.
# This catches a route that accepts the original three languages but rejects vi.
os.environ["ACCOUNTS_DIR"] = _ACCOUNTS
os.environ["WB_PROXY_USAGE_DIR"] = os.path.join(_TMP, "usage")
import wb_proxy as proxy


class LanguageRequest:
    def _json(self, status, payload):
        return status, payload

    def _error(self, status, message, kind=""):
        return status, {"error": message}


with mock.patch.object(proxy, "ACCOUNTS_DIR", _ACCOUNTS):
    for language in S.UI_LANGUAGE_VALUES:
        status, result = proxy.Handler._apply_settings_save(
            LanguageRequest(), {"ui_language": language})
        check("save route accepts " + language,
              status == 200 and result.get("ui_language") == language, result)
    status, result = proxy.Handler._apply_settings_save(
        LanguageRequest(), {"ui_language": "invalid"})
    check("save route rejects an unsupported language", status == 400, result)

print("PASS=%d FAIL=%d" % (PASS, FAIL))
sys.exit(1 if FAIL else 0)
