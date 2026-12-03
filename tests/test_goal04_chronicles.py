import pytest

from arcane_poker.progression.journey_manager import JourneySessionManager


def test_chronicles_complete_three_fixed_domains_with_reload_and_separate_expedition(tmp_path):
    mode = "chronicle"
    manager = JourneySessionManager(tmp_path)
    separate_expedition = manager.start_new_journey(555, mode="expedition")
    data = manager.start_new_journey(202601, mode=mode)
    data = manager.pick_starter_core(data["starter"]["core_offers"][0]["core_id"], mode=mode)
    for _ in range(3):
        data = manager.pick_starter_draft(data["starter"]["draft_offers"][0]["power_id"], mode=mode)

    shortest_route = iter((
        "c1_gate", "c1_prep", "c1_merchant", "c1_sanctuary", "c1_guardian",
        "c2_relic", "c2_guardian", "c3_preparation", "c3_guardian",
    ))
    visited = []
    for _ in range(36):
        stage = data["stage"]
        if stage == "map":
            assert data["act_map"]["is_procedural"] is False
            node_id = next(shortest_route)
            assert node_id in data["act_map"]["available_node_ids"]
            data = manager.travel_to_node(node_id, mode=mode)
        elif stage == "prep":
            manager.start_duel(mode=mode)
            match = manager._slot(mode).active_match
            match.scores[:] = [3, 0]
            match.winner = 0
            match.is_finished = True
            data = manager.finish_match(mode=mode)
        elif stage == "event":
            choice = next(choice for choice in data["event"]["choices"] if choice["enabled"])
            data = manager.choose_event(choice["choice_id"], mode=mode)
        elif stage == "merchant":
            data = manager.leave_merchant(mode=mode)
        elif stage == "reward":
            data = manager.skip_reward(mode=mode)
        elif stage == "act_complete":
            passage = data["chronicle_passage"]["domain"]
            visited.append(passage)
            assert data["records"]["chronicles_completed"] == 0
            with pytest.raises(ValueError):
                manager.conclude_expedition_voluntarily(mode=mode)
            restored = JourneySessionManager(tmp_path)
            assert restored.build_payload(mode=mode)["chronicle_passage"]["domain"] == passage
            assert restored.build_payload(mode=mode)["build"] == data["build"]
            manager = restored
            data = manager.advance_to_next_act(mode=mode)
        elif stage == "victory":
            break
        else:
            pytest.fail(f"Etapa inesperada: {stage}")

    assert visited == ["Observatório de Âmbar", "Abismo de Ametista"]
    assert data["stage"] == "victory"
    assert data["duels_played"] == 4
    assert data["bosses_defeated"] == data["acts_completed"] == 3
    assert data["records"]["chronicles_completed"] == 1
    assert JourneySessionManager(tmp_path).get_records()["chronicles_completed"] == 1
    assert manager.build_payload(mode="expedition")["journey_id"] == separate_expedition["journey_id"]
    with pytest.raises(ValueError):
        manager.advance_to_next_act(mode=mode)
