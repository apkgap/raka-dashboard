# RAKA product reference images

Checked 2026-12-10 (Asia/Bangkok). Every file here is a **catalog/model reference**
image, not a photo of a unit sold to a customer. The manifest keeps
`sold_unit_color: null` for every product, so nothing in this folder may be used
to infer the color or variant of a sold unit.

| Local file | Model | Source product page | Source image URL | What the image shows |
|---|---|---|---|---|
| `ipi-flash-75-pro.jpg` | IPI Flash 75 Pro | https://www.telling-me.com/m/showpro.asp?act=pro&id=102&lb=2&xh=31 | https://telling-me.com/sys_m/uploadimages/detail_1788949830.jpg | Gemini Tri-Chip version of the 75% keyboard; the page confirms `Flash 75 Pro` and `Colors : Silver / Black` |
| `atk-a9-ultimate-plus-magnetic-charging-black.jpg` | ATK A9 Ultimate+ (Magnetic Charging) | https://www.atk.store/products/atk-dragonfly-a9-ultimate-lightweight-wireless-mouse | https://cdn.shopify.com/s/files/1/0691/4942/5882/files/a8384f97591c5d1963009f74c1901915.jpg?v=1789888630 | Official image for variant `Ultimate+ (Magnetic Charging) / Black` (variant id 48638057414874) |
| `atk-n9-v2-ultimate-midnight-black.jpg` | ATK N9 V2 Ultimate | https://www.atk.store/products/atk-neptune-n9-v2-esports-gaming-wireless-headset/ | https://cdn.shopify.com/s/files/1/0691/4942/5882/files/ULTIMATE.jpg?v=1791771877 | Official image for variant `Ultimate / Midnight Black` (variant id 67524518576346) |
| `dglow-clear.png` | D-GLOW CLEAR | https://dglowgaming.com/product/clear%e6%be%88/ | https://dglowgaming.com/wp-content/uploads/2026/09/%E9%80%8F%E6%98%8E22-1280x960.png | Official CLEAR澈 catalog image; the page lists colors `black`, `blue`, `Lumi` and size `XL` |

## Evidence notes and corrections

- **ATK A9:** the supplied variant link
  `...?variant=47852235817178` resolves to `Mini+ / White`, not the magnetic
  charging model. The official product JSON lists the exact model option
  `Ultimate+ (Magnetic Charging)` with SKUs `12110117` (Black) and `12110118`
  (White), and variant ids `48638057414874` / `48638057447642`. Only those two
  colors are recorded.
- **IPI Flash 75 Pro:** the official IPI page
  (https://www.ipigame.net/en/products/flash75) calls the product
  `IPI FLASH Series - 75% Magnetic Switch Keyboard` and does not print `Pro`.
  The Telling-me page for the same product says `Flash 75 Pro` / `IPI Flash75
  Pro` and specifies `Gemini Tri-Chip`, `0.08ms`, and `0.001mm` RT, which matches
  the Gemini version on the official page. The RAKA catalog name keeps
  `Flash 75 Pro`; both sources agree on `Silver / Black`.
- **ATK N9 V2:** the official product is `ATK Neptune N9 V2 Wireless Gaming
  Headset`; `Ultimate` is the model option, with `Midnight Black` (SKU
  `14000058`) and `Daylight White` (SKU `14000057`). The manifest uses the RAKA
  name `N9 V2 Ultimate`.
- **D-GLOW CLEAR:** official SKU `DGMP12`, 490x420mm XL control cloth pad. The
  catalog page confirms Black, Blue, and Lumi as available colors. The reference
  image depicts one of those catalog finishes and is not evidence of the color
  of any sold unit.
- **No vendor SKUs were fabricated.** The SKUs in the manifest are RAKA-internal
  identifiers. Vendor variant SKUs are recorded only as source evidence above.