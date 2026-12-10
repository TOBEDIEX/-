// Thai fonts for captions and for text the engine paints into canvas textures (notes, phone screens, shop signs).
// Canvas text only uses a font that is already loaded, so the engine is created after this resolves.
import { staticFile } from "remotion";

const THAI = "U+0E01-0E5B, U+200C-200D, U+25CC";
const LATIN = "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
const FACES: [family: string, file: string, weight: string, range: string][] = [
  ["Kanit", "kanit-thai-400-normal.woff2", "400", THAI], ["Kanit", "kanit-latin-400-normal.woff2", "400", LATIN],
  ["Kanit", "kanit-thai-600-normal.woff2", "600", THAI], ["Kanit", "kanit-latin-600-normal.woff2", "600", LATIN],
  ["Kanit", "kanit-thai-800-normal.woff2", "800", THAI], ["Kanit", "kanit-latin-800-normal.woff2", "800", LATIN],
  ["Sriracha", "sriracha-thai-400-normal.woff2", "400", THAI], ["Sriracha", "sriracha-latin-400-normal.woff2", "400", LATIN],
];

let ready: Promise<void> | null = null;
export const loadThaiFonts = () =>
  (ready ??= Promise.all(FACES.map(async ([family, file, weight, unicodeRange]) => {
    const face = new FontFace(family, `url(${staticFile("fonts/" + file)})`, { weight, unicodeRange });
    await face.load();
    (document.fonts as unknown as { add: (f: FontFace) => void }).add(face);
  })).then(() => undefined));
