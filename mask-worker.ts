import { region } from "./engine";
self.onmessage = ({ data: { image, x, y, tolerance, global, gap } }) => {
  const mask = region(image, x, y, tolerance, global, gap);
  self.postMessage(mask, { transfer: [mask.buffer] });
};
