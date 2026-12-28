import { MathfieldElement } from "mathlive";
import "mathlive/fonts.css";

MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;
MathfieldElement.locale = "it";

export function createField() {
  const field = new MathfieldElement();
  field.setAttribute("aria-label", "Formula visuale");
  field.mathVirtualKeyboardPolicy = "manual";
  return field;
}
