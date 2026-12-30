// Distinct isometric glyphs for the four live data regions.
const palettes = {
  storage: ['#eee1ff', '#b38bff', '#8051e9', '#402294', '#25154e'],
  memory: ['#d5fff2', '#66f1cd', '#22be9e', '#067567', '#073a3b'],
  calldata: ['#e0f5ff', '#85cfff', '#458de8', '#1a4fba', '#112c62'],
  stack: ['#fff2cd', '#ffc674', '#ec9036', '#a34b18', '#552510'],
}
const cylinder = (cy) => `
<path d="M13 ${cy}v11.2c0 7 12.1 12.7 27 12.7S67  ${cy + 18.2} 67 ${cy + 11.2}V${cy}Z" fill="url(#side)" stroke="var(--c2)" stroke-width="1.2"/>
<path d="M13 ${cy + 10}c0 7 12.1 12.7 27 12.7s27-5.7 27-12.7" fill="none" stroke="var(--c1)" opacity=".5"/>
<ellipse cx="40" cy="${cy}" rx="27" ry="12.6" fill="url(#top)" stroke="var(--c0)" stroke-width="1.1"/>
<path d="M17 ${cy + 7} Q 22 ${cy + 13} 36 ${cy + 13}" fill="none" stroke="white" stroke-width="1.3" opacity=".6"/>
<circle cx="57" cy="${cy + 14}" r="1.65" fill="var(--c0)"/>`
const slab = (y, w = 32, h = 17, d = 6) => `<g transform="translate(40 ${y})">
<path d="M-${w} 0v${d} L0 ${h + d} ${w} ${d}V0Z" stroke="var(--c2)" stroke-linejoin="round" fill="url(#edge)"/>
<path d="M0 ${h}v${d}l${w} -${h}V0Z" fill="var(--c3)" opacity=".85"/>
<path d="M0 ${-h} ${w} 0 0 ${h} -${w} 0Z" fill="url(#top)" stroke-linejoin="round" stroke="var(--c0)" stroke-width="1.2"/>
<path d="M-${w} 0 0 ${h} ${w} 0 M0 ${h}v${d}" stroke="var(--c0)" fill="none" opacity=".6"/>
</g>`
const pins = Array.from(
  { length: 5 },
  (_, i) =>
    `<g transform="translate(${i * 5.7} ${i * 3.16})"><path d="m14 45-7 4v4l3 1.5 7-4V47" fill="url(#edge)" stroke="var(--c2)" stroke-width=".5"/><path d="m14 45-7 4 3 1.5 7-4Z" fill="var(--c0)"/></g>`,
).join('')
const page = (y) =>
  `<g transform="translate(0 ${y})"><path d="M11 41 43 20 68 34v4L37 58 11 45Z" fill="url(#edge)" stroke="var(--c2)"/><path d="M11 41 43 20 68 34 37 54Z" fill="url(#top)" stroke="var(--c0)" stroke-width="1.15" stroke-linejoin="round"/></g>`
const shapes = {
  storage:
    cylinder(45) +
    cylinder(31) +
    cylinder(17) +
    '<ellipse cx="40" cy="17" rx="22" ry="9.2" fill="none" stroke="var(--c0)" opacity=".45"/>',
  memory: `<g transform="translate(0 -1)">${pins}<g transform="translate(80) scale(-1 1)">${pins}</g><g transform="translate(0 78) scale(1 -1)">${pins}<g transform="translate(80) scale(-1 1)">${pins}</g></g>${slab(35, 32, 18, 10)}<path d="M14 35 40 20 66 35 40 50Z" fill="#03473f" opacity=".71"/>${slab(29, 19, 11, 6)}<path d="m29 29 11-6 11 6-11 6Z" fill="none" stroke="#d5fff2" opacity=".67"/><path d="M22 38l7 4m23-15 6 3m-20 16 3 2m11-7 6-3" fill="none" stroke="var(--c1)" stroke-width="1.4"/></g>`,
  calldata: `<g transform="translate(-3 -2) scale(1.08)">${page(9)}${page(1)}${page(-7)}
 <path d="M11 26v4l26 13 31-20v-4Z" fill="url(#edge)" stroke="var(--c2)"/>
 <path d="M11 26 43 5l17 9 8 9-31 20Z" fill="url(#top)" stroke="var(--c0)" stroke-linejoin="round" stroke-width="1.15"/>
 <path d="m60 14-6 5 14 4Z" fill="var(--c0)" stroke="var(--c1)"/>
 <path d="m10 26 27 14 30-19" fill="none" stroke="var(--c0)" stroke-linejoin="round"/>
 <path d="m38 15 10 5m-15-1 16 8m-22-4 16 8m-20-4 10 5" fill="none" stroke="var(--c3)" stroke-width="2" stroke-linecap="round"/></g>`,
  stack:
    slab(49, 29, 15, 6) +
    slab(35, 29, 15, 6) +
    slab(21, 29, 15, 6) +
    '<path d="m20 21 20-10 20 10-20 10Z" fill="none" stroke="#fff2cd" opacity=".6"/>',
}
// Each gradient lists palette indexes from its first stop to its last.
const gradients = [
  { id: 'top', y2: '78%', stops: [0, 1, 2] },
  { id: 'side', y2: '0%', stops: [3, 2, 1, 2, 3, 4] },
  { id: 'edge', y2: '0%', stops: [3, 2, 1, 2, 3] },
]

function gradientSvg({ id, y2, stops }, palette) {
  const stopTags = stops.map((color, index) => {
    const offset = (index * 100) / (stops.length - 1)
    return `<stop offset="${offset}%" stop-color="${palette[color]}"/>`
  })
  return `<linearGradient id="${id}" x1="0%" x2="100%" y1="0%" y2="${y2}">${stopTags.join('')}</linearGradient>`
}

/** Render a location's icon as an image, so gradient ids cannot clash between copies. */
export function art(location) {
  const palette = palettes[location]
  const defs = gradients.map((gradient) => gradientSvg(gradient, palette)).join('')
  const shape = shapes[location].replace(/var\(--c(\d)\)/g, (_, index) => palette[index])
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 76"><defs>${defs}</defs>${shape}</svg>`
  return `<img class="object" alt="" src="data:image/svg+xml,${encodeURIComponent(svg)}">`
}
