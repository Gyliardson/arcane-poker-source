"""Locale-neutral message metadata alongside the legacy pt-BR wire text."""

from __future__ import annotations


MessageValue = str | int | bool


class PlayerText(str):
    """Typed message at existing string boundaries in saves and API callers."""

    def __new__(cls, key: str, fallback: str, **params: MessageValue) -> PlayerText:
        text = super().__new__(cls, fallback)
        text.key = key
        text.params = params
        return text

    def __getnewargs_ex__(self) -> tuple[tuple[str, str], dict[str, MessageValue]]:
        return (self.key, str(self)), self.params


def message_fields(text: object, field: str = "message") -> dict:
    """Expose only an explicitly marked message and its public parameters."""
    if not isinstance(text, PlayerText):
        return {}
    return {f"{field}_key": text.key, f"{field}_params": text.params}
