"""Public rules for encounter-exclusive Guardian abilities."""

from dataclasses import asdict, dataclass


@dataclass(frozen=True)
class GuardianAbility:
    name: str
    domain: str
    summary: str
    counterplay: str
    arcana: int = 0
    focus: int = 0

    def to_public_dict(self) -> dict:
        return asdict(self)


GUARDIAN_ABILITIES = {
    "bastiao": GuardianAbility(
        "Voto do Bastião", "emerald",
        "O primeiro Escudo ou Âncora preventivo por mão pode devolver +1 Arcana e +1 Foco.",
        "Aproveite a ação que ele gastou se protegendo para melhorar suas próprias cartas.",
        arcana=1, focus=1,
    ),
    "lente": GuardianAbility(
        "Lente do Claustro", "emerald",
        "Ao usar Transmutação para comprar uma carta que previu, recupera até 2 Arcana uma vez por mão.",
        "A próxima revelação pode consumir o topo lido. Guarde sua defesa para a combinação que ele montar.",
        arcana=2,
    ),
    "sacrificio": GuardianAbility(
        "Tributo ao Destino", "amber",
        "O primeiro Pacto Arcano por mão pode devolver +1 Arcana e +1 Foco na hora, além do crédito da Revelação.",
        "O Pacto expõe a carta descartada. Use essa informação e prepare sua resposta para depois da Revelação.",
        arcana=1, focus=1,
    ),
    "ampulheta": GuardianAbility(
        "Último Grão", "amber",
        "Se estiver atrás no placar e Concentrar com até 2 Arcana, ganha +1 Arcana extra uma vez por mão.",
        "Concentrar ocupa a ação da fase. Use essa janela para preparar a próxima jogada.",
        arcana=1,
    ),
    "fenda": GuardianAbility(
        "Ressonância da Fenda", "amethyst",
        "A primeira Transposição bem-sucedida por mão pode devolver +1 Arcana e +1 Foco.",
        "Uma reação de Âncora impede a troca. Você também pode manter uma linha 2+3 que tolere a mudança de naipe.",
        arcana=1, focus=1,
    ),
    "tear": GuardianAbility(
        "Fio Recolhido", "amethyst",
        "A primeira Dissipação que remove um efeito rival por mão devolve até 2 Arcana.",
        "Use efeitos persistentes depois da ação dela ou mantenha uma resposta que funcione sem esses efeitos.",
        arcana=2,
    ),
}
