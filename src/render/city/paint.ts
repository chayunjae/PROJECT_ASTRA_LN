// Small pixel brushes and original shop lettering. Every stroke snaps to the texel grid.
export type RGB = number

const colors = new Map<RGB, string>()

function css(color: RGB) {
  let value = colors.get(color)
  if (value === undefined) {
    value = '#' + color.toString(16).padStart(6, '0')
    colors.set(color, value)
  }
  return value
}

export function stream(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Five columns per glyph, least significant bit at the top.
const caps: Record<string, string> = {
  A: '7e0909097e', B: '7f49494936', C: '3e41414122', D: '7f4141221c', E: '7f49494941',
  F: '7f09090901', G: '3e41495132', H: '7f0808087f', I: '41417f4141', J: '2040413f01',
  K: '7f08142241', L: '7f40404040', M: '7f020c027f', N: '7f0408107f', O: '3e4141413e',
  P: '7f09090906', Q: '3e4151215e', R: '7f09192946', S: '2649494932', T: '01017f0101',
  U: '3f4040403f', V: '0f3040300f', W: '7f2018207f', X: '6314081463', Y: '0304780403',
  Z: '6151494543', '0': '3e4549513e', '1': '00427f4000', '2': '6251494946', '3': '2241494936',
  '4': '1814127f10', '5': '2745454539', '6': '3e49494932', '7': '0161190503', '8': '3649494936',
  '9': '264949493e', '+': '08083e0808', '-': '0808080808', '/': '6010080403', ' ': '0000000000',
  '.': '0000606000', ':': '0000360000',
}

// Pairs of hexadecimal coordinates in the sign painter's 13×13 grid.
const signs: Record<string, string> = {
  해: '2040 0262 145465685919080514 808c 86c6 c0cc',
  마: '01616a0a01 909c 95c5',
  트: '11b1 1519b9 15b5 1115 0ccc',
  진: '0060 30321506 3266 9098 191cbc',
  료: '10b0b31316b6 484b 888b 0bcb',
  소: '60622407 6294c7 686b 0bcb',
  정: '0060 30321506 3266 63a3 a0a6 3888a9ab8c3c1b1938',
  비: '010a6a61 0565 b0bc',
  파: '0171 0a7a 212a 515a 909c 95c5',
  출: '406080 12b2 6263a5 6325 07c7 6768 1919a9ab1b1cac',
  동: '10b0 1014b4 6466 06c6 3888a9ab8c3c1b1938',
  주: '10b0 60633506 6395c6 08c8 686c',
  택: '0060 000666 0363 8087 83c3 c0c7 19a9ac',
  묵: '10b0b41410 06c6 6668 19a9ac',
  항: '2040 0262 145465665717060514 9098 94c4 3888a9ab8c3c1b1938',
  창: '2040 1262 323305 3366 9097 93c3 3888a9ab8c3c1b1938',
  고: '11b1b9 565b 0bcb',
  약: '105061655616050110 9097 92c2 95c5 19a9ac',
  국: '10b0b4 06c6 6668 19a9ac',
  문: '10b0b41410 06c6 6669 191cbc',
  구: '11b1b6 08c8 686c',
  선: '30311506 3166 7393 9098 191cbc',
  서: '3034150a 346a 75b5 b0bc',
  호: '4080 12b2 3484a5a68737161534 696b 0bcb',
  수: '60622406 6294c6 08c8 686c',
  원: '105061635414030110 0666 3638 7898 9099 191cbc',
  길: '006066 9097 18a8aa1a1cac',
  물: '10b0b41410 06c6 6668 19a9aa1a1cac',
  류: '10b0b31316b6 08c8 484c 888c',
  백: '00066660 0363 8087 83c3 c0c7 19a9ac',
  야: '215162685919080221 909c 93c3 97c7',
  역: '105061655616050110 72a2 75a5 a0a7 19a9ac',
  시: '3034150a 346a b0bc',
  안: '105061655616050110 9098 94c4 191cbc',
  전: '0060 30321506 3266 6393 9098 191cbc',
  차: '2141 0373 3335270a 357a 909c 95c5',
}

export class Paint {
  readonly canvas = document.createElement('canvas')
  readonly ctx: CanvasRenderingContext2D
  readonly rand: () => number

  constructor(readonly width: number, readonly height: number, seed = 0, alpha = false) {
    this.canvas.width = width
    this.canvas.height = height
    this.ctx = this.canvas.getContext('2d', { alpha })!
    this.ctx.imageSmoothingEnabled = false
    this.rand = stream(seed)
  }

  fill(color: RGB) {
    this.rect(0, 0, this.width, this.height, color)
  }

  rect(x: number, y: number, w: number, h: number, color: RGB, opacity = 1) {
    this.ctx.globalAlpha = opacity
    this.ctx.fillStyle = css(color)
    this.ctx.fillRect(Math.floor(x), Math.floor(y), Math.round(w), Math.round(h))
  }

  line(x: number, y: number, tx: number, ty: number, color: RGB, width = 1, opacity = 1) {
    const count = Math.max(1, Math.ceil(Math.max(Math.abs(tx - x), Math.abs(ty - y))))
    for (let i = 0; i <= count; i++) {
      this.rect(x + (tx - x) * i / count, y + (ty - y) * i / count, width, width, color, opacity)
    }
  }

  pixels(n: number, color: RGB, opacity: number, maxWidth = 2, maxHeight = 1) {
    for (let i = 0; i < n; i++) {
      this.rect(this.rand() * this.width, this.rand() * this.height,
        1 + this.rand() * (maxWidth - 1), 1 + this.rand() * (maxHeight - 1), color, opacity * this.rand())
    }
  }

  label(text: string, center: number, top: number, color: RGB, scale = 1, spacing = 1, weight = 1) {
    const glyphs = Array.from(text)
    const width = glyphs.reduce((sum, ch) => sum + (signs[ch] ? 13 : 5) * scale + spacing, -spacing)
    let x = Math.round(center - width / 2)
    for (const ch of glyphs) {
      if (signs[ch]) {
        for (const stroke of signs[ch].split(' ')) {
          let px = x + parseInt(stroke[0], 16) * scale
          let py = top + parseInt(stroke[1], 16) * scale
          for (let i = 2; i < stroke.length; i += 2) {
            const nx = x + parseInt(stroke[i], 16) * scale
            const ny = top + parseInt(stroke[i + 1], 16) * scale
            this.line(px, py, nx, ny, color, weight)
            px = nx
            py = ny
          }
        }
        x += 13 * scale + spacing
      } else {
        const columns = caps[ch]
        if (!columns) throw new Error('Missing shop glyph for ' + ch)
        for (let i = 0; i < 5; i++) {
          const value = parseInt(columns.slice(i * 2, i * 2 + 2), 16)
          for (let y = 0; y < 7; y++) {
            if (value & (1 << y)) this.rect(x + i * scale, top + y * scale, scale, scale, color)
          }
        }
        x += 5 * scale + spacing
      }
    }
  }
}
