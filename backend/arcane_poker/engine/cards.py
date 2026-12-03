"""Standard 52-card playing deck with strict deterministic shuffling and serialization."""

from __future__ import annotations

import random
from dataclasses import dataclass
from enum import IntEnum
from typing import Iterable, List, Sequence


class Suit(IntEnum):
    CLUBS = 0     # ♣
    DIAMONDS = 1  # ♦
    HEARTS = 2    # ♥
    SPADES = 3    # ♠

    @property
    def code(self) -> str:
        return ("C", "D", "H", "S")[int(self)]

    @property
    def symbol(self) -> str:
        return ("♣", "♦", "♥", "♠")[int(self)]

    @classmethod
    def from_code(cls, code: str) -> "Suit":
        mapping = {"C": cls.CLUBS, "D": cls.DIAMONDS, "H": cls.HEARTS, "S": cls.SPADES}
        return mapping[code.upper()]


RANK_CODES = {
    2: "2",
    3: "3",
    4: "4",
    5: "5",
    6: "6",
    7: "7",
    8: "8",
    9: "9",
    10: "T",
    11: "J",
    12: "Q",
    13: "K",
    14: "A",
}
RANK_DISPLAY = {**RANK_CODES, 10: "10"}
CODE_TO_RANK = {v: k for k, v in RANK_CODES.items()}
CODE_TO_RANK["10"] = 10


@dataclass(frozen=True, order=True)
class Card:
    rank: int  # 2..14 (14 = Ace)
    suit: Suit

    def __post_init__(self) -> None:
        if not (2 <= self.rank <= 14):
            raise ValueError(f"Invalid rank: {self.rank}")
        if not isinstance(self.suit, Suit):
            object.__setattr__(self, "suit", Suit(self.suit))

    @property
    def id(self) -> int:
        """Unique integer ID in 0..51."""
        return (self.rank - 2) * 4 + int(self.suit)

    @property
    def code(self) -> str:
        """Compact 2-char code like 'AS', 'TD', '7H'."""
        return f"{RANK_CODES[self.rank]}{self.suit.code}"

    @property
    def label(self) -> str:
        """Human readable label like 'A♠', '10♦'."""
        return f"{RANK_DISPLAY[self.rank]}{self.suit.symbol}"

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "code": self.code,
            "rank": self.rank,
            "rank_label": RANK_DISPLAY[self.rank],
            "suit": self.suit.code,
            "suit_symbol": self.suit.symbol,
            "label": self.label,
        }

    @classmethod
    def from_id(cls, card_id: int) -> "Card":
        if not (0 <= card_id < 52):
            raise ValueError(f"Invalid card_id: {card_id}")
        rank = (card_id // 4) + 2
        suit = Suit(card_id % 4)
        return cls(rank=rank, suit=suit)

    @classmethod
    def from_code(cls, code: str) -> "Card":
        code = code.strip().upper()
        if len(code) == 3 and code.startswith("10"):
            return cls(rank=10, suit=Suit.from_code(code[2]))
        if len(code) != 2:
            raise ValueError(f"Invalid card code: {code}")
        return cls(rank=CODE_TO_RANK[code[0]], suit=Suit.from_code(code[1]))

    def __str__(self) -> str:
        return self.code


STANDARD_DECK: tuple[Card, ...] = tuple(
    Card(rank=r, suit=s) for r in range(2, 15) for s in Suit
)


def create_shuffled_deck(seed: int) -> List[Card]:
    """Return a newly shuffled 52-card list using a dedicated local RNG."""
    rng = random.Random(seed)
    cards = list(STANDARD_DECK)
    rng.shuffle(cards)
    return cards


def verify_deck_partition(zones: Sequence[Iterable[Card]]) -> None:
    """Assert that the union of all zones forms an exact 52-card deck with no duplicates."""
    seen: set[int] = set()
    total = 0
    for zone in zones:
        for card in zone:
            total += 1
            cid = card.id
            if cid in seen:
                raise AssertionError(f"Duplicate card detected in deck partition: {card.code}")
            seen.add(cid)
    if total != 52 or len(seen) != 52:
        missing = [Card.from_id(i).code for i in range(52) if i not in seen]
        raise AssertionError(
            f"Deck integrity violated: total={total}, unique={len(seen)}, missing={missing[:10]}"
        )
