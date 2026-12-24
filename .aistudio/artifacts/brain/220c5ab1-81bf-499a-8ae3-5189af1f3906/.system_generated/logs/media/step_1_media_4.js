(() => {
  "use strict";

  const form = document.getElementById("qrForm");
  const input = document.getElementById("qrText");
  const formatSelect = document.getElementById("qrFormat");
  const sizeSelect = document.getElementById("qrSize");
  const image = document.getElementById("qrImage");
  const emptyState = document.getElementById("emptyState");
  const errorMessage = document.getElementById("errorMessage");
  const downloadButton = document.getElementById("downloadButton");
  const downloadHelp = document.getElementById("downloadHelp");
  const previewDetails = document.getElementById("previewDetails");
  const previewTag = document.getElementById("previewTag");
  const charCount = document.getElementById("charCount");

  let currentUrl = "";
  let currentContent = "";

  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];

  // Draws the QR code inside the browser: nothing is sent anywhere.
  const buildQr = (content, format, size) => {
    const qr = qrcode(0, "M");
    qr.addData(content);
    qr.make();
    const count = qr.getModuleCount();
    const total = count + 8; // 4-module white border
    const cells = [];
    for (let r = 0; r < count; r++)
      for (let c = 0; c < count; c++)
        if (qr.isDark(r, c)) cells.push([c + 4, r + 4]);

    if (format === "svg") {
      const path = cells.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join("");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${total}v${total}H0z"/><path d="${path}"/></svg>`;
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    const cell = Math.floor(size / total);
    const offset = Math.floor((size - cell * total) / 2);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#000";
    cells.forEach(([x, y]) => ctx.fillRect(offset + x * cell, offset + y * cell, cell, cell));
    return canvas.toDataURL("image/png");
  };

  const setError = (message) => {
    errorMessage.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  };

  const updateCount = () => {
    charCount.textContent = `${input.value.length} / 2000`;
  };

  const resetPreview = () => {
    currentUrl = "";
    image.hidden = true;
    emptyState.hidden = false;
    previewDetails.hidden = true;
    downloadButton.disabled = true;
    downloadHelp.textContent = "Generate a QR code to enable download.";
    previewTag.textContent = "Preview";
  };

  input.addEventListener("input", () => {
    updateCount();
    if (errorMessage.textContent) setError("");
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const content = input.value.trim();
    if (!content) {
      setError("Please enter some text or a URL before generating a QR code.");
      input.focus();
      return;
    }
    if (content.length > 2000) {
      setError("Please keep your content under 2,000 characters.");
      return;
    }

    setError("");
    currentContent = content;
    const format = formatSelect.value;
    const size = sizeSelect.value;
    try {
      currentUrl = buildQr(content, format, Number(size));
    } catch {
      resetPreview();
      setError("This content is too long for one QR code. Please shorten it.");
      return;
    }
    image.src = currentUrl;
    image.hidden = false;
    emptyState.hidden = true;
    previewDetails.hidden = false;
    document.getElementById("detailFormat").textContent = format.toUpperCase();
    document.getElementById("detailSize").textContent = `${size} × ${size} px`;
    downloadButton.disabled = false;
    downloadHelp.textContent = "Your QR code is ready to save.";
    previewTag.textContent = "Generated";
  });

  downloadButton.addEventListener("click", () => {
    if (!currentUrl) return;
    const format = formatSelect.value;
    const link = document.createElement("a");
    link.href = currentUrl;
    link.download = `qr-code.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  });

  const refreshForOptionChange = () => {
    if (currentContent) form.requestSubmit();
  };
  formatSelect.addEventListener("change", refreshForOptionChange);
  sizeSelect.addEventListener("change", refreshForOptionChange);

  updateCount();
  resetPreview();
})();
