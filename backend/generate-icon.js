import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Base64 encoded 32x32 transparent purple circle PNG
const base64Data = 'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAACXBIWXMAAAsTAAALEwEAmpwYAAACR0lEQVRYw+2XS0hUURjHf+fceccZfEzNhElWESUtpEWtqLAFaVGLtIjalYu2rYtWrdtWEbVp26KFiFYRtYgWBUlRCEZp5eSjM3PvPTf3tLjTjM44o5OHbga+y+Gc7/z/7zvnfOc7wnK4X7hfuF8UfN/X11dqa2urGhoaCgCJiIgg1nAcx6kURaFUVZWXy+X6xMXFRZfL5VL7+/tLcRyHMv+F5xUu1gBojDEopSClxHEcXNeFlBJSSpx/YwzGGIwxF/6F11VVoaqqklJKKaWUlFLF/z+fzzchv6qq5PP5jM/nK5rL5Sjm8/mKK5WKklLK4/GompoaRVVVKV0qFSwuLpYYY9AYgzEGpRTD4+PjlXh5eRmA9fV1dnd32dvbY2dnh+3tbba3t9ne3mZtbQ2A9fV1/cE0Tf0BYwzT09NVmJ6erpp2d3fZ2dmptHw+3/jFm1dVVcVoNMrMzEylFY1GGY1GFR8fH53P50sArK2tsba2Vmq5XC69uLjIzs4OR0dHFItFNjc3qa+vp7a2lpqaGmpra6mqqqKqql89PDykWq1SLpfZ39/n6OiIarXKcDjECw4ODigWi5/j5eVlAMbX1hgaGqK1tZXOzk46Ozs/x0NDQwwNDTExMVGFiYkJAEbX1hgcHKSpqYm2tjba2tpqa2trGBoaYnBwkImJiSoMDQ3xJ3v+GZ7/M/8Mzz+efzz+j+e/suef4fk/83/mzz/+MzwfDAb/vMHb29ufgG1lZcXa3t52pizL/gTY/H6/3+v1urKystLhcrne1tXVuQCqqqpcVVVVLn8C0/C/WlCjKxQAAAAASUVORK5CYII=';

try {
  const iconBuffer = Buffer.from(base64Data, 'base64');
  fs.writeFileSync(path.join(__dirname, 'tray.png'), iconBuffer);
  console.log('Tray icon tray.png generated successfully.');
} catch (err) {
  console.error('Failed to generate tray icon:', err);
}
