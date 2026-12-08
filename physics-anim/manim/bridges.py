"""2D bridges between the film and the inserts: start on the film's own frame, and lift the insert's subject out of it.
Frames and the film camera at those frames come from film-frames.mjs (manim/assets/film_<key>.png, film.json)."""
from style import *

FILM = json.load(open(HERE / "assets" / "film.json"))
FW, FH = config.frame_width, config.frame_height


def film_img(key):
    return ImageMobject(str(HERE / "assets" / f"film_{key}.png")).set_height(FH)


def px(sx, sy):
    return np.array([(sx - 960) / 1920 * FW, (540 - sy) / 1080 * FH, 0])


def world(key, xm, ym=0.0):
    """A point of the film's side-view world (metres, y up) on screen, in Manim units."""
    c = FILM[key]["cam"]
    sx = 960 + (xm * 100 - c["x"] * 100) * c["z"]
    sy = FILM["ground_y"] + c["y"] - ym * 100 * c["z"]
    return px(sx, sy)


def start_on_film(scene, key):
    img = film_img(key)
    scene.add(img)
    scene.wait(0.4)
    return img


def end_on_film(scene, key):
    """After the insert clears, fade the next film frame in flat, so the cut back to the film is seamless."""
    img = film_img(key)
    scene.play(FadeIn(img), run_time=0.9)
    scene.wait(0.15)


def dots_morph(scene, img, starts, ends, color, note):
    """Dots appear on the film frame, the frame fades, the dots travel to their graph positions."""
    dots = VGroup(*[Dot(p, radius=0.06, color=color) for p in starts])
    scene.play(LaggedStart(*[FadeIn(d, scale=0.5) for d in dots], lag_ratio=0.04), run_time=1.6)
    lab = pill(T(note, 26, color), color).to_edge(UP, buff=0.35)
    scene.play(FadeIn(lab, shift=DOWN * 0.2), run_time=0.5)
    scene.wait(0.6)
    scene.play(img.animate.set_opacity(0.0), FadeOut(lab),
               LaggedStart(*[d.animate.move_to(e) for d, e in zip(dots, ends)], lag_ratio=0.015), run_time=2.4)
    scene.remove(img)
    return dots
