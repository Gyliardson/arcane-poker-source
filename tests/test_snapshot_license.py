from hashlib import sha256
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OFFICIAL_POLYFORM_SHA256 = "ffcca38841adb694b6f380647e15f17c446a4d1656fed51a1e2041d064c94cc8"


def test_official_license_survives_checkout_without_line_ending_conversion():
    assert sha256((ROOT / "LICENSE").read_bytes()).hexdigest() == OFFICIAL_POLYFORM_SHA256
