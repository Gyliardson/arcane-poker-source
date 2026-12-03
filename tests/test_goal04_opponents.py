import random

from arcane_poker.config.balance import PowerId as P
from arcane_poker.lab.engine import LabMatchEngine
from arcane_poker.lab.power_catalog import GRIMOIRE_CONDITION
from arcane_poker.lab.variants import resolve_power_condition
from arcane_poker.progression.enemies import pick_enemy_for_node
from arcane_poker.progression.models import JourneyEnemySpec, NodeKind
from arcane_poker.progression.modifiers import compile_seat_modifiers
from arcane_poker.progression.opponents import get_journey_opponent_policy


def test_journey_styles_change_opening_decisions_with_identical_cards_and_grimoires():
    config = resolve_power_condition(GRIMOIRE_CONDITION)
    formation = (P.INVESTIDA_ARCANA, P.PRESSAGIO, P.CATALISADOR, P.ESCOLHA_ARCANA, P.ANCORA, P.SILENCIO)
    pair = [get_journey_opponent_policy(style) for style in ("pressao", "preparo")]
    decisions = []
    for seed in range(20):
        match = LabMatchEngine.create_match(config, formation, formation, seed, starting_player=0)
        view = LabMatchEngine.get_authorized_view(match, viewer_id=0)
        acts = [policy.select_action(view, random.Random(seed), deterministic=True) for policy in pair]
        assert all(action in view.legal_actions for action in acts)
        decisions.append(acts)
    assert sum(first != second for first, second in decisions) >= 3


def test_opponent_strategy_round_trips_and_historical_catalog_uses_previous_policy():
    enemy = pick_enemy_for_node(random.Random(44), act=1, node_kind=NodeKind.DUEL)
    assert enemy.strategy
    saved = enemy.to_storage_dict()
    assert JourneyEnemySpec.from_storage_dict(saved) == enemy
    del saved["strategy"]
    loaded = JourneyEnemySpec.from_storage_dict(saved)
    assert get_journey_opponent_policy(loaded.strategy).preferences is None
    assert "grimoire_powers" not in enemy.to_public_dict()


def test_all_elite_specialties_are_scouted_equipped_and_compatible_with_artifacts():
    for act in (1, 2, 3):
        seen: set[str] = set()
        for _ in range(3):
            elite = pick_enemy_for_node(random.Random(17), act=act, node_kind=NodeKind.ELITE, used_enemy_ids=seen)
            dossier = elite.to_public_dict()
            mods = compile_seat_modifiers(elite.artifacts, dict(elite.power_upgrades))
            [(power, upgrade)] = mods.power_upgrades
            assert P(power) in elite.grimoire_powers
            assert power in dossier["scouted_powers"]
            assert [spec["upgrade_id"] for spec in dossier["power_upgrades"]] == [upgrade]
            assert dossier["counterplay"]
            assert JourneyEnemySpec.from_storage_dict(elite.to_storage_dict()) == elite
        assert len(seen) == 3
