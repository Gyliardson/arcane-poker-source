"""Reproducible duel setups that exercise the live progression catalogs."""

from dataclasses import replace
import random

from arcane_poker.lab.grimoire_builds import BUILDS
from arcane_poker.ml.strategic_encoding import ARTIFACTS, BUILD_UPGRADES, ENCOUNTERS, POWERS, STYLES
from arcane_poker.ml.strategic_env import DuelSeat, DuelSetup
from arcane_poker.progression.enemies import pick_enemy_for_node
from arcane_poker.progression.models import NodeKind
from arcane_poker.progression.modifiers import compile_seat_modifiers
from arcane_poker.progression.upgrades import POWER_UPGRADES_BY_ID


TRAIN_BUILDS = ("agressiva", "calculista", "economica", "defensiva", "controle", "preparacao")
HELD_OUT_BUILDS = ("risco", "hibrida")
SCENARIO_VERSION = "1.0.0"
ENCOUNTER_TIERS = (NodeKind.DUEL, NodeKind.ELITE, NodeKind.BOSS)
SEED_RANGES = {"train": (100_000, 1_000_000_000), "validation": (1_000_000_000, 1_500_000_000),
               "final": (1_500_000_000, 2_000_000_000)}


def journey_seat(enemy) -> DuelSeat:
    return DuelSeat(
        enemy.grimoire_powers,
        replace(compile_seat_modifiers(enemy.artifacts, dict(enemy.power_upgrades)),
                guardian_ability=enemy.guardian_ability),
        enemy.scouted_powers, enemy.strategy, enemy.archetype.value,
    )


def sample_seat(rng: random.Random, build: str | None, *, style: str | None = None) -> DuelSeat:
    formation = BUILDS[build][1] if build else tuple(rng.sample(POWERS, 6))
    while build is None and formation in {BUILDS[key][1] for key in HELD_OUT_BUILDS}:
        formation = tuple(rng.sample(POWERS, 6))
    upgrades = {}
    for power in rng.sample(formation, rng.randrange(3)):
        options = [uid for uid, spec in POWER_UPGRADES_BY_ID.items() if spec.power_id == power.value]
        if options:
            upgrades[power.value] = rng.choice(options)
    modifiers = compile_seat_modifiers(
        rng.sample(ARTIFACTS, rng.randrange(4)), upgrades,
        rng.sample(BUILD_UPGRADES, rng.randrange(2)),
    )
    return DuelSeat(formation, modifiers, style=style if style is not None else rng.choice(STYLES))


def sample_setup(seed: int, split: str, index: int) -> DuelSetup:
    start, stop = SEED_RANGES[split]
    if not start <= seed < stop:
        raise ValueError(f"Duel seed outside {split} partition.")
    rng = random.Random(seed ^ 0x584E59)
    if split == "final":
        build = HELD_OUT_BUILDS[index % len(HELD_OUT_BUILDS)]
    elif split == "train" and index % 3 == 0:
        build = None
    else:
        build = TRAIN_BUILDS[(index // 3 + index % 3) % len(TRAIN_BUILDS)]
    player = sample_seat(rng, build, style=STYLES[index % len(STYLES)])
    tier = ENCOUNTER_TIERS[(index // 3) % 3]
    act = 1 + index % 3
    rival = journey_seat(pick_enemy_for_node(rng, act=act, node_kind=tier, used_enemy_ids=set()))
    if split == "train" and index % 4 == 0:
        rival = sample_seat(rng, rng.choice(TRAIN_BUILDS))
    condition = (None, *ENCOUNTERS)[(index // 2) % 4]
    return DuelSetup((player, rival), condition)
