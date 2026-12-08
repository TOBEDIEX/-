"""M4 · Free fall: what if the crate HAD gone over the 20 m cliff? Strobe, v–t slope g, the three free-fall equations."""
from style import *

G, H0 = 10.0, 20.0


def pumpkin(r=0.22):
    return VGroup(Circle(radius=r, fill_color=ORANGE, fill_opacity=1, stroke_color="#1d0d00", stroke_width=3),
                  Rectangle(width=0.06, height=0.12, fill_color=GREEN, fill_opacity=1, stroke_width=0).shift(UP * (r + 0.04)))


class M4FreeFall(Scene):
    def construct(self):
        self.add(card("WHAT IF IT HAD FALLEN? · FREE FALL"))
        kg = king("wow", 1.6).to_corner(DR, buff=0.2)
        self.play(FadeIn(kg, shift=UP * 0.3))

        # ---- cliff and a height ruler: 20 m tall, 1 m = 0.3 units ----
        S = 0.3
        top_y, x0 = 2.55, -4.6
        S = 0.27
        y_of = lambda h: top_y - (H0 - h) * S        # h = height above the ground
        cliff = Polygon([-7.2, top_y, 0], [x0 + 0.25, top_y, 0], [x0 + 0.25, y_of(0), 0], [-7.2, y_of(0), 0],
                        fill_color="#3a2f55", fill_opacity=1, stroke_color=MUTED, stroke_width=2)
        ground = Line([-7.2, y_of(0), 0], [0.5, y_of(0), 0], color=MUTED, stroke_width=3)
        ruler = VGroup(Line([x0 + 1.4, y_of(0), 0], [x0 + 1.4, top_y, 0], color=DIM, stroke_width=2))
        for h in range(0, 21, 5):
            ruler.add(Line([x0 + 1.32, y_of(h), 0], [x0 + 1.48, y_of(h), 0], color=MUTED, stroke_width=2))
            ruler.add(T(f"{20 - h} m", 18, MUTED).next_to([x0 + 1.5, y_of(h), 0], RIGHT, buff=0.08))
        self.play(FadeIn(cliff), Create(ground), FadeIn(ruler))
        lbl = T("distance fallen", 18, MUTED).next_to(ruler, UP, buff=0.1)
        self.play(FadeIn(lbl))

        # ---- the drop, with a strobe every 0.2 s ----
        tt = ValueTracker(0)
        pk = always_redraw(lambda: pumpkin().move_to([x0 + 0.6, y_of(H0 - 0.5 * G * tt.get_value() ** 2) + 0.22, 0]))
        self.add(pk)
        self.wait(0.4)
        self.play(tt.animate.set_value(2.0), run_time=2.0, rate_func=linear)
        self.wait(0.3)
        strobe = VGroup(*[pumpkin().set_opacity(0.55).move_to([x0 + 0.6, y_of(H0 - 0.5 * G * (k * 0.2) ** 2) + 0.22, 0]) for k in range(11)])
        self.play(LaggedStart(*[FadeIn(s) for s in strobe], lag_ratio=0.15), run_time=1.8)
        gaps = panel(T("Snapshots every 0.2 s:", 24, INK), T("the gaps keep growing", 24, ORANGE), T("→ it speeds up the whole way", 24, ORANGE))
        self.play(FadeIn(gaps, shift=RIGHT * 0.2)); self.wait(1.6)
        self.play(FadeOut(gaps))

        # ---- v–t: a straight line with slope g ----
        kg = swap_king(self, kg, "think")
        ax, lab = axes([0, 2, 1], [0, 20, 10], 3.6, 2.6, "t (s)", "v (m/s)")
        ax.move_to([4.2, 1.75, 0])
        vline = ax.plot(lambda s: G * s, x_range=[0, 2], color=YELLOW, stroke_width=5)
        self.play(Create(ax), FadeIn(lab)); self.play(Create(vline), run_time=1.2)
        gl = M(r"\text{slope} = g = 10\ \mathrm{m/s^2}", 30, YELLOW).next_to(ax, DOWN, buff=0.35)
        self.play(FadeIn(gl)); self.wait(1.2)

        # ---- the free-fall equations (the 4 equations with u = 0, a = g) ----
        eqs = VGroup(T("Start from rest, a = g:", 24, INK, bold=True), M(r"v = gt", 42, INK), M(r"h = \tfrac12 g t^2", 42, INK), M(r"v^2 = 2gh", 42, INK)).arrange(DOWN, aligned_edge=LEFT, buff=0.22)
        eqs.move_to([PANEL_X + eqs.width / 2 - 0.2, -2.0, 0])
        self.play(LaggedStart(*[FadeIn(e, shift=RIGHT * 0.2) for e in eqs], lag_ratio=0.3), run_time=1.6)
        self.wait(1)
        kg = swap_king(self, kg, "point")
        self.play(FadeOut(eqs), FadeOut(gl))
        sol = VGroup(T("A 20 m cliff:", 24, INK, bold=True),
                     M(r"20 = \tfrac12 (10) t^2 \Rightarrow t = 2\ \mathrm{s}", 36, CYAN),
                     M(r"v = 10 \times 2 = 20\ \mathrm{m/s}", 36, PINK)).arrange(DOWN, aligned_edge=LEFT, buff=0.22)
        sol.move_to([PANEL_X + sol.width / 2 - 0.2, -1.8, 0])
        for m in sol:
            self.play(FadeIn(m, shift=RIGHT * 0.2), run_time=0.6)
        dots = VGroup(Dot(ax.c2p(2, 20), color=PINK), DashedLine(ax.c2p(2, 0), ax.c2p(2, 20), color=PINK))
        self.play(FadeIn(dots)); self.wait(2)

        # ---- mass doesn't matter (no air resistance) ----
        self.play(*[FadeOut(m) for m in [sol, dots, strobe, pk, ax, lab, vline]], run_time=0.6)
        kg = swap_king(self, kg, "wow")
        tt.set_value(0)
        small = always_redraw(lambda: pumpkin(0.16).move_to([x0 + 0.45, y_of(H0 - 0.5 * G * tt.get_value() ** 2) + 0.16, 0]))
        big = always_redraw(lambda: pumpkin(0.42).move_to([x0 + 0.95, y_of(H0 - 0.5 * G * tt.get_value() ** 2) + 0.42, 0]))
        mm = panel(T("Big or small:", 26, INK, bold=True), T("same g, same fall time", 26, GREEN), T("(if we ignore air resistance)", 22, MUTED), top=1.6)
        self.play(FadeIn(small), FadeIn(big), FadeIn(mm))
        self.play(tt.animate.set_value(2.0), run_time=2.0, rate_func=linear)
        thud = T("2 s · both at once", 24, GREEN).next_to([x0 + 0.7, y_of(0), 0], DOWN, buff=0.15)
        self.play(FadeIn(thud))
        kg = swap_king(self, kg, "happy")
        self.wait(2.2)
        self.play(*[FadeOut(m) for m in self.mobjects], run_time=0.8)
