"""Adversary roster, Act I/II/III encounter generation, and Final Boss definitions."""

from __future__ import annotations

import random
from dataclasses import dataclass
from typing import List, Sequence, Tuple

from arcane_poker.config.balance import (
    ALL_POWER_IDS,
    ARCHETYPE_CONFIGS,
    BALANCE,
    MODIFIER_CONFIGS,
    ArchetypeId,
    MatchModifierId,
    PowerId,
)


@dataclass(frozen=True)
class EnemySpec:
    enemy_id: str
    name: str
    title: str
    act: int  # 1, 2, or 3
    encounter_index: int  # 1..5 regular, 6 = Boss
    is_boss: bool
    archetype: ArchetypeId
    equipped_powers: Tuple[PowerId, PowerId, PowerId]
    scouted_powers: Tuple[PowerId, ...]  # Known to player before equipping
    modifier_id: MatchModifierId
    flavor: str

    def to_public_dict(self, reveal_all_powers: bool = False) -> dict:
        arch = ARCHETYPE_CONFIGS[self.archetype]
        mod = MODIFIER_CONFIGS[self.modifier_id]
        shown_powers = self.equipped_powers if reveal_all_powers else self.scouted_powers
        return {
            "enemy_id": self.enemy_id,
            "name": self.name,
            "title": self.title,
            "act": self.act,
            "encounter_index": self.encounter_index,
            "is_boss": self.is_boss,
            "archetype": {
                "id": arch.id.value,
                "name": arch.name,
                "title": arch.title,
                "description": arch.description,
                "accent_color": arch.accent_color,
            },
            "scouted_powers": [p.value for p in shown_powers],
            "total_equipped_count": len(self.equipped_powers),
            "modifier": {
                "id": mod.id.value,
                "name": mod.name,
                "description": mod.description,
            },
            "flavor": self.flavor,
        }

    def to_storage_dict(self) -> dict:
        return {
            "enemy_id": self.enemy_id,
            "name": self.name,
            "title": self.title,
            "act": self.act,
            "encounter_index": self.encounter_index,
            "is_boss": self.is_boss,
            "archetype": self.archetype.value,
            "equipped_powers": [p.value for p in self.equipped_powers],
            "scouted_powers": [p.value for p in self.scouted_powers],
            "modifier_id": self.modifier_id.value,
            "flavor": self.flavor,
        }

    @classmethod
    def from_storage_dict(cls, data: dict) -> "EnemySpec":
        eq = tuple(PowerId(p) for p in data["equipped_powers"])
        assert len(eq) == 3
        return cls(
            enemy_id=data["enemy_id"],
            name=data["name"],
            title=data["title"],
            act=int(data["act"]),
            encounter_index=int(data["encounter_index"]),
            is_boss=bool(data["is_boss"]),
            archetype=ArchetypeId(data["archetype"]),
            equipped_powers=(eq[0], eq[1], eq[2]),
            scouted_powers=tuple(PowerId(p) for p in data["scouted_powers"]),
            modifier_id=MatchModifierId(data["modifier_id"]),
            flavor=data["flavor"],
        )


_PERSONAS: dict[ArchetypeId, List[Tuple[str, str, str]]] = {
    ArchetypeId.CALCULISTA: [
        ("Vespera", "Cartomante das Sombras", "Mede cada probabilidade antes de revelar seu verdadeiro plano."),
        ("Ilyan", "Adivinho do Astrolábio", "Lê o topo do baralho como quem folheia um livro aberto."),
        ("Seraphina", "Oráculo da Torre Cinza", "Transforma pequenas pistas em vantagens decisivas no River."),
    ],
    ArchetypeId.ALQUIMISTA: [
        ("Balthazar", "Forjador de Naipes", "Molda sua própria mão até extrair combinações improváveis."),
        ("Mirella", "Destiladora de Éter", "Descarta sem hesitar em busca do encaixe perfeito."),
        ("Kaelen", "Mestre do Cadinho", "Reescreve a própria mesa quando as cartas não lhe obedecem."),
    ],
    ArchetypeId.SENTINELA: [
        ("Dorian", "Guardião do Selo Rubro", "Protege suas cartas-chave e pune qualquer investida apressada."),
        ("Valeria", "Bastião de Obsidiana", "Ancora o destino da mesa e administra sua Arcana com rigor."),
        ("Cassian", "Vigia do Conclave", "Fecha as brechas defensivas e transforma paciência em vitória."),
    ],
    ArchetypeId.TRAPACEIRO: [
        ("Nyx", "Sussurro das Fichas", "Quebra o ritmo do oponente no momento em que o plano parece pronto."),
        ("Corvus", "Ilusionista do Espelho", "Usa seus próprios feitiços contra você com precisão implacável."),
        ("Zara", "Dama do Desvio", "Embaralha suas certezas com silêncios e trocas forçadas."),
    ],
}

_BOSS_TEMPLATES = [
    {
        "enemy_id": "boss_arconte",
        "name": "Malakor, o Arconte do Baralho",
        "title": "Soberano do Grimório",
        "archetype": ArchetypeId.ALQUIMISTA,
        "powers": (PowerId.ESCOLHA_ARCANA, PowerId.REESCREVER_DESTINO, PowerId.SILENCIO),
        "scouted": (PowerId.REESCREVER_DESTINO,),
        "modifier": MatchModifierId.FLUXO_ABUNDANTE,
        "flavor": "O mestre final da mesa arcana: combina remodelagem brutal de cartas com bloqueio cirúrgico.",
    },
    {
        "enemy_id": "boss_cronomante",
        "name": "Aurelius, o Cronomante",
        "title": "Senhor das Linhas Temporais",
        "archetype": ArchetypeId.CALCULISTA,
        "powers": (PowerId.ORACULO, PowerId.ECO_DO_PASSADO, PowerId.ESPELHO),
        "scouted": (PowerId.ORACULO,),
        "modifier": MatchModifierId.MESA_INSTAVEL,
        "flavor": "Manipula passado, futuro e reflexos arcanos para moldar cada mão à sua vontade.",
    },
]


def _pick_loadout_for_archetype(
    archetype: ArchetypeId, act: int, rng: random.Random
) -> Tuple[PowerId, PowerId, PowerId]:
    cfg = ARCHETYPE_CONFIGS[archetype]
    sigs = list(cfg.signature_powers)
    secs = list(cfg.secondary_powers)
    rng.shuffle(sigs)
    rng.shuffle(secs)

    if act == 1:
        # Introductory build: 2 archetype signatures + 1 secondary
        chosen = sigs[:2] + [p for p in secs if p not in sigs[:2]][:1]
    else:
        # Act II/III: diverse strong combo mixing signature & secondary
        chosen = sigs[:2]
        pool = [p for p in sigs[2:] + secs if p not in chosen]
        chosen.append(rng.choice(pool))

    while len(chosen) < 3:
        fallback = rng.choice([p for p in ALL_POWER_IDS if p not in chosen])
        chosen.append(fallback)
    return (chosen[0], chosen[1], chosen[2])


def generate_run_encounters(
    run_seed: int,
    unlocked_modifiers: Sequence[MatchModifierId],
    unlocked_bosses: Sequence[str],
) -> List[EnemySpec]:
    """Deterministically generate the 5 regular encounters (Acts I-III) + 1 Final Boss."""
    rng = random.Random(run_seed ^ 0x5EED1234)
    archetypes = list(ArchetypeId)
    rng.shuffle(archetypes)
    # 5 regular encounters cover all 4 archetypes + 1 repeat with different persona/build
    enc_archetypes = archetypes + [rng.choice(archetypes)]

    eligible_mods = [
        m for m in unlocked_modifiers if m != MatchModifierId.NONE
    ]
    if not eligible_mods:
        eligible_mods = [
            MatchModifierId.FLUXO_ABUNDANTE,
            MatchModifierId.NEVOA_ARCANICA,
            MatchModifierId.MESA_INSTAVEL,
            MatchModifierId.SELO_DA_ECONOMIA,
        ]
    rng.shuffle(eligible_mods)
    mod_cursor = 0

    used_names: set[str] = set()
    encounters: List[EnemySpec] = []

    for idx in range(1, BALANCE.regular_encounters + 1):
        act = 1 if idx <= 2 else (2 if idx <= 4 else 3)
        arch = enc_archetypes[idx - 1]
        personas = [p for p in _PERSONAS[arch] if p[0] not in used_names]
        name, title, flavor = rng.choice(personas or _PERSONAS[arch])
        used_names.add(name)

        loadout = _pick_loadout_for_archetype(arch, act, rng)
        scouted = (loadout[0],)  # Always reveal at least 1 signature power

        if idx in BALANCE.modifier_encounters:
            mod = eligible_mods[mod_cursor % len(eligible_mods)]
            mod_cursor += 1
        else:
            mod = MatchModifierId.NONE

        encounters.append(
            EnemySpec(
                enemy_id=f"enc{idx}_{arch.value}_{name.lower()}",
                name=name,
                title=title,
                act=act,
                encounter_index=idx,
                is_boss=False,
                archetype=arch,
                equipped_powers=loadout,
                scouted_powers=scouted,
                modifier_id=mod,
                flavor=flavor,
            )
        )

    # Boss (Encounter 6, Act III)
    boss_candidates = [
        b for b in _BOSS_TEMPLATES if b["enemy_id"] == "boss_arconte" or b["enemy_id"] in unlocked_bosses
    ]
    boss = rng.choice(boss_candidates)
    encounters.append(
        EnemySpec(
            enemy_id=boss["enemy_id"],
            name=boss["name"],
            title=boss["title"],
            act=3,
            encounter_index=6,
            is_boss=True,
            archetype=boss["archetype"],
            equipped_powers=boss["powers"],
            scouted_powers=boss["scouted"],
            modifier_id=boss["modifier"],
            flavor=boss["flavor"],
        )
    )
    return encounters
