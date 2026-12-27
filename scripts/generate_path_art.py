"""Generate cinematic 800x600 SVG key art for the three path cards.

Matches hero-art.svg palette (ink / crimson / ember / bone) with gradients,
window patterns, wet-road reflections, film grain and vignette. No external assets.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "assets" / "img"

CAR = '''
<g id="{p}-car">
  <ellipse cx="330" cy="236" rx="300" ry="20" fill="#000" opacity=".65" filter="url(#{p}-blur-md)"/>
  <path d="M22 200 L32 152 C42 132 82 122 138 114 L204 54 C238 28 310 16 388 14 L520 24 C562 28 594 44 618 78 L664 116 C706 128 730 144 738 168 L740 204 Z" fill="url(#{p}-carbody)"/>
  <path d="M214 60 C246 34 310 24 386 22 L518 32 C558 36 584 50 606 78 L540 68 C468 52 312 48 250 68 Z" fill="url(#{p}-roof)"/>
  <path d="M50 160 C190 132 470 122 706 150" stroke="#f4efe6" stroke-opacity=".16" stroke-width="4" fill="none"/>
  <path d="M70 170 C220 146 500 138 724 162" stroke="#ff7a33" stroke-opacity=".24" stroke-width="3" fill="none"/>
  <path d="M250 60 C292 38 366 32 414 36 L426 96 L228 98 Z" fill="url(#{p}-glass)" stroke="#ffcf87" stroke-opacity=".28" stroke-width="2"/>
  <path d="M448 36 L524 42 C552 46 576 58 594 76 L448 96 Z" fill="url(#{p}-glass)" stroke="#ffcf87" stroke-opacity=".22" stroke-width="2"/>
  <path d="M436 96 L426 210 M224 98 L212 210" stroke="#000" stroke-opacity=".6" stroke-width="3"/>
  <rect x="470" y="120" width="46" height="10" rx="5" fill="#08070a" stroke="#f4efe6" stroke-opacity=".25"/>
  <rect x="690" y="140" width="52" height="46" rx="6" fill="#070608" stroke="#f4efe6" stroke-opacity=".2"/>
  <rect x="8" y="186" width="52" height="18" rx="8" fill="#8c8b90"/>
  <rect x="716" y="184" width="44" height="18" rx="8" fill="#a5a3a8"/>
  <rect x="26" y="146" width="58" height="13" rx="6" fill="#ff3131"/>
  <rect x="16" y="138" width="92" height="34" rx="14" fill="#ff3131" opacity=".4" filter="url(#{p}-blur-md)"/>
  <rect x="700" y="128" width="34" height="16" rx="7" fill="#fff3cf"/>
  <g>
    <circle cx="172" cy="208" r="60" fill="#040406"/><circle cx="172" cy="208" r="42" fill="#16131a" stroke="#f4efe6" stroke-opacity=".24" stroke-width="3"/><circle cx="172" cy="208" r="14" fill="#3b333c"/>
    <g stroke="#f4efe6" stroke-opacity=".32" stroke-width="4"><path d="M172 170 V246 M134 208 H210 M145 181 L199 235 M199 181 L145 235"/></g>
  </g>
  <g>
    <circle cx="604" cy="208" r="60" fill="#040406"/><circle cx="604" cy="208" r="42" fill="#16131a" stroke="#f4efe6" stroke-opacity=".24" stroke-width="3"/><circle cx="604" cy="208" r="14" fill="#3b333c"/>
    <g stroke="#f4efe6" stroke-opacity=".32" stroke-width="4"><path d="M604 170 V246 M566 208 H642 M577 181 L631 235 M631 181 L577 235"/></g>
  </g>
</g>'''

PALM = '''
<g id="{p}-palm">
  <path d="M0 0 C-70 -58 -170 -74 -236 -38 C-160 -52 -78 -32 -12 14 Z"/>
  <path d="M0 0 C-44 -92 -134 -138 -220 -134 C-140 -106 -66 -52 -8 14 Z"/>
  <path d="M0 0 C-6 -102 36 -176 110 -206 C66 -150 32 -74 10 12 Z"/>
  <path d="M0 0 C74 -64 166 -80 244 -50 C166 -60 82 -30 14 14 Z"/>
  <path d="M0 0 C54 -32 112 -24 164 14 C112 -6 58 -2 8 20 Z"/>
  <path d="M0 0 C-30 18 -66 40 -108 48 C-70 26 -40 8 -10 -10 Z"/>
</g>'''

def defs(p, sky_stops, extra=""):
    return f'''
<defs>
  <linearGradient id="{p}-sky" x1="0" y1="0" x2="0" y2="1">{sky_stops}</linearGradient>
  <radialGradient id="{p}-sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff0c2"/><stop offset=".35" stop-color="#ffc36b"/><stop offset=".72" stop-color="#ff6a2e" stop-opacity=".85"/><stop offset="1" stop-color="#ff3b30" stop-opacity="0"/></radialGradient>
  <linearGradient id="{p}-road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1522"/><stop offset=".35" stop-color="#150d16"/><stop offset="1" stop-color="#050407"/></linearGradient>
  <linearGradient id="{p}-tower" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1830"/><stop offset="1" stop-color="#0e0a16"/></linearGradient>
  <linearGradient id="{p}-carbody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a444d"/><stop offset=".18" stop-color="#221e25"/><stop offset=".55" stop-color="#121016"/><stop offset="1" stop-color="#050507"/></linearGradient>
  <linearGradient id="{p}-glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b3550"/><stop offset=".5" stop-color="#1a1322"/><stop offset="1" stop-color="#090711"/></linearGradient>
  <linearGradient id="{p}-roof" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffb25c" stop-opacity=".05"/><stop offset=".45" stop-color="#ffd9a0" stop-opacity=".7"/><stop offset="1" stop-color="#ff7a33" stop-opacity=".1"/></linearGradient>
  <radialGradient id="{p}-lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe2ad" stop-opacity=".95"/><stop offset=".25" stop-color="#ffb25c" stop-opacity=".45"/><stop offset="1" stop-color="#ff7a33" stop-opacity="0"/></radialGradient>
  <radialGradient id="{p}-vig" cx=".5" cy=".46" r=".72"><stop offset=".52" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".74"/></radialGradient>
  <pattern id="{p}-win" width="26" height="36" patternUnits="userSpaceOnUse"><rect x="5" y="8" width="10" height="15" fill="#ffb35c" opacity=".55"/></pattern>
  <pattern id="{p}-win2" width="34" height="44" patternUnits="userSpaceOnUse"><rect x="7" y="10" width="12" height="18" fill="#ff8a3c" opacity=".34"/><rect x="23" y="10" width="6" height="18" fill="#ffe2ad" opacity=".2"/></pattern>
  <filter id="{p}-blur-lg" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18"/></filter>
  <filter id="{p}-blur-md" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
  <filter id="{p}-grain"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" stitchTiles="stitch" result="n"/><feColorMatrix in="n" type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".11"/></feComponentTransfer></filter>
  {extra}
  {PALM.format(p=p)}
  {CAR.format(p=p)}
</defs>'''

def finish(p):
    return f'<rect width="800" height="600" filter="url(#{p}-grain)" opacity=".85"/><rect width="800" height="600" fill="url(#{p}-vig)"/></svg>'

def civilian():
    p = "c"
    sky = '<stop offset="0" stop-color="#070611"/><stop offset=".35" stop-color="#1a0b26"/><stop offset=".6" stop-color="#541533"/><stop offset=".78" stop-color="#c12d2c"/><stop offset=".92" stop-color="#ff7a33"/><stop offset="1" stop-color="#ffb25c"/>'
    body = f'''
  <rect width="800" height="600" fill="url(#{p}-sky)"/>
  <circle cx="560" cy="330" r="260" fill="url(#{p}-sun)" opacity=".9"/><circle cx="560" cy="350" r="100" fill="#ffcf87" opacity=".92"/>
  <g fill="#24102f" opacity=".5" filter="url(#{p}-blur-lg)"><ellipse cx="180" cy="110" rx="260" ry="26"/><ellipse cx="620" cy="90" rx="220" ry="20"/></g>
  <g fill="#180f24" opacity=".92"><rect x="0" y="330" width="60" height="130"/><rect x="90" y="290" width="44" height="170"/><rect x="660" y="320" width="58" height="140"/><rect x="730" y="300" width="70" height="160"/></g>
  <g><rect x="28" y="240" width="90" height="220" fill="url(#{p}-tower)"/><rect x="36" y="250" width="74" height="200" fill="url(#{p}-win)"/>
  <rect x="150" y="190" width="78" height="270" fill="url(#{p}-tower)"/><rect x="158" y="200" width="62" height="250" fill="url(#{p}-win2)"/>
  <rect x="580" y="210" width="90" height="250" fill="url(#{p}-tower)"/><rect x="588" y="220" width="74" height="230" fill="url(#{p}-win)"/>
  <rect x="690" y="250" width="80" height="210" fill="url(#{p}-tower)"/><rect x="698" y="260" width="64" height="190" fill="url(#{p}-win2)"/>
  <rect x="238" y="170" width="16" height="140" rx="6" fill="#140b16"/><rect x="243" y="180" width="6" height="120" rx="3" fill="#ff3b30"/><rect x="228" y="160" width="36" height="160" rx="12" fill="#ff3b30" opacity=".3" filter="url(#{p}-blur-md)"/></g>
  <rect x="0" y="440" width="800" height="160" fill="url(#{p}-road)"/>
  <polygon points="330,440 470,440 620,600 180,600" fill="#24121c" opacity=".68"/>
  <g fill="#ffcf87" opacity=".55"><polygon points="392,462 402,462 412,492 386,492"/><polygon points="414,516 428,516 442,560 392,560"/></g>
  <ellipse cx="560" cy="520" rx="150" ry="14" fill="#ff8a3c" opacity=".22" filter="url(#{p}-blur-lg)"/>
  <g fill="#060509"><path d="M96 460 C108 360 102 260 78 180 L96 176 C122 260 128 360 122 460 Z"/><use href="#{p}-palm" transform="translate(88 178) scale(.9)"/></g>
  <g transform="translate(220 300) scale(.72)"><use href="#{p}-car"/></g>
  {finish(p)}'''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" role="img" aria-label="Muscle car on a neon boulevard at sunset">{defs(p, sky)}{body}'

def gang():
    p = "g"
    sky = '<stop offset="0" stop-color="#050508"/><stop offset=".6" stop-color="#120a10"/><stop offset="1" stop-color="#1c0f0c"/>'
    extra = '<radialGradient id="g-neon" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff8a3c" stop-opacity=".9"/><stop offset="1" stop-color="#ff3b30" stop-opacity="0"/></radialGradient>'
    slats = "".join(f'<rect x="120" y="{140+i*42}" width="560" height="6" fill="#000" opacity=".55"/>' for i in range(9))
    body = f'''
  <rect width="800" height="600" fill="url(#{p}-sky)"/>
  <rect x="60" y="90" width="680" height="360" fill="#0d0a0e" stroke="#2a2026" stroke-width="3"/>
  <rect x="120" y="120" width="560" height="300" fill="#171019"/>
  <g stroke="#ff8a3c" stroke-opacity=".18" stroke-width="2"><path d="M120 270 H680 M120 360 H680"/></g>{slats}
  <rect x="120" y="120" width="560" height="300" fill="url(#{p}-neon)" opacity=".35"/>
  <rect x="330" y="120" width="140" height="300" fill="#ff6a2e" opacity=".12" filter="url(#{p}-blur-md)"/>
  <g stroke="#050508" stroke-width="4"><path d="M400 0 V70"/><path d="M340 70 H460"/></g>
  <ellipse cx="400" cy="92" rx="90" ry="14" fill="#ffe2ad"/><circle cx="400" cy="92" r="120" fill="url(#{p}-lamp)" opacity=".8"/>
  <rect x="0" y="450" width="800" height="150" fill="#0a0809"/>
  <ellipse cx="400" cy="520" rx="300" ry="18" fill="#ff8a3c" opacity=".14" filter="url(#{p}-blur-lg)"/>
  <g fill="#050405"><rect x="40" y="400" width="90" height="60"/><rect x="660" y="410" width="100" height="50"/><rect x="690" y="370" width="60" height="40"/></g>
  <g transform="translate(90 250) scale(.82)"><use href="#{p}-car"/></g>
  <g stroke="#f4efe6" stroke-opacity=".14" stroke-width="3"><path d="M120 480 L680 480 M120 540 L680 540"/></g>
  {finish(p)}'''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" role="img" aria-label="Muscle car in a neon-lit garage at night">{defs(p, sky, extra)}{body}'

def leo():
    p = "l"
    sky = '<stop offset="0" stop-color="#04060c"/><stop offset=".55" stop-color="#0a1220"/><stop offset="1" stop-color="#101a26"/>'
    extra = '<linearGradient id="l-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3131" stop-opacity=".8"/><stop offset="1" stop-color="#ff3131" stop-opacity="0"/></linearGradient><linearGradient id="l-blue" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b82ff" stop-opacity=".8"/><stop offset="1" stop-color="#3b82ff" stop-opacity="0"/></linearGradient>'
    rain = "".join(f'<line x1="{40+i*52}" y1="0" x2="{24+i*52}" y2="600" stroke="#9db4d6" stroke-opacity=".10" stroke-width="1.5"/>' for i in range(16))
    body = f'''
  <rect width="800" height="600" fill="url(#{p}-sky)"/>
  <g fill="#0a101c"><rect x="0" y="200" width="110" height="200"/><rect x="130" y="150" width="80" height="250"/><rect x="590" y="170" width="90" height="230"/><rect x="700" y="210" width="100" height="190"/></g>
  <g><rect x="18" y="220" width="74" height="170" fill="url(#{p}-win)"/><rect x="140" y="165" width="64" height="225" fill="url(#{p}-win2)"/><rect x="600" y="185" width="74" height="205" fill="url(#{p}-win)"/><rect x="710" y="225" width="80" height="165" fill="url(#{p}-win2)"/></g>
  <rect x="0" y="400" width="800" height="200" fill="url(#{p}-road)"/>
  <polygon x="0" y="400" width="800" height="200" fill="url(#{p}-road)"/>
  <rect x="180" y="400" width="70" height="200" fill="url(#{p}-l-red)" opacity=".5" filter="url(#{p}-blur-md)"/>
  <rect x="520" y="400" width="70" height="200" fill="url(#{p}-l-blue)" opacity=".5" filter="url(#{p}-blur-md)"/>
  <g transform="translate(90 250) scale(.82)"><use href="#{p}-car"/></g>
  <g><rect x="330" y="318" width="140" height="18" rx="8" fill="#0a0a10"/><rect x="338" y="320" width="58" height="14" rx="6" fill="#ff3131"/><rect x="404" y="320" width="58" height="14" rx="6" fill="#3b82ff"/><ellipse cx="367" cy="336" rx="70" ry="10" fill="#ff3131" opacity=".35" filter="url(#{p}-blur-md)"/><ellipse cx="433" cy="336" rx="70" ry="10" fill="#3b82ff" opacity=".35" filter="url(#{p}-blur-md)"/></g>
  <g stroke="#050508" stroke-width="7"><path d="M120 400 V180 L160 168"/></g><circle cx="164" cy="168" r="46" fill="url(#{p}-lamp)" opacity=".6"/>
  {rain}
  {finish(p)}'''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" role="img" aria-label="Police cruiser with red and blue lights on a rainy night street">{defs(p, sky, extra)}{body}'

LOGO = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="Illicit Roleplay monogram">
  <rect width="96" height="96" rx="14" fill="#08080a"/>
  <rect x="4" y="4" width="88" height="88" rx="11" fill="none" stroke="#f4efe6" stroke-opacity=".35" stroke-width="2"/>
  <path d="M56 18 L34 78 L44 78 L66 18 Z" fill="#ff3b30"/>
  <rect x="62" y="18" width="7" height="60" rx="2" fill="#f4efe6"/>
  <rect x="27" y="18" width="7" height="60" rx="2" fill="#f4efe6" opacity=".85"/>
</svg>
'''

def main():
    IMG.mkdir(parents=True, exist_ok=True)
    (IMG / "art-civilian.svg").write_text(civilian(), encoding="utf-8")
    (IMG / "art-gang.svg").write_text(gang(), encoding="utf-8")
    (IMG / "art-leo.svg").write_text(leo(), encoding="utf-8")
    (IMG / "logo-mark.svg").write_text(LOGO, encoding="utf-8")
    print("wrote art-civilian.svg art-gang.svg art-leo.svg logo-mark.svg")

if __name__ == "__main__":
    main()
