# Glasscord

Dark and light iOS-style glass theme for [Vencord](https://github.com/Vendicated/Vencord).

![Server channel](screenshots/chat.png)

[More screenshots](screenshots) · [Changelog](CHANGELOG.md)

## Theme

Put one of these in Vencord's themes folder and turn it on in Settings > Themes:

- `glasscord.online.theme.css` updates itself from GitHub
- `glasscord.theme.css` does not

## Plugin

Optional. Adds custom backgrounds, switching animations and more glass effects.

With Vencord [built from source](https://docs.vencord.dev/installing/), copy `plugin/glassifyTweaks` to `src/userplugins/`, run `pnpm build` and restart Discord. Then turn on GlassifyTweaks in Settings > Plugins.

To update on Windows, double-click [`update.bat`](plugin/update.bat). It downloads the new version, rebuilds Vencord and restarts Discord. Your `config.ts` stays as it is.

## Heart

Optional, for two people. While both are online, a heart shows in the title bar. Click it and the glass lights up pink for both.

1. Copy `relay/.env.example` to `relay/.env` and fill in both Discord IDs and keys. Make each key with `openssl rand -hex 24`.
2. Run `docker compose up -d` in `relay/` on a server, with HTTPS in front of port 3069.
3. Add both Discord IDs and the relay's `wss://` address to `config.ts` in the plugin, then rebuild.
4. Each person enters their key in the plugin settings.

## License

[GPL-3.0](LICENSE), except the wallpaper.
