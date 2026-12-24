# QR Studio — QR Code Generator

A clean, responsive QR code generator built with vanilla HTML, CSS and JavaScript. Create QR codes from text or URLs, preview the result, and download it as PNG or SVG in multiple sizes.

## Features

- Modern, responsive black, white and blue interface
- No framework or build step required
- Generate QR codes from text and URLs
- PNG and SVG output formats
- Multiple output sizes: 200, 300, 500, 800 and 1000 pixels
- Live preview and download action
- Input validation and accessible error messaging
- Automatically regenerates the preview when format or size changes

## Live Demo

After enabling GitHub Pages, your site will be available at:

`https://YOUR-USERNAME.github.io/YOUR-REPOSITORY/`

## Run locally

1. Download or clone this repository.
2. Open `index.html` in a modern browser.
3. Enter text or a URL and select **Generate QR code**.

No npm install, build command or server is required.

## Deploy on GitHub Pages

1. Create a new GitHub repository.
2. Upload the contents of this project to the repository root. Make sure `index.html`, `style.css`, `script.js` and `qrcode.js` are at the top level.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**.
5. Select the `main` branch and `/ (root)` folder, then click **Save**.
6. Wait for GitHub Pages to publish the site. Your URL will appear in the Pages section.

## QR generation

QR codes are created in the browser with the bundled `qrcode-generator` library (MIT, Kazuhiko Arase). No API or internet connection is needed to generate them.

## Project structure

```text
qr-code-generator/
├── index.html
├── style.css
├── script.js
├── qrcode.js
├── README.md
├── LICENSE
└── .gitignore
```

## Technologies

- HTML5
- CSS3
- Vanilla JavaScript
- qrcode-generator

## License

Distributed under the MIT License. See `LICENSE` for details.
