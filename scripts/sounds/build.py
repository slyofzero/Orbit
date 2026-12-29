"""Makes the ambient sounds in public/sounds/ (the library: lib/sounds.ts; how it plays: lib/ambient.ts).

    python scripts/sounds/build.py <folder with the source recordings> [id ...]

Needs numpy and ffmpeg. The recordings are not in the repo: where each comes from is `source` in lib/sounds.ts, and the
file name each is expected under is in RECORDED below. Sounds in MADE are drawn from noise and sine waves here, so they
need no source. Every file comes out equally loud on small speakers (`heard`). Its ends need not meet: the app fades them into each other. SONGS are
whole pieces of music: only their volume is changed, and silence at their ends cut.
"""
import concurrent.futures as cf
import os
import subprocess
import sys

import numpy as np

SR = 44100
SECONDS = 64
N = SR * SECONDS
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "sounds")


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(np.float64)


def band(x, lo=0.0, hi=1e9, slope=2):
    """Soft-edged band filter (Hz)."""
    f = np.fft.rfftfreq(x.shape[-1], 1 / SR)
    g = 1 / np.sqrt(1 + (f / hi) ** (2 * slope))
    if lo:
        g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * slope))
    return np.fft.irfft(np.fft.rfft(x) * g, x.shape[-1])


def slow(x, k):
    """k times slower and k times lower, like a tape."""
    t = np.arange(int(x.shape[1] * k) - int(k) - 1) / k
    return np.stack([np.interp(t, np.arange(x.shape[1]), c) for c in x])


def hall(x, rng, secs=3.0, wet=0.5, dark=3500):
    """A big soft room."""
    m = int(secs * SR)
    ir = band(rng.standard_normal((2, m)) * np.exp(-5 * np.arange(m) / m), 80, dark)
    ir /= np.sqrt((ir**2).sum(1, keepdims=True))
    n = x.shape[1] + m
    w = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:, : x.shape[1]]
    return (1 - wet) * x + wet * w


def grains(x, rng, n=N, size=1.6):
    """Any length out of a short, even recording: overlapping pieces from random places, other ones on each side."""
    g = int(min(size, x.shape[1] / SR * 0.6) * SR)
    hop, win = g // 4, np.hanning(g)
    out = np.zeros((2, n + 2 * g))
    for c in range(2):
        for at in range(0, n + g, hop):
            s = rng.integers(0, x.shape[1] - g)
            out[c, at : at + g] += win * x[c, s : s + g]
    return out[:, g : g + n]


def swell(rng, period, lo=0.0, n=N):
    """A slow random rise and fall from `lo` to 1, about `period` seconds a wave."""
    k = int(n / SR / period) + 4
    p = rng.random((2, k))
    t = np.arange(n) / SR / period
    i = t.astype(int)
    f = (1 - np.cos(np.pi * (t - i))) / 2
    return lo + (1 - lo) * (p[:, i] * (1 - f) + p[:, i + 1] * f)


def noise(rng, power, n=N, lo=20):
    """power 0 = white, 1 = pink, 2 = brown."""
    f = np.fft.rfftfreq(n, 1 / SR)
    x = np.fft.irfft(np.fft.rfft(rng.standard_normal((2, n))) * np.maximum(f, lo) ** (-power / 2), n)
    return x / x.std()


def tone(f, n=N, phase=0.0):
    return np.sin(2 * np.pi * f * np.arange(n) / SR + phase)


def heard(x):
    """How loud a laptop or phone plays it to an ear, in dB: the A curve, and little left below 250 Hz. A plain level says
    nothing here: a 60 Hz hum as strong as rain is silence on a laptop."""
    f = np.maximum(np.fft.rfftfreq(x.shape[1], 1 / SR), 1)
    a = 1.259 * (12194**2 * f**4 / ((f**2 + 20.6**2) * np.sqrt((f**2 + 107.7**2) * (f**2 + 737.9**2)) * (f**2 + 12194**2))) ** 2
    p = (np.abs(np.fft.rfft(x)) ** 2).mean(0) * 2 / x.shape[1] ** 2
    return 10 * np.log10((p * a / (1 + (250 / f) ** 6)).sum() + 1e-12)


def finish(x, loud=-31.0, most=-20.0, peak=0.7):
    """The same `heard` loudness for every sound, with stray peaks rounded off. `most` is the highest plain level (dB), so
    a deep one doesn't boom in good headphones."""
    x = band(x - x.mean(1, keepdims=True), 30)
    for _ in range(4):
        x = x * 10 ** (min(loud - heard(x), most - 10 * np.log10((x**2).mean())) / 20)
        x = peak * np.tanh(x / peak)
    return x


def even(x, secs=2.0, amount=0.7):
    """Brings loud and quiet stretches closer together."""
    m = int(secs * SR)
    k = np.hanning(m) / np.hanning(m).sum()
    n = x.shape[1] + m
    p = np.fft.irfft(np.fft.rfft((x**2).mean(0), n) * np.fft.rfft(k, n), n)[m // 2 : m // 2 + x.shape[1]]
    e = np.sqrt(np.maximum(p, 0)) + 1e-9
    return x * np.minimum((np.median(e) / e) ** amount, 8)


def cut(x, a, secs=SECONDS):
    return x[:, int(a * SR) : int((a + secs) * SR)]


def sun(x, r):
    """Its hum is too low for small speakers, so the same recording at 2 and 4 times the speed sings along above it."""
    x = even(x)
    low = x[:, SR * 4 : SR * 4 + N]
    two, four = (grains(slow(x, k), r, size=8) for k in (0.5, 0.25))
    mix = sum(a * y / y.std() for a, y in ((0.5, low), (1, two), (0.6, four)))
    return hall(band(mix, 60, 1400), r, 3, 0.4)


# recordings: id -> (source file, what is done to it)
RECORDED = {
    "saturn": ("saturn.wav", lambda x, r: hall(band(slow(even(x), 2), 60, 1400), r, 4, 0.55)[:, :N]),
    "jupiter": ("Cassini_RPWS_Jupiter_010104.ogg", lambda x, r: hall(band(slow(even(x), 1.5), 60, 1100), r, 3, 0.4)[:, :N]),
    "earth-chorus": ("2017_07_chorus.mp3", lambda x, r: hall(grains(band(slow(x, 3), 60, 1300), r, size=9), r, 5, 0.65)),
    "earth-hiss": ("2017_07_hiss.wav", lambda x, r: grains(band(x, 60, 1500), r) * swell(r, 9, 0.6)),
    "whistlers": ("2017_07_whistler.mp3", lambda x, r: hall(band(slow(even(x), 2.5), 60, 1300), r, 5, 0.65)[:, SR : SR + N]),
    "sun": ("sun_son.wav", lambda x, r: sun(x, r)),
    "light-rain": ("lightrain.wav", lambda x, r: band(even(cut(x, 8)), 60, 9000)),
    "stream": ("nri-StreamMUWO.mp3", lambda x, r: band(grains(x, r), 100, 6000)),
    "thunder": ("yell-Thunderandbirds140704.mp3", lambda x, r: even(cut(x, 20), amount=0.4)),
    "dawn-birds": ("yell-YELLDawnChorus.mp3", lambda x, r: band(even(x, amount=0.6), 250, 9000)),
    "frogs": ("yell-ChorusFrogs.mp3", lambda x, r: hall(band(x, 200, 5000), r, 1.2, 0.2)),
    "crickets": ("nri-Cricket.mp3", lambda x, r: band(cut(x, 5, 20), 1200, 6000, 4)),
    "geyser": ("yell-CastleGeyser.mp3", lambda x, r: band(even(cut(x, 20)), 50, 3500)),
    "mud-pots": ("yell-FountainPaintPot.mp3", lambda x, r: band(even(cut(x, 20), amount=0.5), 60, 4000)),
}


# whole songs, each in a file of its id (lofi-love.mp3)
SONGS = [
    "lofi-love", "lofi-2-hour-delay", "lofi-winter-blues", "lofi-fire-place", "lofi-spring-at-last",
    "lofi-april-showers",
    "lofi-lunch-break", "lofi-exhale", "lofi-bloom", "lofi-free-as-a-bird", "lofi-wanderlust",
    "lofi-lets-fly-away", "lofi-down-by-the-lake", "lofi-memory-lane", "lofi-cozy", "lofi-leap-of-faith",
    "lofi-daylight", "lofi-all-by-myself", "lofi-evergreen", "lofi-lost-world", "lofi-rest",
    "lofi-end-of-the-road", "lofi-serenity-now", "lofi-drift", "lofi-sunset-in-chicago", "lofi-scotch-and-soda",
]


def song(x):
    loud = np.flatnonzero(np.abs(x).max(0) > 0.002)
    return x[:, loud[0] : loud[-1] + 1]


# ---- made here ----
def deep_space(r):
    x = np.zeros((2, N))
    for f, a in [(55, 0.5), (110, 0.7), (164.8, 0.6), (220, 0.6), (329.6, 0.35), (440, 0.18)]:
        for c in range(2):
            for d in (-0.13, 0.11):
                x[c] += a * tone(f + d * (1 + c), phase=r.random() * 6.3)
    x *= swell(r, 11, 0.55)
    return x + 0.5 * band(noise(r, 1), 80, 700) * swell(r, 8, 0.4)


def nebula(r):
    chords = [[110, 164.8, 220, 277.2, 329.6], [98, 146.8, 220, 246.9, 293.7], [87.3, 130.8, 220, 261.6, 329.6], [98, 146.8, 196, 246.9, 329.6]]
    x = np.zeros((2, N))
    seg = N // 4
    w = int(seg * 1.7)
    env = np.sin(np.pi * np.arange(w) / w) ** 2
    for i, ch in enumerate(chords):
        at = (np.arange(w) + i * seg) % N  # the last chord runs on into the first
        for f in ch:
            for c in range(2):
                for d in (-0.35, 0.0, 0.35):
                    x[c, at] += env * (110 / f) ** 0.6 * tone(f + d, w, r.random() * 6.3)
    return hall(band(x, 60, 1500), r, 5, 0.6) + 0.35 * band(noise(r, 2), 100, 900) * swell(r, 10, 0.3)


def black_hole(r):
    x = np.zeros((2, N))
    for f, a in [(58.27, 0.5), (116.54, 0.8), (233.1, 0.8), (349.2, 0.35), (466.2, 0.25)]:  # B flats, the note of the Perseus black hole
        for d in (-0.09, 0.0, 0.09):
            x += a * np.stack([tone(f + d, phase=r.random() * 6.3), tone(f + d, phase=r.random() * 6.3)])
    return hall(x * swell(r, 6, 0.3), r, 5, 0.4, 1500) + 0.5 * band(noise(r, 1), 80, 500) * swell(r, 7, 0.3)


def starlight(r):
    x = np.zeros((2, N))
    scale = [440, 523.3, 587.3, 659.3, 784, 880, 1046.5]
    m = 5 * SR
    t = np.arange(m) / SR
    at = 0.6
    while at < SECONDS - 5.5:
        f, p, s = r.choice(scale), r.random() * 0.7 + 0.15, int(at * SR)
        note = np.minimum(t / 0.04, 1) * np.exp(-t * 1.1) * (np.sin(6.2832 * f * t) + 0.25 * np.sin(6.2832 * 2.001 * f * t) * np.exp(-t * 2))
        x[0, s : s + m] += (1 - p) * note
        x[1, s : s + m] += p * note
        at += r.uniform(1.6, 4.2)
    pad = sum(tone(f, phase=r.random() * 6) for f in (110, 164.8, 220.3))
    return hall(x, r, 6, 0.75, 2500) * 1.6 + 0.3 * pad * swell(r, 9, 0.6) + 0.05 * band(noise(r, 2), 80, 600)


def spaceship(r):
    x = band(noise(r, 2), 35, 260) * 1.3
    for f, a in [(48, 0.3), (96, 0.4), (192.1, 0.3), (288.3, 0.2), (384.2, 0.08)]:
        x += a * tone(f) * swell(r, 7, 0.8)
    return x + 0.5 * band(noise(r, 1), 250, 1500)


def mars_wind(r):
    x = band(noise(r, 1.6), 50, 420) * swell(r, 5, 0.25)
    return x + 0.5 * band(noise(r, 1), 180, 520, 3) * swell(r, 3.5, 0.0) ** 2


def solar_wind(r):
    n = noise(r, 1)
    return band(n, 150, 700) * swell(r, 9, 0.2) + 0.6 * band(n, 700, 2600) * swell(r, 7, 0.0) ** 2


def ocean(r):
    t = np.arange(N) / SR
    x = 0.35 * band(noise(r, 2), 50, 500)
    at = -4.0
    while at < SECONDS:
        rise, fall, a, pan = r.uniform(2.6, 3.8), r.uniform(4, 6), r.uniform(0.6, 1), r.uniform(0.35, 0.65)
        u = t - at
        e = np.where(u < 0, 0, np.where(u < rise, np.sin(np.pi / 2 * np.clip(u / rise, 0, 1)) ** 3, np.exp(-np.maximum(u - rise, 0) / fall * 2.6)))
        foam = np.clip((u - rise * 0.8) / 1.2, 0, 1) * np.exp(-np.maximum(u - rise, 0) / fall * 1.8)
        s = np.random.default_rng(int(r.integers(1 << 30)))
        x += a * np.array([[1 - pan], [pan]]) * 2 * (band(noise(s, 1), 80, 900) * e + 0.35 * band(noise(s, 0), 1200, 5000) * foam)
        at += r.uniform(6, 9)
    return x


def campfire(r):
    x = 0.55 * band(noise(r, 2), 50, 420) * swell(r, 1.2, 0.5) + 0.05 * band(noise(r, 0), 800, 4000) * swell(r, 0.8, 0.3)
    for _ in range(SECONDS * 9):
        m = int(r.uniform(0.002, 0.02) * SR)
        s, p, a = r.integers(0, N - 4 * m), r.random(), r.pareto(2.2) * 1.3
        c = band(r.standard_normal((1, 4 * m)), r.uniform(500, 1800), r.uniform(2500, 6000))[0] * np.exp(-np.arange(4 * m) / m * 1.6)
        x[0, s : s + 4 * m] += min(a, 7) * (1 - p) * c
        x[1, s : s + 4 * m] += min(a, 7) * p * c
    return x


def night_wind(r):
    n = noise(r, 1)
    return band(n, 90, 500) * swell(r, 6, 0.3) + 0.5 * band(n, 500, 3000) * swell(r, 4, 0.05) ** 1.5


MADE = {
    "deep-space": deep_space,
    "nebula": nebula,
    "black-hole": black_hole,
    "starlight": starlight,
    "spaceship": spaceship,
    "mars-wind": mars_wind,
    "solar-wind": solar_wind,
    "ocean": ocean,
    "campfire": campfire,
    "wind": night_wind,
    "brown-noise": lambda r: noise(r, 2, lo=40),
    "pink-noise": lambda r: band(noise(r, 1), 30, 9000),
    "white-noise": lambda r: band(noise(r, 0), 30, 9000, 1),
}


def make(job):
    sid, src = job
    r = np.random.default_rng(sum(map(ord, sid)))
    if sid in MADE:
        x = MADE[sid](r)
    elif sid in SONGS:
        x = song(decode(os.path.join(src, sid + ".mp3")))
    else:
        name, work = RECORDED[sid]
        x = work(decode(os.path.join(src, name)), r)[:, :N]
    x = finish(x)
    out = os.path.join(OUT, sid + ".mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "80k", out], input=x.T.astype(np.float32).tobytes(), check=True)
    e = 20 * np.log10(np.sqrt((x[:, : x.shape[1] // SR * SR].reshape(2, -1, SR) ** 2).mean((0, 2))) + 1e-9)
    f = np.fft.rfftfreq(x.shape[1], 1 / SR)
    p = np.abs(np.fft.rfft(x[0])) ** 2
    return f"{sid:14} {x.shape[1] / SR:5.1f}s {os.path.getsize(out) // 1024:4} KB  centre {int((f * p).sum() / p.sum()):5} Hz  peak {abs(x).max():.2f}  heard {heard(x):.1f} dB  each second {e.min():.0f} to {e.max():.0f} dB"


if __name__ == "__main__":
    src, only = sys.argv[1], sys.argv[2:]
    os.makedirs(OUT, exist_ok=True)
    with cf.ProcessPoolExecutor(4) as ex:
        for line in ex.map(make, [(i, src) for i in [*RECORDED, *SONGS, *MADE] if not only or i in only]):
            print(line, flush=True)
