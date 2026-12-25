# {{project}} — Colour palette

Every colour users see, by name and what it is for. This file is the only place a colour value is written: the other shared
style files and every screen use these names, never a value of their own. A needed colour that is not here is added
here first, with its use; reuse an existing name when one fits.
After every change, render it (`nx palette --out palette.png`) and show the owner the image with what changed.

| Name           | Colour      | Use                                   |
| -------------- | ----------- | ------------------------------------- |
| {{background}} | {{#RRGGBB}} | {{page background}}                   |
| {{surface}}    | {{#RRGGBB}} | {{panels, cards, dialogs}}            |
| {{text}}       | {{#RRGGBB}} | {{body text and icons}}               |
| {{text-muted}} | {{#RRGGBB}} | {{secondary text, hints}}             |
| {{border}}     | {{#RRGGBB}} | {{dividers, input and card edges}}    |
| {{accent}}     | {{#RRGGBB}} | {{primary actions, links, selection}} |
| {{success}}    | {{#RRGGBB}} | {{done, confirmations}}               |
| {{warning}}    | {{#RRGGBB}} | {{needs attention}}                   |
| {{danger}}     | {{#RRGGBB}} | {{errors, destructive actions}}       |
