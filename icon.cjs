const sharp = require("sharp");
sharp(
  Buffer.from(
    '<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><rect width="256" height="256" rx="60" fill="#6652ee"/><path d="M54 176 Q47 58 110 68 T172 80 Q213 69 195 110 L98 198 Q57 222 54 176" fill="white"/><circle cx="98" cy="114" r="19" fill="#6652ee"/><circle cx="150" cy="101" r="13" fill="#ff906e"/></svg>',
  ),
)
  .png()
  .toBuffer()
  .then((b) => {
    let h = Buffer.alloc(22);
    h[2] = 1;
    h[4] = 1;
    h[10] = 1;
    h[12] = 32;
    h.writeUInt32LE(b.length, 14);
    h[18] = 22;
    require("fs").writeFileSync("paint.ico", Buffer.concat([h, b]));
  });
