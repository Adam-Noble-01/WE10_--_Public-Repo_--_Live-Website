# Project Vision: Installing a Project as an App

Since v0.5.7 (05-Dec-2026). Adam: "I want each client to have access to their dashboard with the different apps ...
I want it to install ProjectVision, sort of the level above rather than the individual apps."

**One installable app per project, opening on the project's Project Hub.** TrueVision, Project Admin, IdeaVision and
PlanVision all open inside its window. TrueVision's install offer installs this same app on the live site
(TrueVision3D v2.190.16, its own `README__PwaInstallability__.md`), so a client gets one icon however they arrive.

The manifest is built at runtime, per project, and injected as a `data:` URL. There is no static manifest link.

---

## 1. The App's Identity

Built in one place, `ProjectVision__Pwa__ProjectApp__.js`, for the hub and for TrueVision alike.

| Member | Value (JW02 on the live site) | Rule |
|---|---|---|
| `id` | `https://www.noble-architecture.com/na-apps/05__ProjectVision__CoreAppCode/index.html?project=JW02` | The hub's address with the code only. Never change it: a new id is a new app beside the old one |
| `start_url` | The hub with `project`, `project-folder` and `year` | Whatever the page knows; the hub fills the folder and year in from the master index |
| `scope` | `https://www.noble-architecture.com/na-apps/` | Wide enough for every app the hub opens |
| `name` | `Juggles Joint - Project Vision` | Section 2 |
| `short_name` | `Juggles` | The display name if 12 characters or fewer; else strips a leading `"The "` if that fits (`"The Demo House"` -> `"Demo House"`), else its first word |
| `display` | `standalone`, with `display_override` standalone, minimal-ui, browser | |
| `icons` | The shared Noble Architecture mark, 192 and 512 px PNG, `any` and `maskable` | From `01__Assets__NaApps__CommonAssets` |
| `theme_color`, `background_color` | `#172b3a`, `#f7f9fb` | |

### 1.1 Three Rules That Are Easy to Break

1. **No static `<link rel="manifest">` in any page.** Safari takes the first manifest link it meets and ignores later
   ones (WebKit bug 229059), so the injected link is the only one, and its `href` is set before it is appended.
2. **Every URL in the manifest is absolute.** A `data:` manifest has no base address to resolve against.
3. **The hub and TrueVision must build the same identity.** Both call `buildIdentity` in the project app module; never
   copy its logic into a page.

## 2. The Name

The display name is the humanised project folder (`JW02__JugglesJoint` reads "Juggles Joint"), then the page's own
name, then the code.

Why the folder first: the master index's names are not always the folders' (JW02 is "Jaws Joint" in the index, JH03 is
just "JH03"), and Chromium asks the client to approve an installed app whose name changes. The folder is the one name
both pages always have. To change an app's name, rename the folder; never the identity code.

## 3. When the Manifest Goes In

- **The hub**, at boot, only when its address has `project-folder`. A code-only address (`?project=JW02`) waits for the
  master index: `index.html` hands the index's folder and year to the project context and calls `refresh()`. A code
  the index does not know never gets a manifest, so there is nothing to install.
- **A rebuild with the same address leaves the link alone**, so browsers are not told the app changed.
- **TrueVision** builds it at boot from its own address, which always carries the code, folder and year.

## 4. Where It Runs

| Place | The project app |
|---|---|
| The live site, and any other host, `*.localhost` included (the TrueVision MCP's web build) | On |
| `localhost`, `127.0.0.1`, `0.0.0.0`, `file:` | Off: no manifest, no install row, no worker |
| Inside a frame (the Studio) | Off |
| `?pwa-test=on`, or localStorage `ProjectVision__Pwa__TestSwitch` set to `on` | On anywhere, for testing |

The rule has one home, `isInstallAllowedHere()` in the project app module; `ProjectVision__Pwa__Url__Constructor__.js`
asks it.

## 5. The Offer

- **The hub's "Install this app" button** shows below the cards wherever an install is possible. A click always gets a
  card: it skips the snooze, and a Chromium browser with no captured install event gets the manual steps.
- **The install offer comes before the invoice reminder.** Adam, 05-Dec-2026: "Do the install app first, and then,
  if it's cleared, bring the invoice reminder up. Otherwise, it just feels a bit aggressive". The two never stack:
  1. the hub's ready event, `pv-hub-ready`, sent once the cards are on screen and the invoice check has run
     (`document.body.dataset.pvHubReady` catches a controller that arms late);
  2. half a second, then the card (since v0.5.9; Chromium's shows the moment its install event arrives, checked every
     half second). The pre-due reminder (`#pvInvoiceToast`) waits for it, through the
     controller's `whenOfferDone()`;
  3. the reminder shows once the card is cleared (Got It, Not Now, the close button, Escape, an install), or at once
     when no card is coming: installed, snoozed, no automatic route on that browser, installs off on this PC, or no card
     on screen 10 seconds after the hub is ready (Chromium with no install event yet). The controller sends
     `pv-install-offer-done` and sets `document.body.dataset.pvInstallOfferDone` to the reason;
  4. if the reminder is open after all, the card waits until it closes (up to 3 minutes);
  Every automatic card is a modal over a dimmed, blurred hub (since v0.5.8; Chromium had a bottom bar), so the app
  cards cannot be clicked round it. Clicking the backdrop counts as Not Now.
  5. the overdue notice (`#pvInvoiceOverdue`) never waits, because it restricts the project, and the offer gives up for
     the visit while it is up.
- **Snooze, per project and per platform:** on the live site "Got It" or "Not Now" quiets it for that page load only;
  on this PC's servers for a week (`ProjectVision__Pwa__ResetInstallPrompt()` clears it). An install ends the offer for
  that project for good.

## 6. Platforms

| Platform | What the client sees | Handler |
|---|---|---|
| Windows, macOS, Linux and ChromeOS: Chrome, Edge, Opera | The install card over the dimmed hub; Install hands over to the browser's dialog | `Chromium` |
| Android: Chrome, Edge, Samsung Internet | The install card over the dimmed hub; Install hands over to the browser's dialog | `Chromium` |
| iPhone and iPad Safari | Share, then Add to Home Screen | `IosSafari` |
| iPhone and iPad Chrome, Edge, Firefox (iOS 16.4 on) | Their own Share menu, with Copy Link and Safari as the fallback | `IosNonSafari` |
| macOS Safari 17 on (Sonoma) | File, then Add to Dock | `MacSafari` |
| Firefox on Android | The browser menu, then Install | `GenericManual` |
| Firefox on a desktop | Cannot install: pointed at Chrome or Edge, or Safari on a Mac; no automatic offer | `GenericManual` |
| Already installed | No offer; the install row hides | `InstalledStandalone` |

An iPad asking for the desktop site sends a Mac user agent; with touch, it still counts as an iPad (Safari) or an iOS
browser (Chrome, Edge, Firefox). `ProjectVision__Pwa__PlatformDetector__.js` and TrueVision's copy match line for line.

## 7. The Service Worker

- `ProjectVision__Pwa__ServiceWorker__.js`, at the hub's root, scope the hub's folder. Chromium's one-tap install wants a
  worker covering the start address, so the hub registers it, and so does TrueVision.
- **Network first, and it caches nothing:** a cached hub could show a client yesterday's invoice. Page loads go to the
  network (navigation preload where there is one); with no connection the worker answers with a small branded offline
  page. Everything else is left to the browser. It takes over at once.
- Change `PV_SW_VERSION_TOKEN` with any edit to the file. The registrars ask for `updateViaCache: 'none'`.

## 8. The Project Hub Button

The installed app has no browser back button (none at all on an iPhone or iPad), so every app the hub opens carries
one script tag that adds a small "Project Hub" button:

```html
<script src="../05__ProjectVision__CoreAppCode/02__Src__AppModules/62__Feature__AppInstallability/ProjectVision__ProjectApp__HubButton__.js?v=0.5.7"
        data-hub-button-position="bottom-left"></script>
```

| Attribute | Means |
|---|---|
| `data-hub-button-position` | `top-left`, `top-right`, `bottom-left` (the default) or `bottom-right` |
| `data-hub-button-offset-x`, `data-hub-button-offset-y` | Extra pixels in from the side, and from the top or bottom |
| `data-hub-button-layer` | Its z-index. Default 1500: above an app's header and side bars, under its dialogs |

- It shows only with a project code in the address, inside the installed app, and never in a frame. `?hub-button=on`
  shows it in a browser tab, for testing. Icon only on a phone; never printed.
- It loads the project app module and `04__Style__AppStylesheets/StyleSheet__HubButton__.css` itself, all same origin,
  and sets its offsets and layer through the CSSOM, so IdeaVision's strict content security policy allows it.
- Bump the `?v=` on every tag when the button changes.

| App | Where |
|---|---|
| TrueVision | Bottom left, clear of the scene strip |
| Project Admin | Bottom right |
| PlanVision | Bottom right, 40 px up and on layer 12001, above its footer bar (12000) |
| IdeaVision | Top left, under its 52 px header. Written by IdeaSpace's sync script (`Ids__BuildUtil__SyncIdeaVisionViewer__.py`): never edit `40__IdeaVision__CoreAppCode/index.html` by hand |

## 9. Testing

- On this PC: `index.html?project=JW02&pwa-test=on` on any local server. The TrueVision MCP opens the web build with
  `tv3d_open {app: "hub", env: "sandbox_web"}`, where the project app is on without the switch. That browser hides
  install cards with a stylesheet of its own and blocks every service worker, by design.
- `node --check` every changed script; both platform detectors can be run in Node against user agents.
- A real install, the worker registering and the one-tap install need real devices: section 10.

## 10. After a Push: the Device Checklist

Open a client link such as `https://www.noble-architecture.com/na-apps/05__ProjectVision__CoreAppCode/index.html?project=JW02`.

1. **Windows, Chrome or Edge:** the install icon in the address bar, or the hub's "Install this app" button. Install;
   the app opens on the hub in its own window, named "Juggles Joint - Project Vision". Open TrueVision from a card: it
   stays in the window, with the Project Hub button bottom left. The Start menu has the icon.
2. **Mac, Chrome:** as Windows; the app opens in its own window and can be kept in the Dock.
3. **Mac, Safari (Sonoma on):** the card says File, then Add to Dock. Add it; it opens on the hub.
4. **iPhone, Safari:** the card after a few seconds. Share, Add to Home Screen; the icon reads "Juggles". It opens full
   screen on the hub; each app opens inside it with the Project Hub button.
5. **iPhone, Chrome:** the card names Chrome's Share in the address bar. Add to Home Screen from there.
6. **iPad, Safari:** as the iPhone; check the hub button clears each app's own controls.
7. **Android, Chrome, and Samsung Internet:** the install card or the hub's button. Install; check the app
   drawer and that each app opens inside it.
8. **TrueVision first:** open a project's TrueVision link and install from its offer. It must be the same app (the
   same name, opening on the hub): on the hub, Chrome's address bar then offers to open it, not to install another.
9. **An icon installed before 05-Dec-2026** from TrueVision still opens the model.

## 11. Files

| File | Does |
|---|---|
| `ProjectVision__Pwa__ProjectApp__.js` | The identity, the manifest, the hub's address and the run policy: the one home of each |
| `ProjectVision__Pwa__Url__Constructor__.js` | The hub's paths, icons and worker; asks the project app module where installs are allowed |
| `ProjectVision__Pwa__ProjectContext__.js` | The project the hub is showing, filled in from the master index |
| `ProjectVision__Pwa__Manifest__Builder__.js` | Injects the manifest and the Home Screen tags once the folder is known |
| `ProjectVision__Pwa__Manifest__Fallback__.webmanifest` | A static fallback, never linked from a page |
| `ProjectVision__Pwa__PlatformDetector__.js` | Which platform and browser (section 6) |
| `ProjectVision__Pwa__SessionState__.js` | Snooze and installed state, per project and platform |
| `ProjectVision__Pwa__PromptUi__.js` | The install card |
| `ProjectVision__Pwa__Handler__*__.js` | One per row of section 6 |
| `ProjectVision__Pwa__InstallController__.js` | Picks the handler, times the offer, runs the install button |
| `ProjectVision__Pwa__ServiceWorker__Registrar__.js` | Registers the hub's worker |
| `../../ProjectVision__Pwa__ServiceWorker__.js` | The worker (section 7) |
| `ProjectVision__ProjectApp__HubButton__.js` | The Project Hub button (section 8) |
| `../../04__Style__AppStylesheets/StyleSheet__PwaInstallability__.css`, `StyleSheet__HubButton__.css` | Their styles |
| `../../install-app/index.html`, `../../install-guide.html` | Illustrated device-by-device install guide (Windows 11/10, iPhone, iPad Pro, Android phone/tablet, Mac Safari and Chrome/Edge), linked from the hub's install row and from both ProjectVision and TrueVision install prompts (`buildInstallHelpUrl`) |
| `../../95__AppMacro__DevTools/50__Help__InstallSnippets/HelpSnippets__Studio__.html`, `HelpSnippets__Capture__.py` | Studio page and Playwright WebP capture script for the 25 annotated device diagrams in `install-app/Help__Snippets/` |
