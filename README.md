# Forma

A 26-week plan as a phone app: training, food, supplements, blood tests and a weekly check-in, with skin care and grooming next to it.
It starts on Monday 28 December 2026.

## Put it on your iPhone

1. Open the web address of this app in Safari.
2. Follow the steps on the screen to add it to your Home Screen.
3. Open Forma from its new icon and type in your weight, height and body fat.

From then on it works full screen and without a connection.

## Your data

There are no weights, measurements or results in these files. What you type in and log stays on your phone.
Photos stay there too, in the phone's own database. With a code they are encrypted. They are not part of the backup file: export them in Skin & Grooming, Settings.
Use Settings, then "Back up", about once a month. To restore, choose the saved file on the first screen or in Settings.

## Where things are

| File | What it holds |
|---|---|
| `data-food.js` | Foods with Polish names and nutrition values, recipes, the two-week menu |
| `data-plan.js` | Exercises, sessions, phases, rules, sources |
| `data-health.js` | Supplements, blood tests, check-ups, warning signs |
| `data-care.js` | Skin care and grooming: routines, tasks, active ingredients, products, studies |
| `engine.js` | The coaching rules: portions, calories, loads, shopping dates, weekly decision |
| `care.js` | The care rules: what is due, reminders, scores, stock, patterns, the calendar file |
| `care-ui.js`, `care-photo.js` | The skin care pages, the camera and the private photos |
| `ui.js`, `look.css` | The screens and how they look |
| `art.js` | The pictures and icons, drawn as code |
| `alerts.html` | A small page for Safari that adds the reminders to the calendar |
| `manifest.webmanifest`, `sw.js`, `icon-*.png` | Home Screen icon and offline use |

It is a plain web page without a build step, so any web host with HTTPS can serve this folder.
After a file changes, open the app twice: the first opening downloads the new version, the second shows it.

## Credits

The pictures of food, training and tools were drawn for Forma. Some of the small line icons come from [Lucide](https://lucide.dev), ISC licence. There is no tracking and no other outside code.

Forma is coaching, not medical care.
