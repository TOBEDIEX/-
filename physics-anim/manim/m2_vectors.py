"""M2 · Vector components and vector subtraction (after Act 2, where the king handled the displacement arrow)."""
from style import *
from bridges import *


class M2Vectors(Scene):
    def construct(self):
        # bridge: the displacement arrow from Act 2 appears at the START flag, then the film frame fades
        img = start_on_film(self, "m2")
        arr = Arrow(world("m2", 0, 0.35), world("m2", 4, 0.35), buff=0, color=CYAN, stroke_width=9, max_tip_length_to_length_ratio=0.12)
        self.play(GrowArrow(arr), run_time=0.9)
        lab = pill(T("ลูกศร displacement จากฉากเมื่อกี้", 26, CYAN), CYAN).to_edge(UP, buff=0.35)
        self.play(FadeIn(lab, shift=DOWN * 0.2), run_time=0.5); self.wait(0.8)
        self.play(img.animate.set_opacity(0), FadeOut(lab), run_time=1.0); self.remove(img)
        self.ttl = card("REPLAY · VECTOR COMPONENTS"); self.add(self.ttl)
        kg = king("point", 1.6).to_corner(DR, buff=0.2)
        self.play(FadeIn(kg, shift=UP * 0.3))

        # ---- components: A = 6 m at 37° ----
        plane = NumberPlane(x_range=[-1, 7, 1], y_range=[-1, 5, 1], x_length=6.4, y_length=4.8,
                            background_line_style={"stroke_color": DIM, "stroke_width": 1, "stroke_opacity": 0.6},
                            axis_config={"stroke_color": MUTED, "stroke_width": 2}).move_to([-3.2, -0.2, 0])
        o = plane.c2p(0, 0)
        self.play(Create(plane), run_time=1)
        ang = 37 * DEGREES
        tip = plane.c2p(6 * np.cos(ang), 6 * np.sin(ang))
        A = Arrow(o, tip, buff=0, color=CYAN, stroke_width=8, max_tip_length_to_length_ratio=0.08)
        Albl = M(r"\vec A = 6\ \mathrm{m}", 38, CYAN).next_to(A.get_center(), UL, buff=0.15)
        arc = Arc(radius=0.9, start_angle=0, angle=ang, arc_center=o, color=YELLOW)
        th = M(r"37^\circ", 30, YELLOW).move_to(o + 1.25 * np.array([np.cos(ang / 2), np.sin(ang / 2), 0]))
        self.play(ReplacementTransform(arr, A), Write(Albl), run_time=1.6)
        self.play(Create(arc), FadeIn(th))
        self.wait(0.5)

        foot = plane.c2p(6 * np.cos(ang), 0)
        Ax = Arrow(o, foot, buff=0, color=ORANGE, stroke_width=7, max_tip_length_to_length_ratio=0.1)
        Ay = Arrow(foot, tip, buff=0, color=PINK, stroke_width=7, max_tip_length_to_length_ratio=0.15)
        dash = DashedLine(tip, foot, color=MUTED)
        self.play(Create(dash), run_time=0.5)
        self.play(GrowArrow(Ax), run_time=0.8)
        self.play(GrowArrow(Ay), run_time=0.8)
        axl = M(r"A_x", 34, ORANGE).next_to(Ax, DOWN, buff=0.12)
        ayl = M(r"A_y", 34, PINK).next_to(Ay, RIGHT, buff=0.12)
        self.play(FadeIn(axl), FadeIn(ayl))

        p1 = panel(T("แตกเป็น 2 component", 26, INK, bold=True),
                   M(r"A_x = A\cos\theta", 40, ORANGE), M(r"= 6\cos 37^\circ = 4.8\ \mathrm{m}", 36, ORANGE),
                   M(r"A_y = A\sin\theta", 40, PINK), M(r"= 6\sin 37^\circ = 3.6\ \mathrm{m}", 36, PINK), buff=0.2)
        for m in p1:
            self.play(FadeIn(m, shift=RIGHT * 0.2), run_time=0.55)
        self.play(Transform(axl, M(r"4.8", 34, ORANGE).next_to(Ax, DOWN, buff=0.12)),
                  Transform(ayl, M(r"3.6", 34, PINK).next_to(Ay, RIGHT, buff=0.12)))
        self.wait(1.2)
        back = panel(T("รวมกลับ:", 24, MUTED), M(r"A=\sqrt{4.8^2+3.6^2}=6\ \mathrm{m}", 38, CYAN),
                     M(r"\tan\theta=\frac{3.6}{4.8}\Rightarrow\theta=37^\circ", 36, YELLOW), top=-0.6)
        self.play(FadeIn(back, shift=UP * 0.2))
        self.wait(2.2)
        kg = swap_king(self, kg, "think")
        self.play(*[FadeOut(m) for m in [A, Albl, arc, th, Ax, Ay, dash, axl, ayl, p1, back]], run_time=0.6)

        # ---- subtraction: A − B = A + (−B) ----
        self.play(Transform(self.ttl, card("VECTOR SUBTRACTION")), run_time=0.4)
        plane2 = NumberPlane(x_range=[-1, 7, 1], y_range=[-4, 4, 1], x_length=6.4, y_length=6.4,
                             background_line_style={"stroke_color": DIM, "stroke_width": 1, "stroke_opacity": 0.6},
                             axis_config={"stroke_color": MUTED, "stroke_width": 2}).move_to([-3.2, -0.4, 0])
        self.play(ReplacementTransform(plane, plane2), run_time=0.6)
        plane = plane2; o = plane.c2p(0, 0)
        a_end, b_end = plane.c2p(4, 0), plane.c2p(0, 3)
        VA = Arrow(o, a_end, buff=0, color=CYAN, stroke_width=8, max_tip_length_to_length_ratio=0.1)
        VB = Arrow(o, b_end, buff=0, color=PINK, stroke_width=8, max_tip_length_to_length_ratio=0.12)
        la = M(r"\vec A = 4\ \mathrm{m\ east}", 32, CYAN).next_to(VA, UP, buff=0.15).shift(RIGHT * 0.3)
        lb = M(r"\vec B = 3\ \mathrm{m\ north}", 32, PINK).next_to(VB, RIGHT, buff=0.15)
        self.play(GrowArrow(VA), FadeIn(la), GrowArrow(VB), FadeIn(lb), run_time=1)
        p2 = panel(M(r"\vec A-\vec B = \ ?", 46, INK), T("ลบเวกเตอร์ = บวกเวกเตอร์ทิศตรงข้าม", 24, MUTED),
                   M(r"\vec A-\vec B=\vec A+(-\vec B)", 42, YELLOW), buff=0.25)
        self.play(FadeIn(p2[0])); self.wait(0.6)
        self.play(FadeIn(p2[1]), FadeIn(p2[2]))
        # flip B to get −B
        negB = Arrow(o, plane.c2p(0, -3), buff=0, color=PINK, stroke_width=8, max_tip_length_to_length_ratio=0.12)
        self.play(Rotate(VB, PI, about_point=o), FadeOut(lb), run_time=1)
        self.remove(VB); self.add(negB)
        lnb = M(r"-\vec B", 34, PINK).next_to(negB, LEFT, buff=0.15)
        self.play(FadeIn(lnb))
        # tip to tail: slide −B to the tip of A
        self.play(negB.animate.shift(a_end - o), lnb.animate.shift(a_end - o + RIGHT * 0.9), run_time=1.2)
        R = Arrow(o, plane.c2p(4, -3), buff=0, color=YELLOW, stroke_width=9, max_tip_length_to_length_ratio=0.08)
        self.play(GrowArrow(R), run_time=1)
        arc2 = Arc(radius=0.9, start_angle=-np.arctan2(3, 4), angle=np.arctan2(3, 4), arc_center=o, color=YELLOW)
        p3 = panel(M(r"|\vec A-\vec B|=\sqrt{4^2+3^2}=5\ \mathrm{m}", 38, YELLOW),
                   M(r"\tan\theta=\tfrac34\Rightarrow 37^\circ\ \text{south of east}", 34, YELLOW), top=0.4)
        self.play(Create(arc2), FadeIn(p3, shift=UP * 0.2))
        kg = swap_king(self, kg, "wow")
        self.wait(1.4)
        tip_txt = panel(T("ใช้หาการเปลี่ยน velocity:", 22, MUTED), M(r"\Delta\vec v=\vec v_2-\vec v_1", 38, ORANGE), top=-1.4)
        self.play(FadeIn(tip_txt))
        self.wait(2.2)
        self.play(*[FadeOut(m) for m in self.mobjects], run_time=0.8)
        end_on_film(self, "m2")
