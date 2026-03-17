const QRCode = require("qrcode");

async function generateQR(uuid) {
  const imageBase64 = await QRCode.toDataURL(uuid, {
    width: 300,
    margin: 2,
    color: {
      dark: "#000000",
      light: "#FFFFFF",
    },
  });

  return {
    code: uuid,
    imageBase64,
  };
}

module.exports = { generateQR };
