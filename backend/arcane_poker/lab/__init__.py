"""Strategic Gameplay Lab (Prototype 01) isolated experimental module."""

from arcane_poker.lab.engine import LabAuthorizedView, LabHandResult, LabMatchEngine, LabMatchState
from arcane_poker.lab.evaluator_2plus3 import (
    CompositionHandEvaluation,
    compare_lab_hands,
    evaluate_exact_2_plus_3,
    evaluate_free_5_of_n,
    evaluate_lab_hand,
)
from arcane_poker.lab.policies import (
    LabHeuristicPolicy,
    LabPassivePolicy,
    LabRandomPolicy,
    describe_lab_policy,
    get_lab_policy,
)
from arcane_poker.lab.scenarios import LAB_SCENARIOS, ORDERED_SCENARIO_IDS, LabScenario
from arcane_poker.lab.session import LabSessionConfig, LabSessionManager
from arcane_poker.lab.variants import (
    LAB_VARIANTS,
    ORDERED_VARIANT_IDS,
    LabPhaseSpec,
    LabRuleConfig,
    resolve_variant_config,
)

__all__ = [
    "CompositionHandEvaluation",
    "LAB_SCENARIOS",
    "LAB_VARIANTS",
    "LabAuthorizedView",
    "LabHandResult",
    "LabHeuristicPolicy",
    "LabMatchEngine",
    "LabMatchState",
    "LabPassivePolicy",
    "LabPhaseSpec",
    "LabRandomPolicy",
    "LabRuleConfig",
    "LabScenario",
    "LabSessionConfig",
    "LabSessionManager",
    "ORDERED_SCENARIO_IDS",
    "ORDERED_VARIANT_IDS",
    "compare_lab_hands",
    "describe_lab_policy",
    "evaluate_exact_2_plus_3",
    "evaluate_free_5_of_n",
    "evaluate_lab_hand",
    "get_lab_policy",
    "resolve_variant_config",
]
