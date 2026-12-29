import base64
import colorsys
from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal

if TYPE_CHECKING:
    from collections.abc import Sequence
    from pathlib import Path
    from random import Random
    from typing import Any

STEP = {1: 60, 2: 45, 3: 35, 4: 28, 5: 22}
CLOSE = 3  # from this level on the next shade is close enough to pay
SHORT_HEX, LONG_HEX = 3, 6
SKIN_TIGHT = {1: 1, 2: 1, 3: 2, 4: 3, 5: 3}
GLANCE_QUESTIONS, GLANCE_CHOICES = 3, 4
PALETTE = {
    "o": "#1b1b24",
    "s": "#8d949e",
    "w": "#f4f1ea",
    "n": "#6b4a33",
}


@dataclass(frozen=True)
class Look:
    name: str
    colour: str = ""
    others: tuple[str, ...] = ()
    file: str = ""
    rows: tuple[str, ...] = ()
    ask: str = ""

    @property
    def kind(self) -> Literal["colour", "skin"]:
        return "colour" if self.colour else "skin"

    @property
    def text(self) -> str:
        if self.ask:
            return self.ask
        return f"What colour is {self.name}?" if self.kind == "colour" else "Which skin is this?"


def glance(looks: Sequence[Look], folder: Path, rng: Random) -> list[dict[str, Any]]:
    if len(looks) < GLANCE_CHOICES:
        return []
    preferred = [
        look
        for look in looks
        if len({name for name in look.others if name != look.name}) >= GLANCE_QUESTIONS
    ]
    use_others = len(preferred) >= GLANCE_QUESTIONS
    choices = preferred if use_others else [look for look in looks if look.colour]
    if len(choices) < GLANCE_QUESTIONS:
        return []

    questions = []
    for look in rng.sample(choices, GLANCE_QUESTIONS):
        wrong = (
            list(dict.fromkeys(name for name in look.others if name != look.name))
            if use_others
            else list(dict.fromkeys(other.name for other in looks if other.name != look.name))
        )
        answers = [look.name, *rng.sample(wrong, GLANCE_QUESTIONS)]
        rng.shuffle(answers)
        data, media = picture(look, folder, 1, open=bool(look.rows))
        questions.append(
            {
                "text": look.text if use_others else "What is this?",
                "picture": f"data:{media};base64,{base64.b64encode(data).decode('ascii')}",
                "names": answers,
                "right": answers.index(look.name),
            }
        )
    return questions


def _rgb(colour: str) -> tuple[float, float, float]:
    value = colour.removeprefix("#")
    if len(value) == SHORT_HEX:
        value = "".join(c * 2 for c in value)
    if len(value) != LONG_HEX:
        raise ValueError
    return (
        int(value[:2], 16) / 255,
        int(value[2:4], 16) / 255,
        int(value[4:], 16) / 255,
    )


def _hex(rgb: tuple[float, float, float]) -> str:
    return "#" + "".join(f"{round(channel * 255):02x}" for channel in rgb)


def shades(colour: str, level: int, rng: Random) -> dict[str, int]:
    hue, lightness, saturation = colorsys.rgb_to_hls(*_rgb(colour))
    correct = rng.randrange(5)
    step = STEP[level] / 360
    near = 400 if level >= CLOSE else 0
    shades = []
    for i in range(5):
        shade = (
            colour
            if i == correct
            else _hex(colorsys.hls_to_rgb((hue + (i - correct) * step) % 1, lightness, saturation))
        )
        points = 1000 if i == correct else near if abs(i - correct) == 1 else 0
        shades.append((shade, points))
    rng.shuffle(shades)
    return dict(shades)


def names(look: Look, rng: Random) -> dict[str, int]:
    others = [name for name in look.others if name != look.name]
    choices = [(look.name, 1000), *((name, 0) for name in rng.sample(others, 3))]
    rng.shuffle(choices)
    return dict(choices)


def _grey(colour: str) -> str:
    red, green, blue = _rgb(colour)
    value = round((0.2126 * red + 0.7152 * green + 0.0722 * blue) * 255)
    return f"#{value:02x}{value:02x}{value:02x}"


def _drawing(look: Look, *, visible: bool) -> bytes:
    hue, lightness, saturation = colorsys.rgb_to_hls(*_rgb(look.colour))
    palette = PALETTE | {
        "m": look.colour,
        "l": _hex(colorsys.hls_to_rgb(hue, min(1, lightness + 0.18), saturation)),
        "d": _hex(colorsys.hls_to_rgb(hue, max(0, lightness - 0.18), saturation)),
    }
    if not visible:
        palette = {key: _grey(value) for key, value in palette.items()}
    width = max((len(row) for row in look.rows), default=0)
    rects = "".join(
        f'<rect x="{x}" y="{y}" width="1" height="1" fill="{palette[pixel]}"/>'
        for y, row in enumerate(look.rows)
        for x, pixel in enumerate(row)
        if pixel != "."
    )
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{len(look.rows)}" '
        f'viewBox="0 0 {width} {len(look.rows)}" shape-rendering="crispEdges">{rects}</svg>'
    )
    return svg.encode()


def picture(look: Look, world_folder: Path, level: int, *, open: bool) -> tuple[bytes, str]:  # noqa: A002
    if look.rows:
        return _drawing(look, visible=open), "image/svg+xml"
    tight = 1 if look.kind == "colour" else SKIN_TIGHT[level]
    file = look.file if open else f"{look.file}-{tight}"
    return (world_folder / "looks" / f"{file}.webp").read_bytes(), "image/webp"
