# Flower Power

Procedurally coded flowers — every petal, seed spiral and stem is drawn with the Canvas 2D API, no images.

**Features**
- 5 flowers — Rose, Tulip, Sunflower, Daisy, Lily — plus a mixed Bouquet, each with 4 colour presets
- Bunched bouquet with real stem physics: drag flowers, tap one to shake its petals loose, tap the air for a gust, brush through with the mouse
- Adjustable stem count and breeze
- Export for wallpapers: PNG (phone / 4K desktop / square / this screen), seamless looping GIF, and looping video (MP4/WebM) for live wallpapers
- Works on mobile (touch, safe areas, native share sheet to save to Photos)

**Stack**: plain HTML/CSS/ES modules, no build step. GIF encoding via [gifenc](https://github.com/mattdesl/gifenc) (MIT, vendored).

## Run locally
```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

## Deploy
Import the repo in Vercel — framework preset **Other**, no build command, output directory `.`.
