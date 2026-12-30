import { ui, language } from "./locale";
import { MathfieldElement } from "mathlive";
import "mathlive/fonts.css";

MathfieldElement.fontsDirectory = null;
MathfieldElement.soundsDirectory = null;
MathfieldElement.locale = language;

export function createField() {
  const field = new MathfieldElement();
  field.setAttribute("aria-label", ui("Formula visuale"));
  field.mathVirtualKeyboardPolicy = "manual";
  return field;
}
