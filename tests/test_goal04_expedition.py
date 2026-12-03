from arcane_poker.progression.encounter_conditions import ENCOUNTER_CONDITIONS, with_encounter_condition
from arcane_poker.progression.map_generator import generate_procedural_act_map
from arcane_poker.progression.map_models import ActMapState
from arcane_poker.progression.modifiers import compile_seat_modifiers


def test_encounter_conditions_are_bounded_and_persist_across_deep_cycles():
    found = set()
    for act in (1, 2, 3, 4, 5, 6, 101, 1000):
        chapter = generate_procedural_act_map(56184, act)
        saved = ActMapState.from_storage_dict(chapter.to_storage_dict())
        assert chapter.to_storage_dict() == saved.to_storage_dict()
        boss = chapter.get_node(chapter.boss_node_id)
        assert boss.enemy.to_public_dict()["guardian_ability"]["domain"] == chapter.domain_theme
        assert all(len(node.enemy.artifacts) <= 3 for node in chapter.nodes if node.enemy)
        if act == 1:
            assert boss.encounter_condition is None
        else:
            assert boss.encounter_condition in ENCOUNTER_CONDITIONS
            found.update(node.encounter_condition for node in chapter.nodes if node.encounter_condition)
        for node in chapter.nodes:
            if node.kind.value == "mystery":
                payload = node.to_public_dict(current_index=0, finished=False, node_status="future", effective_visibility="veiled")
                assert payload["encounter_condition"] is None
    assert found == set(ENCOUNTER_CONDITIONS)


def test_shared_conditions_do_not_stack_with_equivalent_artifacts():
    modifiers = compile_seat_modifiers(("meditacao_profunda", "grimorio_fluido"), hand1_focus_bonus=1)
    for condition in ENCOUNTER_CONDITIONS:
        updated = with_encounter_condition(modifiers, condition)
        assert updated == modifiers
        assert with_encounter_condition(updated, condition) == updated
