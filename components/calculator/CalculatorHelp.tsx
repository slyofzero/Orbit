"use client";
import { txt } from "@/components/utils/txt";

/** Help panel shown in place of the calculator keys, matching the mockup's wording. */
export function CalculatorHelp() {
  return (
    <div className="calc-help-panel" tabIndex={0}>
      <h3>{txt("How to use it")}</h3>
      <ul>
        <li>{txt("Press **C** before you start a new sum.")}</li>
        <li>{txt("Type the number first, then the function: for sin 30, press **3 0 sin**.")}</li>
        <li>{txt("Pick **Deg** or **Rad** before you start. It begins in degrees.")}</li>
        <li>{txt("Use brackets to say what goes together, and close every one you open.")}</li>
        <li>
          {txt(
            "**MS** stores the number shown, **MR** brings it back, **M+** and **M-** add to it or take away, **MC** clears it.",
          )}
        </li>
      </ul>
      <h3>{txt("Good to know")}</h3>
      <ul>
        <li>{txt("Your keyboard doesn't type here, just like in the exam. Use the keys on screen.")}</li>
        <li>{txt("If it says **Math Error**, press **C**.")}</li>
        <li>{txt("Long chains of operations are easy to get wrong. Work in small steps.")}</li>
        <li>{txt('**Exp** means "times ten to the power": **2 Exp 3** is 2000.')}</li>
      </ul>
    </div>
  );
}
