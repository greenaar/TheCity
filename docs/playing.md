[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/playing.md)

# Watching and playing

What is on the screen, how to move around in it, and where to find what. The server delivers the page itself: open its address in a browser with WebGL2, or use the [desktop client](desktop-client.md).

<p align="center"><img src="images/square-summer.jpg" width="820" alt="Market square with stalls, people, church and tram rails"><br><sub>The square on a summer morning, with a fountain, a tram and plenty of customers</sub></p>

## Controls

| Input | Action |
|---|---|
| Left drag / `W A S D` / arrow keys | pan |
| Right or middle drag, `Shift` + drag | rotate and tilt |
| `Q` / `E` | rotate |
| `R` / `F` | steeper / flatter view |
| Mouse wheel, `+` / `-` | zoom |
| `Home` | reset camera |
| Click | select a person or building |
| `Esc` | close panel |
| `Space` | pause / 1× (password needed) |
| `/`, `Ctrl+F` | search |

## What you see

- An oblique diorama view with soft hills, a river, forest, sun and shadows, a day/night cycle, seasons and weather.
- Individual houses, deterministic from their name and wealth (roof shape, plaster colour, timber, size). Civic buildings have their own style, signs and a village coat of arms. Inaugurations come with garlands and confetti.
- Animated villagers and animals, carts, speech bubbles and emotion markers. Knowledge becomes visible in the world: plough furrows, beehives, glass windows, a windmill…

<table>
<tr>
<td width="50%"><img src="images/cows.jpg" alt="Cows in the pasture"><br><sub>Cows in the pasture</sub></td>
<td width="50%"><img src="images/square-winter.jpg" alt="The square and the roofs around it under snow"><br><sub>Winter. The market goes on, with mittens</sub></td>
</tr>
</table>

## Panels

- person: needs, emotions, relationships, memories, goals
- house: who is inside and how they feel
- overview with tabs: history, village order, land, economy, smithy, the scales of souls, the being, guilds, development, treasury
- chronicle, newspaper and reports
- the village book: what happened lately, people you follow, the whole history to print

<table>
<tr>
<td width="50%"><img src="images/person-panel.jpg" alt="Side panel of one villager with goals, family and memories"><br><sub>Click anybody to read their life</sub></td>
<td width="50%"><img src="images/house-inside.jpg" alt="A house without its roof, with furniture and people"><br><sub>Click a house and the roof comes off</sub></td>
</tr>
<tr>
<td width="50%"><img src="images/development-tab.jpg" alt="Overview with the Development tab: era, levers and finished projects"><br><sub>The Development tab: what the village knows, has built and could build next</sub></td>
<td width="50%"><img src="images/economy-tab.jpg" alt="Overview with the Economy tab: stores, fields and labour"><br><sub>The Economy tab: every sack of grain is counted</sub></td>
</tr>
<tr>
<td width="50%"><img src="images/village-book.jpg" alt="Parchment page: what happened lately"><br><sub>The village book tells you what you missed</sub></td>
<td width="50%"><img src="images/gazette.jpg" alt="Newspaper with a wedding photograph and letters to the editor"><br><sub>The village newspaper, with a photograph and opinions</sub></td>
</tr>
</table>

## More to do

- **Time-lapse** of the map, one picture per season, and the **sound** of the village (off at first).
- **Search** (`/` or `Ctrl+F`) for living, dead and departed villagers.
- **God mode** (password protected): trigger events, change the speed.
- **Settings** (password protected): save, load, options (petitions and weather effects, both off by default), and a new village with its landscape, founders and goals.
- Click a shared building (church, well, farm, inn, school, mine …) to see its age, how much it is used, its goods and what has been achieved there.
- Click a house to lift its roof; "Put the roof back" in the panel closes it again.
- Click a building site to see how far it is, what material is missing, how many days are left and who worked there.

## Graphics and speed of the display

- **Weather effects** (Settings → Options, for this browser only): rain, snow, hail and strong wind. Off by default, because they cost graphics performance; nothing in the village depends on them.
- Graphics quality: low, medium or high, chosen automatically and adjustable.
- **Performance display** (`F3` or `?perf=1`): frames per second, draw calls, triangles and drawing size. While the quality is automatic, the drawing size follows the speed of your graphics card.
- **Shadows** (Settings → Options, for this browser only): full, limited or off.
- A **loading bar** shows how much is left on the first load.

## Fixed views and the old map

URL parameters for fixed views (also used for screenshots): `?cam=x,z,distance,yawDeg&minute=720&season=summer`.

A legacy 2D view is still available at `/2d`. It is read-only, because it cannot send the password.
