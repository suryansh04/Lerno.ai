# Runs only in the render sandbox; scenes import this instead of manim.

import json
from pathlib import Path

import manim
from manim import *  # noqa: F403

config.background_color = "#050609"

# The renderer writes when each narration sentence starts; a silent scene has no file.
TIMING_FILE = Path("timing.json")
MARKS_FILE = Path("marks.json")
# The renderer leaves this file on the last try, so an overlap alone never costs the scene.
OVERLAP_ALLOWED = Path("overlap_allowed").exists()
# Text boxes sharing more than this part of the smaller one count as overlapping; touching edges don't.
OVERLAP_SHARE = 0.15
# A label moves at most this far to an empty spot, so it stays next to its shape.
MAX_MOVE = 0.9
MOVES = [
    np.array([np.cos(angle), np.sin(angle), 0]) * distance
    for distance in np.arange(0.1, MAX_MOVE + 0.01, 0.1)
    for angle in np.arange(0, TAU, PI / 8)
]
# Text this close to other text looks crowded; a moved label gets a little more room.
CROWDED, ROOM = 0.1, 0.16
SENTENCE_STARTS = json.loads(TIMING_FILE.read_text()) if TIMING_FILE.exists() else []

# One brightness for every colour, so nothing shouts and everything stays readable on the dark background.
INK = ManimColor("#f5f5f7")
MUTED = ManimColor("#a7aab8")
AXIS = ManimColor("#6b7088")
VIOLET = ManimColor("#a993ff")
SKY = ManimColor("#6cc4ff")
MINT = ManimColor("#5fd3a8")
AMBER = ManimColor("#f6c560")
CORAL = ManimColor("#ff7f7a")
APRICOT = ManimColor("#ff9d5c")
ROSE = ManimColor("#f39bdc")

# Manim's colour names now point at the palette, so generated code can keep writing BLUE, YELLOW and so on.
for family, colour in {
    "BLUE": SKY, "YELLOW": AMBER, "GREEN": MINT, "TEAL": MINT, "RED": CORAL, "MAROON": CORAL,
    "ORANGE": APRICOT, "GOLD": AMBER, "PURPLE": VIOLET, "PINK": ROSE, "GRAY": MUTED, "GREY": MUTED,
}.items():
    for name in [family, *(f"{family}_{shade}" for shade in "ABCDE")]:
        if name in globals():
            globals()[name] = colour
WHITE = INK

# Equations: Fira Math (a sans maths font made for screens) through XeLaTeX, with Geist for any words inside.
MATH_TEMPLATE = TexTemplate(
    tex_compiler="xelatex",
    output_format=".xdv",
    preamble=r"""
\usepackage{amsmath}
\usepackage{xcolor}
\usepackage{unicode-math}
\setmainfont{Geist}
\setmathfont{FiraMath-Regular.otf}
% Symbols Fira Math does not have (they showed as an empty box) come from a spare font, loaded only when one is used.
\newcommand{\spare}[1]{\text{\fontspec{latinmodern-math.otf}\symbol{"#1}}}
\AtBeginDocument{
\def\triangle{\spare{25B3}} \def\blacktriangle{\spare{25B2}} \def\triangledown{\spare{25BD}}
\def\square{\spare{25A1}} \def\Box{\square} \def\blacksquare{\spare{25A0}}
\def\diamond{\mathbin{\spare{22C4}}} \def\Diamond{\spare{2662}} \def\star{\mathbin{\spare{22C6}}}
\def\heartsuit{\spare{2661}} \def\diamondsuit{\spare{2662}} \def\checkmark{\spare{2713}}
\def\setminus{\mathbin{\spare{2216}}} \def\triangleq{\mathrel{\spare{225C}}} \def\models{\mathrel{\spare{22A7}}}
\def\vdash{\mathrel{\spare{22A2}}} \def\vDash{\mathrel{\spare{22A8}}}
\def\frown{\mathrel{\spare{2322}}} \def\smile{\mathrel{\spare{2323}}}
\def\vdots{\spare{22EE}} \def\ddots{\spare{22F1}} \def\Re{\spare{211C}} \def\Im{\spare{2111}}
}
% Common commands from packages that are not here.
\providecommand{\degree}{^\circ}
\providecommand{\coloneqq}{\coloneq}
\providecommand{\cancel}[1]{\ooalign{\hfil$#1$\hfil\cr\hfil$/$\hfil\cr}}
""",
)

Text.set_default(font="Geist", weight=MEDIUM, color=INK)
MarkupText.set_default(font="Geist", weight=MEDIUM, color=INK)
MathTex.set_default(tex_template=MATH_TEMPLATE, color=INK)
Tex.set_default(tex_template=MATH_TEMPLATE, color=INK)

VMobject.set_default(joint_type=LineJointType.ROUND, cap_style=CapStyleType.ROUND)
Arrow.set_default(stroke_width=4, tip_shape=StealthTip, max_tip_length_to_length_ratio=0.2)
# Graphs and points a touch heavier than stock, so they read clearly on small screens.
ParametricFunction.set_default(stroke_width=5)
Dot.set_default(radius=0.1)

AXIS_LOOK = {
    "stroke_width": 2.5,
    "include_tip": True,
    "tip_shape": StealthTip,
    "tip_width": 0.2,
    "tip_height": 0.2,
    "tick_size": 0.07,
}


class Axes(manim.Axes):
    # Axes are always quiet grey so the maths drawn on them stands out; generated code keeps every other choice.
    def __init__(self, *args, axis_config=None, **kwargs):
        super().__init__(*args, axis_config={**AXIS_LOOK, **(axis_config or {}), "color": AXIS}, **kwargs)


class NumberPlane(manim.NumberPlane):
    def __init__(self, *args, background_line_style=None, axis_config=None, **kwargs):
        lines = {"stroke_color": AXIS, "stroke_width": 1, "stroke_opacity": 0.35, **(background_line_style or {})}
        axes = {**AXIS_LOOK, "include_tip": False, **(axis_config or {}), "color": AXIS}
        super().__init__(*args, background_line_style=lines, axis_config=axes, **kwargs)


class SurroundingRectangle(manim.SurroundingRectangle):
    def __init__(self, *mobjects, corner_radius=0.12, buff=0.18, **kwargs):
        super().__init__(*mobjects, corner_radius=corner_radius, buff=buff, **kwargs)
        # Kept, so the box can follow its text when the text moves.
        self.around = mobjects


class Scene(manim.Scene):
    sentence_delay = 0.0

    def setup(self):
        super().setup()
        # Where each moved label was, and its move.
        self.moved = []

    # Cut-off and overlapping text are the most common layout bugs; failing here sends the exact problem to the fix step.
    def play(self, *args, **kwargs):
        self._make_room(args)
        super().play(*args, **kwargs)
        self._check_text()

    def wait(self, *args, **kwargs):
        super().wait(*args, **kwargs)
        self._check_text()

    def sentence(self, number):
        # Holds the picture until the voice reaches this sentence. A picture that runs late moves this sentence and
        # every later one by the same amount; the real time is kept, so the voice starts where the picture does.
        if 0 < number <= len(SENTENCE_STARTS):
            planned = SENTENCE_STARTS[number - 1]
            if planned + self.sentence_delay > self.renderer.time:
                self.wait(planned + self.sentence_delay - self.renderer.time)
            self.sentence_delay = self.renderer.time - planned
        marks = json.loads(MARKS_FILE.read_text()) if MARKS_FILE.exists() else {}
        MARKS_FILE.write_text(json.dumps({**marks, number: self.renderer.time}))

    # Moves each new label off lines and other text before it appears, so a bad spot costs no redraw.
    def _make_room(self, animations):
        arriving, leaving = [], []
        for animation in animations:
            if not isinstance(animation, Animation):
                continue
            if animation.is_remover():
                leaving.append(animation.mobject)
            elif animation.is_introducer():
                arriving.append(animation.mobject)
            elif getattr(animation, "target_mobject", None) is not None:
                leaving.append(animation.mobject)
                arriving.append(animation.target_mobject)
        for box in arriving:
            if isinstance(box, SurroundingRectangle):
                box.move_to(VGroup(*box.around))
        gone = {id(part) for mobject in leaving for part in mobject.get_family()}
        for label in [label for mobject in arriving for label in _labels(mobject)]:
            own = {id(part) for part in label.get_family()}
            copies = {id(old) for old in _texts(self.mobjects) for new in _texts([label]) if _is_copy(old, new)}
            boxes, lines = _obstacles([*self.mobjects, *arriving], gone | own | copies)
            start = _box(label)
            # A line written under a moved one makes the same move, so stacked lines stay lined up.
            moves = [move for old, move in self.moved if _in_line(old, start)]
            if not moves and _is_free(start, boxes, lines, CROWDED, -0.05):
                continue
            move = _free_move(start, [*moves, *MOVES], boxes, lines)
            label.shift(move)
            self.moved.append((start, move))

    def _check_text(self):
        half_width, half_height = config.frame_width / 2, config.frame_height / 2
        texts = [text for text in _texts(self.mobjects) if _visible(text)]
        for text in texts:
            left, bottom, right, top = _box(text)
            if left < -half_width or right > half_width or bottom < -half_height or top > half_height:
                raise ValueError(
                    f"Text {_words(text)!r} goes off the screen. Keep all text inside x from -6 to 6 and y from -3.4 "
                    "to 2.7: shorten it, split it over two lines, or move it below the diagram."
                )
        if OVERLAP_ALLOWED:
            return
        for index, first in enumerate(texts):
            for second in texts[index + 1 :]:
                if _shared(_box(first), _box(second)) > OVERLAP_SHARE and not _is_copy(first, second):
                    raise ValueError(
                        f"Text {_words(first)!r} overlaps text {_words(second)!r}. Move one to an empty spot with "
                        ".next_to(..., buff=0.3), or FadeOut the old text in the same play that shows the new one."
                    )


def _texts(mobjects):
    for mobject in mobjects:
        # Axis numbers on a full-screen plane sit at the edge by design.
        if isinstance(mobject, (manim.CoordinateSystem, manim.NumberLine)):
            continue
        if isinstance(mobject, (Text, MarkupText, MathTex)):
            yield mobject
        else:
            yield from _texts(mobject.submobjects)


# The parts of a new mobject that move as one: a block of text with its boxes, or each text of a mixed drawing.
def _labels(mobject):
    if isinstance(mobject, (manim.CoordinateSystem, manim.NumberLine)) or getattr(mobject, "is_title", False):
        return []
    if isinstance(mobject, (Text, MarkupText, MathTex)):
        return [mobject]
    parts = mobject.submobjects
    labels = [label for part in parts for label in _labels(part)]
    only_text = all(isinstance(part, SurroundingRectangle) or _labels(part) == [part] for part in parts)
    return [mobject] if labels and only_text and not mobject.has_points() else labels


# What a label must stay clear of: the boxes of other text, and every visible line as short straight pieces.
def _obstacles(mobjects, skip):
    boxes, lines = [], []
    for mobject in mobjects:
        if id(mobject) in skip:
            continue
        if isinstance(mobject, (Text, MarkupText, MathTex, DecimalNumber)):
            if _visible(mobject):
                boxes.append(_box(mobject))
            continue
        # The faint grid of a NumberPlane is fine behind text.
        drawn = mobject.get_stroke_opacity() > 0.35 and mobject.get_stroke_width() > 1 if mobject.has_points() else False
        if drawn or (mobject.has_points() and mobject.get_fill_opacity() > 0.1):
            steps = np.linspace(0, 1, 9)[:, None, None]
            points = bezier(np.moveaxis(mobject.get_cubic_bezier_tuples(), 1, 0))(steps)[..., :2]
            lines.append(np.stack([points[:-1], points[1:]], axis=2).reshape(-1, 2, 2))
        inner_boxes, inner_lines = _obstacles(mobject.submobjects, skip)
        boxes += inner_boxes
        lines += inner_lines
    return boxes, lines


def _is_free(box, boxes, lines, text_gap, line_gap) -> bool:
    left, bottom, right, top = box
    if left < -6.7 or right > 6.7 or bottom < -3.7 or top > 3.7:
        return False
    for other in boxes:
        if max(left - other[2], other[0] - right, bottom - other[3], other[1] - top) < text_gap:
            return False
    low, high = np.array([left, bottom]) - line_gap, np.array([right, top]) + line_gap
    return not any(_crosses(pieces, low, high) for pieces in lines)


# True if any straight piece passes through the box between low and high.
def _crosses(pieces, low, high) -> bool:
    start, step = pieces[:, 0], pieces[:, 1] - pieces[:, 0]
    step = np.where(np.abs(step) < 1e-9, 1e-9, step)
    enter, leave = (low - start) / step, (high - start) / step
    first = np.minimum(enter, leave).max(axis=1)
    last = np.maximum(enter, leave).min(axis=1)
    return bool(((first <= last) & (last >= 0) & (first <= 1)).any())


def _free_move(start, moves, boxes, lines):
    left, bottom, right, top = start
    middle = np.array([left + right, bottom + top]) / 2
    # A label never jumps over a line, where it would name something else. Dashes, dots and ticks are fine to pass.
    walls = [pieces for pieces in lines if np.ptp(pieces, axis=(0, 1)).max() > 0.2]
    for move in moves:
        x, y = move[:2]
        if not _is_free((left + x, bottom + y, right + x, top + y), boxes, lines, ROOM, ROOM / 2):
            continue
        # Starts a little way along, so a label that sits on a line can leave it.
        path = np.linspace(middle + 0.05 * move[:2] / max(np.hypot(x, y), 0.05), middle + move[:2], 24)
        if not any(_crosses(pieces, spot - 0.03, spot + 0.03) for pieces in walls for spot in path):
            return move
    return ORIGIN


# True for the next line of a stack: just below, with the same left edge or the same middle.
def _in_line(above, below) -> bool:
    gap = above[1] - below[3]
    same_left, same_middle = abs(above[0] - below[0]), abs(above[0] + above[2] - below[0] - below[2]) / 2
    return 0 < gap < 0.6 and min(same_left, same_middle) < 0.02


def _visible(text) -> bool:
    return any(part.get_fill_opacity() > 0.1 for part in text.family_members_with_points())


def _box(text) -> tuple[float, float, float, float]:
    left, bottom, _ = text.get_corner(DL)
    right, top, _ = text.get_corner(UR)
    return left, bottom, right, top


# The part of the smaller box that the two boxes share.
def _shared(a, b) -> float:
    width = min(a[2], b[2]) - max(a[0], b[0])
    height = min(a[3], b[3]) - max(a[1], b[1])
    if width <= 0 or height <= 0:
        return 0
    smaller = min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))
    return width * height / smaller if smaller > 0 else 0


# A copy exactly on top of its original looks like one text; scenes do this to slide a label to a new place.
def _is_copy(first, second) -> bool:
    return _words(first) == _words(second) and np.allclose(_box(first), _box(second), atol=0.05)


def _words(text) -> str:
    return getattr(text, "original_text", None) or getattr(text, "tex_string", "")


def scene_label(text: str) -> VGroup:
    title = Text(text, font_size=30, weight=SEMIBOLD, color=INK)
    bar = RoundedRectangle(width=0.07, height=title.height + 0.12, corner_radius=0.035, stroke_width=0)
    bar.set_fill(VIOLET, 1).next_to(title, LEFT, buff=0.18)
    label = VGroup(bar, title).to_corner(UL, buff=0.5)
    label.is_title = True
    return label


# An angle drawn at its corner with the label inside it, so generated code never has to guess either position.
def angle_mark(corner, first, second, label: str, color=AMBER) -> VGroup:
    corner = np.array(corner, dtype=float)
    start = angle_of_vector(np.array(first) - corner)
    # Always the angle below 180 degrees, whichever side is given first.
    angle = (angle_of_vector(np.array(second) - corner) - start + PI) % TAU - PI
    wedge = AnnularSector(0, 0.5, angle=angle, start_angle=start, color=color, fill_opacity=0.35, stroke_width=3)
    text = MathTex(label, font_size=32, color=color)
    # In a narrow angle the label needs to be further in to fit between the sides.
    reach = np.hypot(text.width, text.height) / 2 + 0.08
    distance = max(0.5 + reach, min(reach / np.sin(abs(angle) / 2), 1.8))
    middle = start + angle / 2
    text.move_to(corner + distance * np.array([np.cos(middle), np.sin(middle), 0]))
    return VGroup(wedge.shift(corner), text)
