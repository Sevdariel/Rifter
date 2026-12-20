# Component usage rules

One living document per design-system element. For a new component, copy `../component-usage-rules.template.md` to `<component-name>.md` before implementation. For a new variant or behavior change, update the existing document instead of copying over it.

Rules:

- File names are kebab-case component names, for example `button.md` or `tier-badge.md`.
- Fill every template section; write `Not applicable` with a reason instead of deleting sections.
- Keep the document synchronized with the accepted Figma node and the implemented component.
- User acceptance is still recorded only in `../acceptance.md`.
- Every component document must be linked in this index when created.

## Index

| Component  | Document                       | Figma node | Status     |
| ---------- | ------------------------------ | ---------- | ---------- |
| Button     | [button.md](button.md)         | `24:492`   | `accepted` |
| Badge      | [badge.md](badge.md)           | `24:520`   | `accepted` |
| Navigation | [navigation.md](navigation.md) | `24:536`   | `accepted` |
| Table      | [table.md](table.md)           | `24:968`   | `accepted` |
| Input      | [input.md](input.md)           | `28:2068`  | `accepted` |
| Panel      | [panel.md](panel.md)           | `28:2085`  | `accepted` |
| Spinner    | [spinner.md](spinner.md)       | `28:2095`  | `accepted` |
| Modal      | [modal.md](modal.md)           | `28:2274`  | `accepted` |
| Toast      | [toast.md](toast.md)           | `28:2302`  | `accepted` |
