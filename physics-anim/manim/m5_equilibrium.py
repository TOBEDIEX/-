"""M5 · Moments and the two conditions for equilibrium; centre of gravity (after the seesaw act)."""
from style import *
from bridges import *


class M5Equilibrium(Scene):
    def construct(self):
        # bridge: trace the plank and the two weights on the film frame, then straighten them into the beam diagram
        img = start_on_film(self, "m5")
        p0 = np.array([-2.9, -0.6, 0]); Ub = 0.95
        o_beam = Line(world("m5", -3, 0.55), world("m5", 3, 0.55), color="#ffd43b", stroke_width=8)
        o_l = Arrow(world("m5", -1, 1.9), world("m5", -1, 0.6), buff=0, color=ORANGE, stroke_width=8, max_tip_length_to_length_ratio=0.2)
        o_r = Arrow(world("m5", 3, 1.1), world("m5", 3, 0.6), buff=0, color=CYAN, stroke_width=8, max_tip_length_to_length_ratio=0.35, max_stroke_width_to_length_ratio=40)
        self.play(Create(o_beam), run_time=0.8); self.play(GrowArrow(o_l), GrowArrow(o_r), run_time=0.7)
        lab = pill(T("กระดานกับน้ำหนักสองฝั่ง", 26, YELLOW), YELLOW).to_edge(UP, buff=0.35)
        self.play(FadeIn(lab, shift=DOWN * 0.2), run_time=0.5); self.wait(0.6)
        t_beam = Line(p0 + LEFT * 3 * Ub + UP * 0.08, p0 + RIGHT * 3 * Ub + UP * 0.08, color="#c58b4e", stroke_width=10)
        t_l = Arrow(p0 + LEFT * Ub + UP * 2.06, p0 + LEFT * Ub + UP * 0.26, buff=0, color=ORANGE, stroke_width=7, max_tip_length_to_length_ratio=0.2)
        t_r = Arrow(p0 + RIGHT * 3 * Ub + UP * 0.86, p0 + RIGHT * 3 * Ub + UP * 0.26, buff=0, color=CYAN, stroke_width=7, max_tip_length_to_length_ratio=0.4, max_stroke_width_to_length_ratio=40)
        self.play(img.animate.set_opacity(0), FadeOut(lab), Transform(o_beam, t_beam), Transform(o_l, t_l), Transform(o_r, t_r), run_time=2.0)
        self.remove(img); bridge = VGroup(o_beam, o_l, o_r)
        self.ttl = card("REPLAY · MOMENTS AND EQUILIBRIUM"); self.add(self.ttl)
        kg = king("point", 1.6).to_corner(DR, buff=0.2)
        self.play(FadeIn(kg, shift=UP * 0.3))

        # ---- a beam on a pivot, 1 unit = 1 m ----
        U = 0.95
        piv = np.array([-2.9, -0.6, 0])
        X = lambda m: piv + RIGHT * m * U
        beam = Rectangle(width=6 * U, height=0.16, fill_color="#c58b4e", fill_opacity=1, stroke_color="#5a3514", stroke_width=3).move_to(piv + UP * 0.08)
        tri = Triangle(fill_color=PURPLE, fill_opacity=1, stroke_width=0).scale(0.3).next_to(piv, DOWN, buff=0)
        ticks = VGroup(*[VGroup(Line(X(m) + DOWN * 0.04, X(m) + DOWN * 0.16, color=MUTED), T(f"{abs(m)}", 16, MUTED).next_to(X(m), DOWN, buff=0.18)) for m in range(-3, 4) if m])
        self.play(FadeIn(beam), FadeIn(tri), FadeIn(ticks), FadeOut(bridge))

        def weight(m, newtons, col, txt, scale=0.0015):
            a = Arrow(X(m) + UP * 0.16, X(m) + UP * 0.16 + DOWN * newtons * scale * 2, buff=0, color=col, stroke_width=7, max_tip_length_to_length_ratio=0.4, max_stroke_width_to_length_ratio=40)
            a.shift(UP * newtons * scale * 2 + UP * 0.1)
            l = T(txt, 20, col).next_to(a, UP, buff=0.08)
            return VGroup(a, l)

        wL = weight(-1, 600, ORANGE, "600 N")
        wR = weight(3, 200, CYAN, "200 N")
        self.play(GrowFromEdge(wL, UP), GrowFromEdge(wR, UP))
        p = panel(T("Moment = ผลของการหมุน", 26, INK, bold=True), M(r"M = F \times d", 52, YELLOW), T("d = ระยะตั้งฉากจากจุดหมุน", 20, MUTED))
        self.play(FadeIn(p, shift=RIGHT * 0.2)); self.wait(1.2)

        # ---- anticlockwise vs clockwise ----
        acw = Arc(radius=0.75, start_angle=PI * 0.45, angle=PI * 0.5, arc_center=piv + UP * 0.2, color=ORANGE, stroke_width=5).add_tip(tip_length=0.18)
        cw = Arc(radius=0.75, start_angle=PI * 0.55, angle=-PI * 0.5, arc_center=piv + UP * 0.2, color=CYAN, stroke_width=5).add_tip(tip_length=0.18)
        self.play(Create(acw), Create(cw))
        p2 = panel(T("anticlockwise", 24, ORANGE), M(r"600 \times 1 = 600\ \mathrm{N\,m}", 38, ORANGE),
                   T("clockwise", 24, CYAN), M(r"200 \times 3 = 600\ \mathrm{N\,m}", 38, CYAN),
                   M(r"\Sigma M_{\text{acw}} = \Sigma M_{\text{cw}}", 42, GREEN), T("→ ไม่หมุน", 24, GREEN))
        self.play(FadeOut(p))
        for m in p2:
            self.play(FadeIn(m, shift=RIGHT * 0.2), run_time=0.5)
        kg = swap_king(self, kg, "happy")
        self.wait(1.6)

        # ---- the two conditions ----
        self.play(FadeOut(p2), FadeOut(acw), FadeOut(cw))
        up = Arrow(piv + DOWN * 1.6, piv + DOWN * 0.3, buff=0, color=BLUE, stroke_width=8, max_tip_length_to_length_ratio=0.2)
        upl = T("900 N", 20, BLUE).next_to(up, RIGHT, buff=0.1)
        cg = Dot(piv + UP * 0.08, color=YELLOW, radius=0.09)
        wP = Arrow(piv + UP * 0.08, piv + DOWN * 0.45, buff=0, color=PURPLE, stroke_width=6, max_tip_length_to_length_ratio=0.3)
        self.play(GrowArrow(up), FadeIn(upl), FadeIn(cg), GrowArrow(wP))
        wPl = T("น้ำหนักกระดาน 100 N ที่ centre of gravity", 18, PURPLE).move_to(piv + RIGHT * 2.3 + DOWN * 1.7)
        lead = Line(cg.get_center(), wPl.get_top(), color=PURPLE, stroke_width=2)
        self.play(FadeIn(wPl), Create(lead))
        conds = panel(T("สมดุลสมบูรณ์ต้องครบ 2 ข้อ:", 26, INK, bold=True),
                      M(r"1)\ \Sigma F = 0", 44, BLUE), T("ขึ้น 900 = ลง 600 + 200 + 100", 22, BLUE),
                      M(r"2)\ \Sigma M = 0", 44, GREEN), T("คิดรอบจุดไหนก็ได้", 22, GREEN), buff=0.2)
        for m in conds:
            self.play(FadeIn(m, shift=RIGHT * 0.2), run_time=0.55)
        self.wait(2)

        # ---- centre of gravity ----
        kg = swap_king(self, kg, "think")
        self.play(*[FadeOut(m) for m in [conds, up, upl, wL, wR, wP, wPl, lead, cg]], run_time=0.6)
        self.play(Transform(self.ttl, card("CENTRE OF GRAVITY")), run_time=0.4)
        cg2 = Dot(piv + UP * 0.08, color=YELLOW, radius=0.11)
        many = VGroup(*[Arrow(X(m) + UP * 0.08, X(m) + DOWN * 0.3, buff=0, color=PURPLE, stroke_width=3, max_tip_length_to_length_ratio=0.35) for m in np.linspace(-2.8, 2.8, 15)])
        self.play(LaggedStart(*[GrowArrow(a) for a in many], lag_ratio=0.06), run_time=1.2)
        one = Arrow(piv + UP * 0.08, piv + DOWN * 0.9, buff=0, color=PURPLE, stroke_width=8, max_tip_length_to_length_ratio=0.25)
        self.play(ReplacementTransform(many, one), FadeIn(cg2), run_time=1.2)
        cgp = panel(T("ทุกส่วนของกระดานมีน้ำหนัก", 22, MUTED), T("รวมกันทั้งหมด", 22, MUTED),
                    T("เหมือนมีแรงเดียวกระทำที่", 26, PURPLE), T("the centre of gravity", 30, YELLOW, bold=True),
                    T("กระดานสม่ำเสมอ → อยู่ตรงกลางพอดี", 24, INK))
        self.play(FadeIn(cgp, shift=RIGHT * 0.2)); self.wait(1.6)
        # shift the pivot under the CG vs away from it
        self.play(VGroup(beam, cg2, one).animate.shift(RIGHT * 1.2 * U), run_time=1)
        self.play(Rotate(VGroup(beam, cg2, one), -0.16, about_point=piv), run_time=0.8, rate_func=rate_functions.ease_in_quad)
        warn = T("centre of gravity ไม่อยู่เหนือจุดหมุน → ล้ม", 24, RED).next_to(beam, DOWN, buff=1.0)
        self.play(FadeIn(warn))
        kg = swap_king(self, kg, "wow")
        self.wait(2.2)
        self.play(*[FadeOut(m) for m in self.mobjects], run_time=0.8)
