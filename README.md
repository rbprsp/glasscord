# Glasscord

Dark and light iOS-style glass theme for Discord, made for [Vencord](https://github.com/Vendicated/Vencord).

![Server channel](screenshots/chat.png)

| | |
|---|---|
| ![Message menu](screenshots/menu.png) | ![Friends page](screenshots/friends.png) |
| ![Pink light on the glass edges](screenshots/light.png) | ![Plugin settings](screenshots/settings.png) |

## Theme

Put `glasscord.theme.css` in Vencord's themes folder and turn it on in Settings > Themes.

For automatic updates, use `glasscord.online.theme.css` instead. It loads the latest theme from GitHub. Turn on only one of the two.

## Plugin

GlassifyTweaks is optional. It adds custom backgrounds, switching animations and more glass effects. You need Vencord [built from source](https://docs.vencord.dev/installing/).

Copy `plugin/glassifyTweaks` to `src/userplugins/`, run `pnpm build`, restart Discord and turn it on in Settings > Plugins.

## Heart

A heart in the title bar for two people, shown while both are online. Click it and the glass lights up pink for both.

1. Fill in `relay/.env.example` with both Discord IDs and a key for each person, made with `openssl rand -hex 24`. Save it as `relay/.env` and run `docker compose up -d` in `relay/` on a server. Put HTTPS in front of port 3069.
2. Add both Discord IDs and the relay's `wss://` address to `config.ts` in the plugin, then rebuild.
3. Each person enters their own key in the plugin settings.

## Credits

Made by relony. [GPL-3.0](LICENSE), except the wallpaper.
