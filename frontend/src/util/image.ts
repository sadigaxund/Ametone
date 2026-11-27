/** Downscale an image file (longest side <= `max`) and re-encode as JPEG q 0.85 flattened onto black. */
export function resizeImageFile(file: File, max: number): Promise<{ dataUrl: string; base64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that image"));
    reader.onload = () => {
      const im = new Image();
      im.onerror = () => reject(new Error("Could not read that image"));
      im.onload = () => {
        const scale = Math.min(1, max / Math.max(im.width, im.height));
        const w = Math.round(im.width * scale);
        const h = Math.round(im.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not read that image"));
          return;
        }
        ctx.fillStyle = "#000"; // flatten transparency onto black (thumbnail.js)
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(im, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        resolve({ dataUrl, base64: dataUrl.split(",")[1] ?? "" });
      };
      im.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
