"""Automated static governance and anti-regression tests for Cognitive UX (v0.5.3+).

These checks prevent silent regressions in future changes by enforcing:
  1. Persistent AGENTS.md discoverability and size budget (<24 KB for Antigravity).
  2. Living docs/COGNITIVE_UX_GUIDELINES.md completeness and Design System integration.
  3. Centralized reading-time budget usage (cognitiveTiming.ts) without bypassing.
  4. Absence of prohibited duplicate priority beacons and internal implementation jargon.
  5. Preservation of RULES_VERSION = "1.1.0" and strict zero-emoji hygiene.
"""

from __future__ import annotations

import re
from pathlib import Path

from arcane_poker.config.balance import GAME_VERSION, RULES_VERSION

REPO_ROOT = Path(__file__).resolve().parents[1]
FRONTEND_SRC = REPO_ROOT / "frontend" / "src"

EMOJI_RE = re.compile(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def _strip_allowed_card_suits(text: str) -> str:
    return re.sub(r"[♣♦♥♠]", "", text)


def test_rules_version_preserved_and_candidate_version_synced():
    assert RULES_VERSION == "1.1.0"
    assert GAME_VERSION == "0.5.3"
    pyproject = (REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8")
    pkg_json = (REPO_ROOT / "frontend" / "package.json").read_text(encoding="utf-8")
    assert 'version = "0.5.3"' in pyproject
    assert '"version": "0.5.3"' in pkg_json


def test_agents_md_governance_and_antigravity_budget():
    agents_path = REPO_ROOT / "AGENTS.md"
    assert agents_path.exists(), "AGENTS.md must exist at repository root for Antigravity auto-discovery"
    raw_bytes = agents_path.read_bytes()
    assert len(raw_bytes) < 24_000, f"AGENTS.md ({len(raw_bytes)} bytes) exceeds Antigravity 24 KB rule cap"

    content = raw_bytes.decode("utf-8")
    assert not content.startswith("---"), "Standalone AGENTS.md must not include YAML frontmatter"
    assert "docs/COGNITIVE_UX_GUIDELINES.md" in content
    assert "docs/DESIGN_SYSTEM.md" in content
    assert "cognitiveTiming.ts" in content
    assert "computeReadingBudget" in content
    assert "PriorityHorizonRail" in content
    assert EMOJI_RE.findall(_strip_allowed_card_suits(content)) == []


def test_cognitive_ux_guidelines_completeness_and_design_system_link():
    guidelines_path = REPO_ROOT / "docs" / "COGNITIVE_UX_GUIDELINES.md"
    design_system_path = REPO_ROOT / "docs" / "DESIGN_SYSTEM.md"
    assert guidelines_path.exists()
    assert design_system_path.exists()

    guidelines = guidelines_path.read_text(encoding="utf-8")
    design_system = design_system_path.read_text(encoding="utf-8")

    # Bidirectional integration
    assert "DESIGN_SYSTEM.md" in guidelines
    assert "COGNITIVE_UX_GUIDELINES.md" in design_system

    # Required scientific & accessibility references
    required_refs = [
        "Brysbaert",
        "PMC2906818",
        "PMC6007935",
        "215600497",
        "17338600",
        "nngroup.com/articles/minimize-cognitive-load",
        "10.1017/9781108894333.019",
        "xbox-accessibility-guidelines/116",
    ]
    for ref in required_refs:
        assert ref in guidelines, f"Missing verifiable reference '{ref}' in COGNITIVE_UX_GUIDELINES.md"

    # Must separate permanent principles from experimental parameters
    assert "Permanent Principles" in guidelines
    assert "Experimental Parameters" in guidelines
    assert EMOJI_RE.findall(_strip_allowed_card_suits(guidelines)) == []


def test_centralized_cognitive_timing_module_and_no_bypass():
    timing_path = FRONTEND_SRC / "config" / "cognitiveTiming.ts"
    choreo_path = FRONTEND_SRC / "utils" / "tableChoreography.ts"
    formatters_path = FRONTEND_SRC / "utils" / "stepEventFormatters.ts"
    assert timing_path.exists()

    timing_src = timing_path.read_text(encoding="utf-8")
    choreo_src = choreo_path.read_text(encoding="utf-8")
    formatters_src = formatters_path.read_text(encoding="utf-8")

    for symbol in (
        "export function computeReadingBudget",
        "export const READING_PROFILES",
        "moderate:",
        "comfortable:",
        "deliberate:",
        "__arcaneCognitiveTelemetry",
    ):
        assert symbol in timing_src, f"Missing required export/symbol '{symbol}' in cognitiveTiming.ts"

    # Choreography and formatters must route timing through centralized cognitiveTiming.ts
    assert "computeReadingBudget" in choreo_src
    assert "computeReadingBudget" in formatters_src


def test_no_forbidden_internal_jargon_or_duplicate_priority_beacons():
    target_files = [
        FRONTEND_SRC / "components" / "GameTable.tsx",
        FRONTEND_SRC / "components" / "SettingsModal.tsx",
        FRONTEND_SRC / "components" / "TableTransitionLayer.tsx",
        FRONTEND_SRC / "components" / "SpellCastCallout.tsx",
        FRONTEND_SRC / "utils" / "stepEventFormatters.ts",
        FRONTEND_SRC / "utils" / "tableChoreography.ts",
    ]
    forbidden_ui_strings = [
        "Transição da Mesa",
        "Prioridade transferida",
        "2ª ação na fase",
        "Sua oportunidade de agir",
        "encadeia ação",
        "observou o topo",
        "Avaliação Experimental",
        "Leitura (Exp.)",
    ]
    forbidden_jsx_testids = [
        "turn-status-chip",
        "opp-active-beacon",
        "my-active-beacon",
        "deck-notice-pill",
        "reading-profile-switcher",
    ]

    for path in target_files:
        src = path.read_text(encoding="utf-8")
        for jargon in forbidden_ui_strings:
            assert jargon not in src, f"Forbidden internal/redundant UI string '{jargon}' found in {path.name}"
        for tid in forbidden_jsx_testids:
            # Match rendered JSX attributes (` data-testid="..."`) while allowing CSS selector checks (`[data-testid="..."]`)
            pattern = rf'(?<!\[)data-testid="{re.escape(tid)}"'
            assert not re.search(pattern, src), f"Forbidden redundant JSX element data-testid=\"{tid}\" rendered in {path.name}"
        assert EMOJI_RE.findall(_strip_allowed_card_suits(src)) == [], f"Stray emoji found in {path.name}"
