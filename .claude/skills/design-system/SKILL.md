---
name: design-system
description: EasyKit's look and interaction rules. Use for any visual change, such as layout, colour, fonts, icons, glass effects, animation, or a new component.
---

# The look: sheets of glass in daylight

Two diagonal beams of light cross the page. Panels are panes of glass above them. Categories are tinted panes that mix where they overlap. If a new element isn't glass, light or ink, it probably doesn't belong.

## Tokens (top of `frontend/src/app/globals.css`)

- `--glass` for panels, `--glass-2` for anything that floats over text, `--well` for inputs. Use the `.glass` class for panels.
- One accent, `--accent`, for the main action on a screen and for focus. Only one `.btn.main` per screen.
- Category tints belong to categories: the strips, the drawn tool icons and step numbers. Don't use them as decoration.
- Mona Sans for text, with the wide width for headings. JetBrains Mono for code and figures in columns.
- Every token has a light and a dark value. Change both.

## Glass that stays readable

- Blur is costly. Put it on a few large panels, never on list items or cards inside a panel.
- The light is `.light` in `globals.css`, moved by `components/Light.tsx` and by scrolling. It moves by `transform` and `translate` only. It stays still on phones and for reduced motion, because moving it slows scrolling there.
- `--blur` is 12px on computers and 18px on phones. Don't lower it on phones: smaller blurs measured slower there.
- Draw bright edges with `--edge` and `--edge-2` as inner shadows. Don't use masks on panels: each one costs an extra drawing pass.
- Never stack glass on glass. Inside a panel use `--well`.
- Text needs 4.5:1 contrast against the lightest and darkest thing that can pass behind it. Check both themes.
- Keep the fallbacks for `prefers-reduced-transparency` and for browsers without `backdrop-filter`.

## Type

- Mona Sans for text, JetBrains Mono for code, Noto Sans Devanagari for Nepali and Hindi. All are served from our own site and set up in `frontend/src/app/fonts.css`. Load no font on a page that doesn't use it.
- Every text size is a `--t-` token and every heading or body line height an `--l-` token. Add no new sizes in components.
- Put `lang="ne"` on Nepali text and `lang="hi"` on Hindi. It sets the taller line height, removes letter spacing, which would break the joining line, and gives Nepali its own shapes for ५, ८ and झ.

## Icons

Each tool icon is two plates that act out the job: a solid one and a glass one in front. Draw them in `frontend/scripts/tool-icons.mjs` on the 32 by 32 grid, and check them at 32px in both themes. A name with no drawing gets its lucide line icon on the glass plate.

Every file type has its own colour (`.k-pdf`, `.k-doc` and so on in `globals.css`), used in converter icons and in file lists. White text on it needs 4.5:1; a unit test checks this. Follow the colours people know, but don't copy other companies' logos.

Use `<Icon>`, `<ToolIcon>` and `<FileIcon>` rather than new SVG files, so that weight and size stay equal.

## Pictures

- Empty places, the 404 page and the error page use `<Art>`: the same plates, in the two logo colours. Always say the same thing in words beside it.
- Share images come from `frontend/src/app/og.tsx`, which reads the icon from the sprite and the colours from `globals.css`. Keep them to an icon, a name and one line, readable at 300px wide and in the middle for square crops. Look at a long name before you finish. A page without its own `opengraph-image` file gets the site's picture through `pageMeta`.

## Interaction

- Motion answers an action. Keep it to 150 to 250 ms and `transform` or `opacity`. Nothing loops except progress. The light behind the panes is the one exception to the timing: it glides over 400 ms. Respect `prefers-reduced-motion`.
- Buttons name the result ("Merge PDFs"), and the same words appear in the progress and result.
- Everything works by keyboard with a visible focus ring. Dragging always has a button that does the same.
- Files drop anywhere on the page. Use `<DropZone>`, which also refuses wrong types at once and says what fits.
- When a button moves, disables or removes itself, send the keyboard focus somewhere sensible and say what changed in a `role="status"` line.
- Slow work shows `<Progress>` with a Stop button, and stopping keeps the files. Results use `<Results>`, which offers the next tool and passes the files along. If a tool can fix an error, give `UserError` its slug and show the error with `explain()`.
- Targets are at least 44px on phones. Errors sit next to the cause and say how to fix it.

## Check before you finish

Take screenshots at 375, 768 and 1440 px in both themes, and look at them. Check the empty, busy, error and finished states, a very long file name, and 200% zoom.
