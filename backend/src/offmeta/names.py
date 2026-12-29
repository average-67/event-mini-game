"""Player names: ready-made ones, and a check for the ones people type (they go on a big screen)."""

import re
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from random import Random

FIRST = [
    "Woolly",
    "Sneaky",
    "Cosmic",
    "Turbo",
    "Salty",
    "Velvet",
    "Pixel",
    "Midnight",
    "Lucky",
    "Rogue",
    "Neon",
    "Dizzy",
    "Foggy",
    "Spicy",
    "Quiet",
    "Electric",
    "Grumpy",
    "Golden",
    "Sleepy",
    "Feral",
    "Rusty",
    "Tiny",
    "Mighty",
    "Wobbly",
    "Frosty",
    "Crispy",
    "Silent",
    "Wild",
    "Fancy",
    "Stormy",
]
LAST = [
    "Ram",
    "Lamb",
    "Ewe",
    "Viper",
    "Otter",
    "Moth",
    "Badger",
    "Comet",
    "Goblin",
    "Falcon",
    "Yak",
    "Newt",
    "Raven",
    "Moose",
    "Gecko",
    "Fox",
    "Wizard",
    "Lynx",
    "Toad",
    "Bandit",
    "Puffin",
    "Crow",
    "Marmot",
    "Cactus",
    "Waffle",
    "Noodle",
    "Pickle",
    "Ghost",
    "Rocket",
    "Biscuit",
]
SHAPE = re.compile(r"[A-Za-z0-9][A-Za-z0-9 _.-]{1,15}")
BLOCKED = re.compile(
    r"fuck|shit|cunt|n[i1]gg|fagg?|rap[ei]s?t?$|naz[i1]|h[i1]tler|whore|slut|bitch|porn|penis|vagina"
    r"|dick|cock|kkk|retard|tranny|kike"
)


def suggest(rng: Random) -> str:
    return f"{rng.choice(FIRST)} {rng.choice(LAST)}"


def clean(name: str) -> str | None:
    """The name with single spaces, or None when it cannot go on the board."""
    name = " ".join(name.split())
    plain = re.sub(r"[ _.-]", "", name.lower())
    return name if SHAPE.fullmatch(name) and not BLOCKED.search(plain) else None
