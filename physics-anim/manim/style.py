"""Shared look for the Manim inserts: same palette, font and mascot as the SVG film."""
import json
from pathlib import Path

import numpy as np
from manim import *

HERE = Path(__file__).parent
DATA = json.load(open(HERE / "data.json"))

config.background_color = "#15102a"
config.pixel_width, config.pixel_height, config.frame_rate = 1920, 1080, 30

INK, MUTED, DIM = "#f4efe6", "#cdbfe6", "#5c4f7a"
CYAN, PINK, ORANGE, RED = "#7fe3d6", "#ff9ec7", "#ff9f43", "#ff6b6b"
GREEN, YELLOW, BLUE, PURPLE = "#8ce99a", "#ffd43b", "#4dd4ff", "#c77dff"
FONT, FONT_B = "Kanit Medium", "Kanit ExtraBold"


def T(s, size=30, color=INK, bold=False):
    return Text(s, font=FONT_B if bold else FONT, font_size=size, color=color)


def M(s, size=40, color=INK):
    return MathTex(s, font_size=size, color=color)


def card(title):
    """Small act title in the top-left corner, like the film's cards."""
    return T(title, 24, MUTED).to_corner(UL, buff=0.45)


def king(pose="point", h=2.6):
    return ImageMobject(str(HERE / "assets" / f"king_{pose}.png")).set_height(h)


def swap_king(scene, old, pose):
    new = king(pose, old.height).move_to(old)
    scene.play(FadeOut(old, run_time=0.2), FadeIn(new, run_time=0.2))
    return new


def axes(xr, yr, xl, yl, xlabel, ylabel):
    ax = Axes(x_range=xr, y_range=yr, x_length=xl, y_length=yl, tips=False,
              axis_config={"color": MUTED, "stroke_width": 2, "include_numbers": True,
                           "font_size": 22, "decimal_number_config": {"num_decimal_places": 0, "color": MUTED}})
    lx = always_redraw(lambda: T(xlabel, 20, MUTED).next_to(ax.c2p(xr[1], 0), RIGHT, buff=0.15))
    ly = always_redraw(lambda: T(ylabel, 20, MUTED).next_to(ax.c2p(0, yr[1]), UP, buff=0.12).align_to(ax.c2p(0, yr[1]), LEFT))
    return ax, VGroup(lx, ly)


PANEL_X, PANEL_W = 2.35, 4.4


def panel(*mobs, top=2.7, buff=0.24):
    """Right-hand column for formulas; never wider than the space beside the graphs."""
    g = VGroup(*mobs).arrange(DOWN, aligned_edge=LEFT, buff=buff)
    if g.width > PANEL_W:
        g.scale_to_fit_width(PANEL_W)
    g.move_to([PANEL_X + g.width / 2, top - g.height / 2, 0])
    return g


def pill(mob, color=INK, pad=0.22):
    """Dark rounded box behind a formula, like the film's caption bars."""
    box = RoundedRectangle(corner_radius=0.2, width=mob.width + 2 * pad, height=mob.height + 2 * pad,
                           fill_color="#0b0816", fill_opacity=0.75, stroke_color=color, stroke_width=2).move_to(mob)
    return VGroup(box, mob)


# ---- sound cues: every play() is logged so manim_sfx.py can score the insert afterwards ----
CUES = []
_orig_play = Scene.play


def _play(self, *anims, **kw):
    kinds = [type(a).__name__ for a in anims]
    has_king = any(isinstance(getattr(a, "mobject", None), ImageMobject) for a in anims)
    CUES.append({"t": float(self.renderer.time), "kinds": kinds, "king": has_king})
    return _orig_play(self, *anims, **kw)


def _tear_down(self):
    CUES.append({"t": float(self.renderer.time), "kinds": ["END"], "king": False})
    (HERE / "cues").mkdir(exist_ok=True)
    json.dump(CUES, open(HERE / "cues" / f"{type(self).__name__}.json", "w"), indent=0)


Scene.play = _play
Scene.tear_down = _tear_down
