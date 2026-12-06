"""Integrity, provenance, license, and settings tests for Arcane Poker audio assets."""

from __future__ import annotations

import json
from pathlib import Path

from arcane_poker.config.balance import PowerId
from arcane_poker.persistence.store import LocalStore, UserSettings
from arcane_poker.progression.guardians import GUARDIAN_ABILITIES

ROOT = Path(__file__).resolve().parents[1]
AUDIO_DIR = ROOT / "frontend" / "public" / "audio"
MANIFEST_PATH = AUDIO_DIR / "manifest.json"
PROVENANCE_PATH = ROOT / "docs" / "AUDIO_PROVENANCE_MANIFEST.json"
LICENSES_DOC_PATH = ROOT / "docs" / "THIRD_PARTY_AUDIO_LICENSES.md"

EXPECTED_POWER_CUES = {f"power_{pid.value}" for pid in PowerId}
EXPECTED_GUARDIAN_CUES = {f"guardian_{gid}" for gid in GUARDIAN_ABILITIES}
EXPECTED_DOMAIN_AMBIENTS = {
    "ambient_menu",
    "ambient_emerald",
    "ambient_arcane_table",
    "ambient_amber",
    "ambient_amethyst",
}
EXPECTED_MUSIC_TRACKS = {"music_exploration", "music_duel"}
ALLOWED_LICENSES = {"CC0-1.0", "CC-BY-3.0", "CC-BY-4.0", "Original-Synthesis"}


def test_audio_manifest_complete_and_valid_ogg():
    assert MANIFEST_PATH.exists(), "manifest.json must exist"
    data = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    assets = data.get("assets", [])
    assert len(assets) >= 91, f"Expected at least 91 assets, found {len(assets)}"

    cue_map = {entry["id"]: entry for entry in assets}
    assert EXPECTED_POWER_CUES.issubset(cue_map.keys())
    assert EXPECTED_GUARDIAN_CUES.issubset(cue_map.keys())
    assert EXPECTED_DOMAIN_AMBIENTS.issubset(cue_map.keys())
    assert EXPECTED_MUSIC_TRACKS.issubset(cue_map.keys())
    assert "sealed_unseal" in cue_map
    assert "showdown_reveal" in cue_map
    assert "guardian_intro" in cue_map
    assert "act_transition" in cue_map

    for cue, entry in cue_map.items():
        rel_file = entry["file"]
        ogg_path = ROOT / "frontend" / "public" / rel_file
        assert ogg_path.exists(), f"Missing OGG for cue {cue}: {ogg_path}"
        raw = ogg_path.read_bytes()
        assert len(raw) > 512, f"OGG file suspiciously small for {cue}"
        assert raw[:4] == b"OggS", f"Invalid OGG container header for {cue}"
        assert entry["duration_sec"] > 0.04
        assert entry["true_peak_dbtp"] <= -1.0, f"Clipping risk on {cue}: {entry['true_peak_dbtp']}"
        assert entry["rms_dbfs"] > -40.0, f"Near-silent asset {cue}: {entry['rms_dbfs']}"
        if entry.get("loop_seam_jump") is not None:
            assert entry["loop_seam_jump"] < 0.03, f"Loop seam jump too high for {cue}"


def test_audio_provenance_manifest_and_license_segregation():
    assert PROVENANCE_PATH.exists(), "AUDIO_PROVENANCE_MANIFEST.json must exist"
    assert LICENSES_DOC_PATH.exists(), "THIRD_PARTY_AUDIO_LICENSES.md must exist"
    prov = json.loads(PROVENANCE_PATH.read_text(encoding="utf-8"))
    source_packs = prov.get("source_packs", [])
    derived = prov.get("derived_assets", [])
    assert len(source_packs) >= 15
    assert len(derived) >= 91

    pack_ids = {src["pack_id"] for src in source_packs}
    for src in source_packs:
        assert src["license"] in {"CC0-1.0", "CC-BY-3.0", "CC-BY-4.0"}, f"Disallowed license: {src['license']}"
        ev_file = ROOT / src["evidence_file"]
        assert ev_file.exists(), f"Missing license evidence file: {ev_file}"

    for item in derived:
        license_parts = {part.strip() for part in item["license"].split("+")}
        assert license_parts.issubset(ALLOWED_LICENSES), f"Disallowed license on {item['id']}: {item['license']}"
        assert (ROOT / item["output_file"]).exists(), f"Missing derived asset: {item['output_file']}"
        for src_layer in item.get("sources", []):
            pid = src_layer.get("pack_id")
            assert pid in pack_ids or pid == "complementary_dsp", f"Unknown pack_id {pid} on {item['id']}"


def test_user_settings_music_volume_roundtrip(tmp_path):
    store = LocalStore(root_dir=tmp_path)
    settings = UserSettings(
        master_volume=0.75,
        sfx_volume=0.82,
        ambient_volume=0.41,
        music_volume=0.33,
        muted=False,
    )
    profile = store.load_profile()
    profile.settings = settings
    store.save_profile(profile)
    reloaded = store.load_profile()
    assert abs(reloaded.settings.music_volume - 0.33) < 1e-6
    assert abs(reloaded.settings.ambient_volume - 0.41) < 1e-6
    assert abs(reloaded.settings.sfx_volume - 0.82) < 1e-6
    assert abs(reloaded.settings.master_volume - 0.75) < 1e-6


def test_sound_design_governance_docs():
    import re

    guidelines_path = ROOT / "docs" / "SOUND_DESIGN_GUIDELINES.md"
    assert guidelines_path.exists(), "docs/SOUND_DESIGN_GUIDELINES.md must exist"
    text = guidelines_path.read_text(encoding="utf-8")
    assert "DESIGN_SYSTEM.md" in text
    assert "THIRD_PARTY_AUDIO_LICENSES.md" in text
    assert "AUDIO_PROVENANCE_MANIFEST.json" in text

    agents_text = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
    assert "docs/SOUND_DESIGN_GUIDELINES.md" in agents_text
    assert "e2e/sound-design.spec.ts" in agents_text

    emoji_re = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")
    assert emoji_re.findall(text) == []
    assert (ROOT / "AGENTS.md").stat().st_size < 24_000


def test_goal06_1_remediation_preservation_and_semantic_hygiene():
    """Verify Goal 06.1 acoustic quality, approved-hash preservation, zero coins in Pacto, and 3+ candidates."""
    import hashlib

    prov = json.loads(PROVENANCE_PATH.read_text(encoding="utf-8"))
    assert prov.get("schema_version") == "1.1"
    derived_by_id = {d["id"]: d for d in prov.get("derived_assets", [])}

    # 1. Explicit creation_type classification on every asset
    valid_creation_types = {"original_synthesis", "hybrid_composition", "external_recording"}
    for aid, item in derived_by_id.items():
        assert item.get("creation_type") in valid_creation_types, f"Missing creation_type on {aid}"
        assert item.get("distribution_rights"), f"Missing distribution_rights on {aid}"

    # 2. Zero coin/money recordings in Arcana / Pacto / Sacrifice cues
    non_money_cues = {
        "power_pacto_arcano",
        "pact_recovery",
        "guardian_sacrificio",
        "arcana_gain",
        "arcana_spend",
        "concentrate_cast",
        "focus_gain",
    }
    for aid in non_money_cues:
        for src in derived_by_id[aid].get("sources", []):
            rel = src.get("source_rel_path", "").lower()
            assert not any(tok in rel for tok in ("coin", "gold", "cash", "money")), (
                f"Inappropriate money source '{rel}' found on magical cue {aid}"
            )

    # 3. Review catalog integrity: 3 artistically distinct variants for priority phases & Pacto
    review_cat_path = ROOT / "assets" / "audio_goal06_1_review" / "review_catalog.json"
    assert review_cat_path.exists(), "Arcane Audio Lab review_catalog.json must exist"
    review = json.loads(review_cat_path.read_text(encoding="utf-8"))
    assert review["total_assets"] == 91
    review_by_id = {it["id"]: it for it in review["items"]}

    for multi_id in (
        "phase_revelacao",
        "phase_convergencia",
        "phase_ascensao",
        "phase_river",
        "power_pacto_arcano",
        "pact_recovery",
    ):
        it = review_by_id[multi_id]
        assert it["status"] in {"remediated", "approved_v061"}
        assert it["previous_url"], f"Missing archived Goal 06 previous version for {multi_id}"
        dirs = {c["direction"] for c in it["candidates"]}
        assert {"ritualistic", "crystalline", "atmospheric"}.issubset(dirs), (
            f"Expected 3 distinct directions for {multi_id}, got {dirs}"
        )
        assert it["current_tail_cliff_db"] is not None and it["current_tail_cliff_db"] < 14.0, (
            f"Abrupt tail cliff detected on remediated {multi_id}: {it['current_tail_cliff_db']} dB"
        )
        for c in it["candidates"]:
            cand_file = ROOT / "assets" / "audio_goal06_1_review" / c["file_url"].replace("/audio-review/", "")
            assert cand_file.exists(), f"Missing candidate audio file: {cand_file}"
            assert c["true_peak_dbtp"] <= -1.0

    # 4. Bit-exact SHA-256 preservation of explicitly approved assets (updated for Goal 06.2 selections)
    selections_path = ROOT / "docs" / "AUDIO_APPROVED_SELECTIONS.json"
    assert selections_path.exists(), "docs/AUDIO_APPROVED_SELECTIONS.json must exist"
    selections = json.loads(selections_path.read_text(encoding="utf-8"))
    for aid, spec in selections["goal06_1_approved_canonical"].items():
        actual_sha = hashlib.sha256((AUDIO_DIR / f"{aid}.ogg").read_bytes()).hexdigest()
        assert actual_sha == spec["locked_sha256"], (
            f"Approved Goal 06.1 canonical asset {aid} ({spec['approved_variant']}) hash drifted!"
        )
    # Definitively approved Goal 06 assets + unrated beds must remain bit-exact
    preserved_hashes = selections.get("preserved_goal06_hashes", {})
    for group_key in (
        "goal06_approved_definitive_locked",
        "goal06_approved_with_optional_alternatives",
        "unrated_beds_preserved_until_contextual_review",
    ):
        for aid in selections[group_key]:
            actual_sha = hashlib.sha256((AUDIO_DIR / f"{aid}.ogg").read_bytes()).hexdigest()
            assert actual_sha == preserved_hashes[aid], f"Preserved asset {aid} hash drifted: {actual_sha}"

    # Goal 07 residual consolidation: 9 provisional production defaults + reversible backups
    provisional = selections.get("goal07_provisional_production_authorized", {})
    expected_provisional = {
        "concentrate_cast",
        "power_catalisador",
        "power_escudo_arcano",
        "showdown_win",
        "showdown_lose",
        "fragments_gain",
        "private_choice_open",
        "map_node_select",
        "map_node_select_2",
    }
    assert set(provisional.keys()) == expected_provisional
    for aid, spec in provisional.items():
        assert spec["approval_status"] == "provisional_production_authorized"
        actual_sha = hashlib.sha256((AUDIO_DIR / f"{aid}.ogg").read_bytes()).hexdigest()
        assert actual_sha == spec["promoted_sha256"], f"Provisional asset {aid} hash mismatch"
        prev_file = ROOT / spec["previous_archived_ogg"]
        assert prev_file.exists(), f"Missing reversible backup for {aid}: {prev_file}"
        assert hashlib.sha256(prev_file.read_bytes()).hexdigest() == spec["previous_sha256"]
    assert provisional["showdown_lose"]["promoted_variant"] == "v062_fix_tail"
    assert any("v062_csound_alt" in u for u in provisional["showdown_lose"]["unselected_candidates"])


def test_goal06_2_complete_sonic_identity_and_dynamic_menu():
    """Verify Goal 06.2 catalog enrichment, variant hygiene, distinct act_transition, and dynamic menu layer."""
    import hashlib

    orig_fb_path = ROOT / "docs" / "feedback" / "arcane_poker_audio_feedback_v061_original.json"
    assert orig_fb_path.exists(), "Preserved Goal 06.1 feedback JSON must exist"
    orig_fb = json.loads(orig_fb_path.read_text(encoding="utf-8"))
    assert len(orig_fb.get("evaluations", {})) == 88

    review_path = ROOT / "assets" / "audio_goal06_1_review" / "review_catalog.json"
    review = json.loads(review_path.read_text(encoding="utf-8"))
    assert review.get("version") == "0.6.2"
    assert review["total_assets"] == 91
    assert review.get("approved_v061_count") == 10
    assert review.get("remediated_v062_count") == 59

    # Ensure no cue defaults to a non-existent variant (fixes old `ritualistic` default bug)
    for it in review["items"]:
        assert it.get("friendly_name"), f"Missing friendly_name on {it['id']}"
        assert it.get("playback_context"), f"Missing playback_context on {it['id']}"
        valid_vars = {"current", "previous"} | {c["direction"] for c in it.get("candidates", [])}
        assert it.get("default_variant") in valid_vars, (
            f"Invalid default_variant '{it.get('default_variant')}' on {it['id']}; valid={valid_vars}"
        )
        if it.get("status") == "remediated_v062":
            assert it.get("current_tail_cliff_db") is not None and it["current_tail_cliff_db"] < 14.0, (
                f"Tail cliff too high on remediated v062 {it['id']}: {it.get('current_tail_cliff_db')} dB"
            )

    # Verify act_transition & journey_voluntary_end broke Jingle_Achievement_00.wav duplication
    assert hashlib.sha256((AUDIO_DIR / "act_transition.ogg").read_bytes()).hexdigest() != hashlib.sha256(
        (AUDIO_DIR / "showdown_win.ogg").read_bytes()
    ).hexdigest()
    prov = json.loads(PROVENANCE_PATH.read_text(encoding="utf-8"))
    derived_by_id = {d["id"]: d for d in prov["derived_assets"]}
    for unique_id in ("act_transition", "journey_voluntary_end"):
        for src in derived_by_id[unique_id].get("sources", []):
            assert "jingle_achievement" not in src.get("source_rel_path", "").lower(), (
                f"{unique_id} must not reuse Jingle_Achievement_00.wav"
            )

    # Verify showdown_lose explicit tail-fix candidate exists and fixes cutoff cleanly
    review_by_id = {it["id"]: it for it in review["items"]}
    sl_fix = next((c for c in review_by_id["showdown_lose"]["candidates"] if c["direction"] == "v062_fix_tail"), None)
    assert sl_fix is not None and sl_fix["max_30ms_cliff_db"] < 12.0

    # Verify experimental Dynamic Menu Ambience layer is valid & NOT promoted to production
    dyn_manifest_path = ROOT / "assets" / "audio_goal06_1_review" / "dynamic_menu" / "dynamic_menu_manifest.json"
    assert dyn_manifest_path.exists()
    dyn = json.loads(dyn_manifest_path.read_text(encoding="utf-8"))
    assert dyn.get("promoted_to_production") is False
    assert len(dyn.get("details", [])) >= 5
    for d in dyn["details"]:
        fp = ROOT / "assets" / "audio_goal06_1_review" / d["file_url"].replace("/audio-review/", "")
        assert fp.exists() and fp.read_bytes()[:4] == b"OggS"




def test_canonical_code_license_and_audio_scope_are_aligned():
    from hashlib import sha256
    approved = ROOT / "LICENSES" / "PolyForm-Noncommercial-1.0.0.txt"
    assert (ROOT / "LICENSE").read_bytes() == approved.read_bytes()
    assert sha256(approved.read_bytes()).hexdigest() == "ffcca38841adb694b6f380647e15f17c446a4d1656fed51a1e2041d064c94cc8"
    assert sha256((ROOT / "LICENSES" / "Arcane-Poker-MIT-Historical.txt").read_bytes()).hexdigest() == "a3158d1f44861a7c243cc33e840e2207c54f7a943db75c1ccd23c3bd1c39aaa6"
    assert sha256((ROOT / "NOTICE").read_bytes()).hexdigest() == "facaddf53f695dc41dc21d2e8631a3fa3cb8d7a649b4808fb812dd9477328d20"
    for path in ("docs/AUDIO_PROVENANCE_MANIFEST.json", "frontend/public/audio/manifest.json"):
        manifest = json.loads((ROOT / path).read_text(encoding="utf-8"))
        assert manifest["code_license"] == "PolyForm-Noncommercial-1.0.0"
        assert manifest["code_license_scope"] == "Eligible original project code in source and compiled distributions. See LICENSING.md for scope and historical grants."
