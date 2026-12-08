"""M1 · Speed vs velocity, read off the king's own walk from Act 1 (x–t and v–t graphs)."""
from style import *
from bridges import *

W = np.array(DATA["walk"])
TT, XX = W[:, 0], W[:, 1]
VV = np.gradient(XX, TT)
T_END = float(TT[-1])  # 32.2 s
x_of = lambda t: float(np.interp(t, TT, XX))
v_of = lambda t: float(np.interp(t, TT, VV))
LEGS = [(0.0, 5.4, CYAN), (13.4, 20.4, PINK), (27.4, T_END, CYAN)]


class M1Velocity(Scene):
    def construct(self):
        # bridge: the king's position every 0.5 s on the film frame, then spread out in time into the x–t graph
        _ax, _ = axes([0, 33, 5], [-4, 7, 2], 7.6, 2.7, "t (s)", "position x (m)"); _ax.move_to([-2.75, 1.2, 0])
        ts = np.arange(0, T_END, 0.5)
        bd = dots_morph(self, start_on_film(self, "m1"), [world("m1", x_of(s), 0.12) for s in ts], [_ax.c2p(s, x_of(s)) for s in ts],
                        CYAN, "ตำแหน่งของราชาทุก 0.5 s → เรียงตามเวลา")
        self.ttl = card("REPLAY · SPEED vs VELOCITY"); self.add(self.ttl)
        kg = king("think", 1.6).to_corner(DR, buff=0.2)
        self.play(FadeIn(kg, shift=UP * 0.3))

        # ---- x–t graph of the walk ----
        ax1, lab1 = axes([0, 33, 5], [-4, 7, 2], 7.6, 2.7, "t (s)", "position x (m)")
        ax1.move_to([-2.75, 1.2, 0])
        ax2, lab2 = axes([0, 33, 5], [-2, 2, 1], 7.6, 2.2, "t (s)", "velocity v (m/s)")
        ax2.move_to([-2.75, -2.35, 0])
        self.play(Create(ax1), FadeIn(lab1), run_time=1.0)
        xg = ax1.plot(x_of, x_range=[0, T_END, 0.05], color=CYAN, stroke_width=4)
        t = ValueTracker(0)
        dot = always_redraw(lambda: Dot(ax1.c2p(t.get_value(), x_of(t.get_value())), color=YELLOW, radius=0.07))
        self.add(dot)
        self.play(Create(xg), t.animate.set_value(T_END), FadeOut(bd, run_time=1.5), run_time=4.5, rate_func=linear)
        note = panel(T("ฉากแรก:", 24, MUTED), T("ไป 6 m · กลับ 9 m · ไปอีก 7 m", 24, INK))
        self.play(FadeIn(note))
        self.wait(0.8)

        # ---- slope of x–t = velocity: a tangent rides along, and the v–t graph grows underneath ----
        kg = swap_king(self, kg, "point")
        t.set_value(0.01)
        tan = always_redraw(lambda: Line(
            ax1.c2p(t.get_value() - 2.2, x_of(t.get_value()) - 2.2 * v_of(t.get_value())),
            ax1.c2p(t.get_value() + 2.2, x_of(t.get_value()) + 2.2 * v_of(t.get_value())),
            color=YELLOW, stroke_width=3))
        slope_lbl = panel(T("ความชันกราฟ x–t = velocity", 26, YELLOW))
        vnum = always_redraw(lambda: VGroup(
            M("v =", 34, YELLOW),
            DecimalNumber(v_of(t.get_value()), num_decimal_places=2, include_sign=True, font_size=34,
                          color=PINK if v_of(t.get_value()) < -0.02 else YELLOW),
            M(r"\,\mathrm{m/s}", 30, YELLOW)).arrange(RIGHT, buff=0.12).next_to(slope_lbl, DOWN, buff=0.25, aligned_edge=LEFT))
        self.play(Create(ax2), FadeIn(lab2), FadeIn(tan), FadeIn(slope_lbl), FadeIn(vnum), FadeOut(note), run_time=1.0)
        vg = always_redraw(lambda: ax2.plot(v_of, x_range=[0, max(t.get_value(), 0.06), 0.05], color=YELLOW, stroke_width=4))
        self.add(vg)
        self.play(t.animate.set_value(T_END - 0.01), run_time=7, rate_func=linear)
        vg.clear_updaters(); tan.clear_updaters()
        back = T("เดินกลับ → v ติดลบ", 22, PINK).next_to(ax2.c2p(16.9, -1.6), DOWN, buff=0.08)
        self.play(FadeIn(back), FadeOut(tan))
        self.wait(1.0)

        # ---- area under v–t: signed = displacement, all positive = distance ----
        areas = VGroup(*[ax2.get_area(ax2.plot(v_of, x_range=[a, b, 0.05]), x_range=[a, b], color=c, opacity=0.45) for a, b, c in LEGS])
        tags = VGroup(M("+6", 30, CYAN).move_to(ax2.c2p(2.7, 0.55)), M("-9", 30, PINK).move_to(ax2.c2p(16.9, -0.6)), M("+7", 30, CYAN).move_to(ax2.c2p(29.8, 0.55)))
        self.play(FadeOut(back), FadeOut(slope_lbl), FadeOut(vnum), LaggedStart(*[FadeIn(a) for a in areas], lag_ratio=0.4), LaggedStart(*[Write(x) for x in tags], lag_ratio=0.4), run_time=2)
        right = panel(
            T("พื้นที่ใต้กราฟ v–t", 28, INK, bold=True),
            T("คิดเครื่องหมาย:", 22, MUTED), M(r"+6-9+7=+4\ \mathrm{m}", 38, CYAN), T("= displacement", 24, CYAN),
            T("คิดเป็นบวกหมด:", 22, MUTED), M(r"6+9+7=22\ \mathrm{m}", 38, INK), T("= distance", 24, INK), buff=0.16)
        for m in right:
            self.play(FadeIn(m, shift=RIGHT * 0.2), run_time=0.6)
        self.wait(1.5)

        # ---- averages ----
        kg = swap_king(self, kg, "happy")
        self.play(FadeOut(right))
        avg = panel(
            VGroup(T("Average speed", 26, INK, bold=True), M(r"=\frac{\text{distance}}{\text{time}}", 36, INK), M(r"=\frac{22\ \mathrm{m}}{32.2\ \mathrm{s}}=0.68\ \mathrm{m/s}", 36, INK)).arrange(DOWN, aligned_edge=LEFT, buff=0.12),
            VGroup(T("Average velocity", 26, CYAN, bold=True), M(r"=\frac{\text{displacement}}{\text{time}}", 36, CYAN), M(r"=\frac{+4\ \mathrm{m}}{32.2\ \mathrm{s}}=+0.12\ \mathrm{m/s}", 36, CYAN)).arrange(DOWN, aligned_edge=LEFT, buff=0.12),
            buff=0.5)
        self.play(FadeIn(avg[0], shift=UP * 0.2)); self.wait(1.4)
        self.play(FadeIn(avg[1], shift=UP * 0.2)); self.wait(2.0)

        # ---- acceleration = slope of v–t ----
        self.play(FadeOut(avg), FadeOut(areas), FadeOut(tags))
        ramp = Line(ax2.c2p(0.0, 0), ax2.c2p(0.8, v_of(0.8)), color=ORANGE, stroke_width=7)
        ramp2 = Line(ax2.c2p(4.6, v_of(4.6)), ax2.c2p(5.4, 0), color=ORANGE, stroke_width=7)
        acc = panel(T("เร็วขึ้นหรือช้าลง:", 24, ORANGE), M(r"a=\frac{\Delta v}{\Delta t}", 52, ORANGE), T("= ความชันกราฟ v–t", 24, ORANGE), top=1.2)
        self.play(Create(ramp), Create(ramp2), FadeIn(acc, shift=UP * 0.2), run_time=1.2)
        self.wait(2.5)
        self.play(*[FadeOut(m) for m in self.mobjects], run_time=0.8)
        end_on_film(self, "m1")
