# Ivuia KeyOverlay

A simple and fully customizable overlay for tosu.<br>

<img src="img/img1.png" width="250">

### Find tosu here: https://github.com/tosuapp/tosu

## Use Case

|                 |                     |
| --------------- | ------------------- |
| For             | ingame, obs-overlay |
| Compatible with | tosu                |
| Size            | ANY x ANY           |

## Customizable!

Pretty much _everything_ can be changed in the overlay's settings tab in tosu: key style, press animation, every color, key spacing, trail speed, fade, opacity and direction (left, right, or up/down with the keys side by side, mania style), name, counter and per-key BPM. The overlay adapts to the size of its box, so just resize it in the in-game editor or in OBS. For fine-tuning, edit `styles/custom.css`.

<img src="img/img2.png" width="600"><br>
<img src="img/img3.png" width="600">

## Credits

- [tosu](https://github.com/tosuapp/tosu): `js/socket.js` (WebSocketManager), the same file used by the other tosu overlays.
- [Odometer](https://github.com/HubSpot/odometer) by HubSpot (MIT): number animation (`js/odometr.js`, `css/odometr.css`), taken from KeyOverlay by HosizoraN.
- [KeyOverlay by HosizoraN](https://github.com/HosizoraN): counter above the key name, per-key BPM and the number animation.
- [KeyOverlay by cyperdark](https://github.com/cyperdark) and [BTMC Key Overlay by L1te](https://github.com/L1teD): reference for the trail and key layout.
- Fonts: [Nunito](https://github.com/googlefonts/nunito) and [Baloo 2](https://github.com/EkType/Baloo2), both under the SIL Open Font License.

## License

[MIT](LICENSE). Third-party files (tosu, Odometer and the fonts) keep their own licenses, listed in the [LICENSE](LICENSE) file.
