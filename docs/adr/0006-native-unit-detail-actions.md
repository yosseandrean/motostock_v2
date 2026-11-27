# Native actions open Unit details

Unit tables keep their native row and cell semantics: a native Detail button in each row's final cell opens the dialog chosen in ADR-0005, rather than making the row itself a button. The action's accessible name includes its visible Detail label and the Unit's Brand/Model, providing keyboard, touch, and voice-control access without custom row-keyboard handling. This supersedes only ADR-0005's row-click interaction; its dialog, legacy redirect, and Delete placement decisions remain unchanged.
