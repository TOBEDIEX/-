"""M3 · The crate's v–t graph from Acts 3–4: acceleration as slope, the four equations of motion, the stop."""
from style import *
from bridges import *

C = np.array(DATA["crate"])
TT, VV = C[:, 0], C[:, 2]
v_of = lambda t: float(np.interp(t, TT, VV))
T_GO, T_LET, T_STOP, U_LET = 34.0, 34.0, 35.49, 2.97


class M3Kinematics(Scene):
    def construct(self):
        # bridge: where the crate was every 0.5 s (squeezed to fit the frame), spacing = speed; the dots rise into the v–t graph
        _ax, _ = axes([0, 40, 5], [0, 4, 1], 7.6, 3.6, "t (s)", "crate velocity v (m/s)"); _ax.move_to([-2.75, 0.2, 0])
        ts = np.arange(0, 40.01, 0.5)
        X_END = float(np.interp(40, TT, C[:, 1]))
        bd = dots_morph(self, start_on_film(self, "m3"), [world("m3", 58.4 + float(np.interp(s, TT, C[:, 1])) / X_END * (12 + X_END - 58.4), 0.1) for s in ts],
                        [_ax.c2p(s, v_of(s)) for s in ts], YELLOW, "ตำแหน่งลังทุก 0.5 s: ห่าง = เร็ว · ชิด = ช้า")
        self.ttl = card("REPLAY · THE CRATE'S v–t GRAPH"); self.add(self.ttl)
        kg = king("point", 1.6).to_corner(DR, buff=0.2)
        self.play(FadeIn(kg, shift=UP * 0.3))
        ax, lab = axes([0, 40, 5], [0, 4, 1], 7.6, 3.6, "t (s)", "crate velocity v (m/s)")
        ax.move_to([-2.75, 0.2, 0])
        self.play(Create(ax), FadeIn(lab), run_time=1)
        t = ValueTracker(0.05)
        g = always_redraw(lambda: ax.plot(v_of, x_range=[0, t.get_value(), 0.02], color=YELLOW, stroke_width=5))
        dot = always_redraw(lambda: Dot(ax.c2p(t.get_value(), v_of(t.get_value())), color=YELLOW, radius=0.07))
        self.add(g, dot)
        self.play(t.animate.set_value(40), FadeOut(bd, run_time=2), run_time=6, rate_func=linear)
        g.clear_updaters(); self.remove(dot)

        # ---- phases ----
        def band(a, b, col, txt, y=3.75):
            r = Rectangle(width=ax.c2p(b, 0)[0] - ax.c2p(a, 0)[0], height=ax.c2p(0, 4)[1] - ax.c2p(0, 0)[1],
                          fill_color=col, fill_opacity=0.13, stroke_width=0).move_to(ax.c2p((a + b) / 2, 2))
            return VGroup(r, T(txt, 17, col).move_to(ax.c2p((a + b) / 2, y)))
        bands = VGroup(
            band(0, 13.6, GREEN, "at rest\nΣF = 0"), band(13.6, 15.2, ORANGE, "a", 2.6),
            band(15.2, 22.3, GREEN, "constant v\nΣF = 0", 3.2), band(22.3, 24.8, ORANGE, "a", 2.6),
            band(24.8, 33.6, GREEN, "constant v\nΣF = 0", 0.9), band(33.6, 35.5, RED, "a < 0", 1.0))
        self.play(LaggedStart(*[FadeIn(b) for b in bands], lag_ratio=0.25), run_time=2.2)
        p = panel(T("เส้นแบน → a = 0", 24, GREEN), T("เส้นเอียง → a ≠ 0", 24, ORANGE), M(r"a=\frac{\Delta v}{\Delta t}=\text{slope}", 40, ORANGE))
        self.play(FadeIn(p, shift=RIGHT * 0.2)); self.wait(1.5)

        # ---- slope of the speed-up: 15 N / 20 kg ----
        kg = swap_king(self, kg, "think")
        tri = VGroup(
            Line(ax.c2p(22.4, 1.57), ax.c2p(24.8, 1.57), color=ORANGE, stroke_width=4),
            Line(ax.c2p(24.8, 1.57), ax.c2p(24.8, 3.37), color=ORANGE, stroke_width=4))
        tl = VGroup(M(r"\Delta t = 2.4\ \mathrm{s}", 26, ORANGE).next_to(tri[0], DOWN, buff=0.1),
                    M(r"\Delta v = 1.8\ \mathrm{m/s}", 26, ORANGE).next_to(tri[1], RIGHT, buff=0.1))
        self.play(FadeOut(p), Create(tri), FadeIn(tl))
        p2 = panel(T("ดัน 55 N · friction 40 N", 22, MUTED),
                   M(r"a=\frac{\Delta v}{\Delta t}=\frac{1.8}{2.4}=0.75\ \mathrm{m/s^2}", 36, ORANGE),
                   M(r"a=\frac{\Sigma F}{m}=\frac{55-40}{20}=0.75\ \mathrm{m/s^2}", 36, CYAN))
        for m in p2:
            self.play(FadeIn(m, shift=RIGHT * 0.2), run_time=0.6)
        self.wait(2)
        self.play(FadeOut(p2), FadeOut(tri), FadeOut(tl), FadeOut(bands))

        # ---- the four equations ----
        kg = swap_king(self, kg, "point")
        eqs = VGroup(
            M(r"v = u + at", 44, INK), M(r"s = \tfrac12 (u+v)\,t", 44, INK),
            M(r"s = ut + \tfrac12 at^2", 44, INK), M(r"v^2 = u^2 + 2as", 44, INK))
        key = T("u = velocity ต้น · v = velocity ปลาย · s = displacement", 20, MUTED)
        box = panel(T("เมื่อ a คงที่:", 26, YELLOW, bold=True), *eqs, key, buff=0.26)
        for m in box:
            self.play(FadeIn(m, shift=RIGHT * 0.2), run_time=0.5)
        self.wait(1.5)

        # ---- zoom on the stop: u = 2.97, a = −2 ----
        self.play(FadeOut(box), run_time=0.5)
        ax2, lab2 = axes([0, 2, 1], [0, 3.5, 1], 6.4, 4.2, "t (s)", "v (m/s)")
        ax2.move_to([-3.1, -0.2, 0])
        self.play(FadeOut(g), FadeOut(ax), FadeOut(lab), FadeIn(ax2), FadeIn(lab2))
        self.play(Transform(self.ttl, card("LET GO · FRICTION STOPS IT")), run_time=0.4)
        line = ax2.plot(lambda s: max(U_LET - 2 * s, 0), x_range=[0, 2, 0.01], color=RED, stroke_width=5)
        self.play(Create(line), run_time=1.2)
        given = panel(M(r"u = 2.97\ \mathrm{m/s},\ v = 0", 34, INK), M(r"a = \frac{-40\ \mathrm{N}}{20\ \mathrm{kg}} = -2\ \mathrm{m/s^2}", 34, RED))
        self.play(FadeIn(given)); self.wait(1)
        q1 = panel(T("ใช้เวลาเท่าไร?", 24, YELLOW, bold=True), M(r"v=u+at:\ 0=2.97-2t", 34, INK), M(r"t = 1.49\ \mathrm{s}", 40, YELLOW), top=0.9)
        self.play(FadeIn(q1, shift=UP * 0.2))
        tm = DashedLine(ax2.c2p(1.485, 0), ax2.c2p(1.485, 0.9), color=YELLOW)
        self.play(Create(tm)); self.wait(1.2)
        kg = swap_king(self, kg, "wow")
        q2 = panel(T("ไถลไปไกลเท่าไร?", 24, CYAN, bold=True), M(r"v^2=u^2+2as:\ 0=2.97^2-4s", 34, INK), M(r"s = 2.2\ \mathrm{m}", 40, CYAN), top=-1.1)
        self.play(FadeIn(q2, shift=UP * 0.2))
        area = ax2.get_area(line, x_range=[0, 1.485], color=CYAN, opacity=0.4)
        al = M(r"\tfrac12 \times 2.97 \times 1.49 = 2.2\ \mathrm{m}", 28, CYAN).move_to(ax2.c2p(0.55, 0.55))
        self.play(FadeIn(area), Write(al))
        note = T("พื้นที่ใต้กราฟ v–t = displacement", 22, CYAN).next_to(ax2, DOWN, buff=0.35)
        self.play(FadeIn(note))
        kg = swap_king(self, kg, "happy")
        self.wait(2.5)
        self.play(*[FadeOut(m) for m in self.mobjects], run_time=0.8)
