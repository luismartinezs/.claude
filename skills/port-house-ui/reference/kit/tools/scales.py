# Builds the primary (blue) and accent (cyan) tint scales in OKLCH. Anchors are exact:
# blue-600 = #2346FF (cobalt, the print under the glass), blue-950 = #00225A (the dark); cyan-300 = #59EDED (the light).
# usage: python3 scales.py            -> prints CSS custom properties and contrast notes
from oklch import oklch2hex, contrast
STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
BLUE = dict(L=[.972, .938, .878, .792, .682, .588, .515, .446, .382, .322, .271],
            C=[.018, .038, .075, .128, .195, .245, .271, .238, .192, .148, .108],
            H=[264, 264, 264.5, 265, 265.5, 266, 266.3, 265, 263, 261.5, 259.6], anchors={600: '#2346FF', 950: '#00225A'})
CYAN = dict(L=[.985, .962, .918, .868, .80, .72, .63, .54, .45, .37, .30],
            C=[.022, .045, .088, .124, .128, .12, .108, .094, .078, .062, .05],
            H=[195]*11, anchors={300: '#59EDED'})
def build(name, d):
    out = {}
    for i, st in enumerate(STEPS): out[st] = d['anchors'].get(st) or oklch2hex(d['L'][i], d['C'][i], d['H'][i])
    return out
if __name__ == '__main__':
    for name, d in (('blue', BLUE), ('cyan', CYAN)):
        sc = build(name, d)
        print('  ' + ' '.join(f'--h-{name}-{k}: {v};' for k, v in sc.items()))
        print('  /* ' + ', '.join(f'{k}: white {contrast(v, "#FFFFFF"):.1f} / dark {contrast(v, "#00225A"):.1f}' for k, v in sc.items()) + ' */')
