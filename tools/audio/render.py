"""Original AFTERLINE sound bank. Run with Python 3.11, NumPy and FFmpeg (libvorbis and libmp3lame)."""

from pathlib import Path
import json
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np


RATE = 32_000
TAU = np.pi * 2
rng = np.random.default_rng(22713)


def clock(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def curve(t, values):
    return np.interp(t, np.linspace(0, t[-1], len(values)), values)


def gate(t, attack=.003, release=.012):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release)


def tone(t, frequency):
    if np.ndim(frequency):
        return np.sin(TAU / RATE * np.cumsum(frequency))
    return np.sin(TAU * frequency * t)


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def rms(signal):
    return np.sqrt(np.mean(signal ** 2))


def noise(t, low, high):
    """Periodic noise with gently sloped band edges. Unit RMS."""
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    response = 1 / np.sqrt((1 + (low / np.maximum(f, .001)) ** 6) * (1 + (f / high) ** 6))
    spectrum = np.fft.rfft(rng.normal(size=len(t))) * response
    spectrum[0] = 0
    x = np.fft.irfft(spectrum, len(t))
    return x / rms(x)


def place(track, at, sound, gain=1, pan=0):
    """Stereo backing loops wrap through the end, mono one-shots end cleanly."""
    if track.ndim == 1:
        begin = round(at * RATE)
        n = min(len(sound), len(track) - begin)
        if n > 0:
            track[begin:begin+n] += sound[:n] * gain
        return
    begin = round(at * RATE) % len(track)
    panned = sound[:, None] * gain * np.sqrt([1 - pan, 1 + pan])
    n = min(len(sound), len(track) - begin)
    track[begin:begin+n] += panned[:n]
    if n < len(sound):
        track[:len(sound)-n] += panned[n:]


def finish(signal, loudness, ceiling=.78):
    signal -= np.mean(signal, axis=0)
    if not np.all(np.isfinite(signal)) or rms(signal) < 1e-8:
        raise ValueError("Invalid synthesis")
    return ceiling * np.tanh(signal * loudness / (rms(signal) * ceiling))


def reverb(track, wet, decay):
    """Circular room convolution keeps the tail continuous across loop boundaries."""
    t = clock(decay)
    for channel in range(2):
        impulse = noise(t, 100, 4000) * np.exp(-5 * t / decay) * gate(t, .08, .1)
        impulse *= wet / np.linalg.norm(impulse)
        spectrum = np.fft.rfft(track[:, channel]) * np.fft.rfft(impulse, len(track))
        track[:, channel] += np.fft.irfft(spectrum, len(track))


def ping(freq, seconds=.23, hard=.32):
    t = clock(seconds)
    ring = tone(t, freq)
    ring += hard * tone(t, freq * 2.04) * np.exp(-t * 12)
    ring += hard * .56 * tone(t, freq * 3.78) * np.exp(-t * 47)
    return ring * gate(t, .001, .02) * np.exp(-5 * t / seconds)


def thud(freq, seconds=.24):
    t = clock(seconds)
    hit = tone(t, freq * (1 + 2.1 * np.exp(-t * 62))) + .44 * noise(t, 55, 550)
    hit += .65 * noise(t, 600, 5200) * np.exp(-t * 130)
    return hit * gate(t, .0004) * np.exp(-5 * t / seconds)


def swish(seconds=.26, pitch=1):
    t = clock(seconds)
    sweep = noise(t, 120 * pitch, 850 * pitch)
    sweep += .72 * noise(t, 1300 * pitch, 4150 * pitch) * np.linspace(0, 1, len(t))
    return sweep * np.abs(np.sin(np.pi * t / t[-1])) ** 2.6


def vocal(seconds, pitch, vowels, rough=.12):
    """A pulsed vocal-fold source, breath, two subharmonics and moving resonances."""
    t = clock(seconds)
    depth = curve(t, [0, .86, 1, .7, .75, .1, 0])
    f0 = curve(t, pitch) * (1 + (.008 + rough * .03) * noise(t, 2, 14))
    cycles = np.cumsum(f0) / RATE
    phase = cycles % 1
    flow = np.where(phase < .48, .5 - .5*np.cos(np.pi*phase/.48),
                    np.cos(np.pi*.5*np.clip((phase - .48)/.19, 0, 1)))
    source = np.gradient(flow) * RATE / f0 * .24
    source += rough * (.35 * np.sin(np.pi*cycles) + .3 * np.sin(TAU*cycles/3))
    source *= 1 + rough * .57 * noise(t, 10, 49)
    breath = noise(t, 150, 6800)
    source += (.075 + .27 * rough) * breath
    source *= gate(t, .014, .055)
    formants = {
        'u': (330, 820, 2440), 'o': (480, 960, 2360), 'a': (825, 1240, 2730),
        'e': (525, 1840, 2540), 'i': (315, 2285, 2930), 'h': (620, 1160, 2450),
    }
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    spectrum = np.fft.rfft(source)
    voice = np.zeros_like(t)
    # Interpolate the vowel filters while keeping phase and breath continuous.
    for index, vowel in enumerate(vowels):
        response = np.zeros_like(spectrum)
        for center, strength, width in zip(formants[vowel], (1, .54, .21), (110, 160, 220)):
            center *= np.clip(np.mean(pitch)/790 + .83, .87, 1.16)
            damping = 1j * f * (width + 95 * rough)
            response += strength * damping / (center ** 2 - f ** 2 + damping)
        band = np.fft.irfft(spectrum * response, len(t))
        weight = np.maximum(0, 1 - np.abs(t / t[-1] * (len(vowels)-1) - index))
        voice += weight * band / rms(band)
    voice = np.tanh(voice * (.38 + .42 * rough))
    voice = voice * depth + .025 * breath * (1 - depth)
    return voice * gate(t, .015, .07)


def voices(emit):
    profiles = {
        'infected': (.98, [101, 126, 91, 74], 'ohhu', .71),
        'runner': (.62, [142, 227, 141, 118], 'haeh', .5),
        'crawler': (.83, [77, 94, 129, 76], 'hehu', .93),
        'brute': (1.2, [66, 79, 57, 50], 'uoah', .85),
        'spitter': (.68, [148, 160, 91, 143], 'iehu', .92),
        'screamer': (1.28, [238, 411, 453, 219], 'haei', .55),
        'leaper': (.62, [115, 247, 204, 159], 'uhae', .58),
        'carrier': (1.08, [93, 72, 80, 55], 'ouho', .95),
        'armored': (.95, [98, 110, 87, 87], 'eahu', .79),
        'raider': (.51, [124, 188, 115], 'hae', .17),
        'warden': (1.96, [67, 91, 93, 50], 'ohaou', .88),
        'matron': (2.18, [178, 270, 310, 169, 136], 'huaeh', .72),
        'dredger': (2.32, [56, 69, 62, 48, 55], 'uoahu', .99),
    }
    for name, settings in profiles.items():
        x = vocal(*settings)
        if name in ('armored', 'warden'):
            place(x, .11, ping(1180, .56, .78), .24)
            place(x, .24, ping(640, .33), .18)
        if name in ('matron', 'warden', 'dredger'):
            place(x, 0, thud(48, 1.5), .63)
            place(x, .12, vocal(1.52, [130, 180, 91], 'ahou', .8), .37)
        # Wall reflections move with each creature's vocal register.
        original = x.copy()
        for at, level in [(.041, .17), (.094, .11), (.163, .065)]:
            place(x, at, original, level)
        emit(name, x, .13 if settings[0] > 1.5 else .079)
    for i in range(3):
        x = vocal(.48 + .08*i, [135+i*32, 95, 52], 'ahu', .57)
        place(x, .16, thud(89, .3), .52)
        emit('kill'+str(i), x, .074)
    emit('hurt', vocal(.4, [141, 200, 103], 'hah', .23), .16)
    emit('death', vocal(1.32, [162, 149, 89, 64], 'haho', .32), .12)
    # Short nonverbal acknowledgements through a damaged handheld radio.
    calls = {
        'soldier': [(.048, .38, [136, 109, 85], 'huo')],
        'police': [(.047, .45, [145, 196, 138], 'hei')],
        'doctor': [(.04, .22, [194, 212, 192], 'he'), (.27, .25, [191, 177, 147], 'ho')],
        'engineer': [(.048, .42, [141, 103, 122], 'aho')],
        'courier': [(.037, .23, [183, 247, 214], 'he'), (.25, .28, [211, 165, 173], 'ih')],
    }
    for name, syllables in calls.items():
        t = clock(.69)
        hiss = noise(t, 700, 4800)
        x = hiss * curve(t, [.14, .012, .019, .016, .023, .023, .014, .068, 0])
        for at, length, pitch, vowels in syllables:
            place(x, at, vocal(length, pitch, vowels), .76)
        place(x, .59, ping(1370, .063), .13)
        emit(name, np.tanh(x*2.1), .11)


def flash(seconds, pitch):
    t = clock(seconds)
    color = pitch / 155
    crack = noise(t, 840 * color, 8800) * np.exp(-t * (39 + color * 26))
    body = noise(t, 90 * color, 1230 * color) * np.exp(-t * (9 + 8*color))
    pressure = tone(t, pitch * (1 + 1.64 * np.exp(-t * 62))) * np.exp(-t * 25)
    echo = noise(t, 68, 1680 * color) * np.exp(-t * 5.8)
    x = ((.72 + .46*color) * crack + body + 1.55 * pressure) * gate(t, .0003)
    x += .28 * echo * gate(t, .046)
    place(x, .095, echo, .116)
    place(x, .148, echo, .094)
    place(x, .052, thud(pitch, .2), .38)
    place(x, .118, ping(1980, .18), .083)
    return np.tanh(x * 1.15)


def effects(emit):
    for name, time, pitch in [('pistol', .62, 166), ('rifle', .72, 127), ('shotgun', .94, 88)]:
        x = flash(time, pitch)
        if name == 'pistol':
            place(x, .084, ping(1670, .17, .37), .14)
            place(x, .26, ping(2020, .11, .67), .062)
        if name == 'rifle':
            place(x, .05, thud(225, .102), .56)
            place(x, .18, ping(560, .15, .74), .165)
        if name == 'shotgun':
            place(x, .02, flash(.67, 120), .74)
            place(x, .41, swish(.155, .86), .15)
            place(x, .49, ping(445, .16), .19)
        emit(name, x, .205 if name == 'shotgun' else .165)
    x = np.zeros_like(clock(.69))
    for i in range(3):
        place(x, .081*i, flash(.435, 202 + 11*i), .91 - i*.15)
    emit('smg', x, .16)

    for name, time, pitch, weight, ring in [
        ('axe', .28, .68, 82, 1170), ('bat', .21, .52, 124, 404),
        ('knife', .125, 1.77, 156, 2380), ('throw', .22, 1.1, 170, 605),
        ('bomb', .34, .8, 111, 810), ('bottle', .265, 1.5, 216, 1448),
    ]:
        x = np.zeros_like(clock(time + .32))
        place(x, 0, swish(time, pitch), .32)
        place(x, time*.52, thud(weight, .22), .73 if name in ('axe', 'bat') else .26)
        place(x, time*.54, ping(ring, .24, .64), .37 if name != 'throw' else .09)
        emit(name, x, .108 if name != 'knife' else .082)

    for n in range(3):
        x = thud(63 + n*14, .28)
        place(x, .031, swish(.095, 1.12), .19)
        place(x, .012, thud(180+n*23, .068), .52)
        emit('hit'+str(n), x, .11)
        step = thud(98 + n*9, .21)
        place(step, .067, swish(.13, .84), .31)
        place(step, .111, thud(106, .086), .44)
        emit('step'+str(n), step, .072)

    emit('dodge', swish(.31, .62), .084)
    for name, hits in {
        'empty': [0], 'interact': [0, .07], 'equip': [0, .091, .125],
        'build': [0, .24, .47], 'craft': [0, .06, .28, .34], 'harvest': [0, .077, .159],
        'reload': [0, .06, .32, .51, .552], 'mine': [0, .11, .24], 'crash': [0, .06, .115],
    }.items():
        x = np.zeros_like(clock(hits[-1] + .31))
        for i, at in enumerate(hits):
            heavy = name in ('build', 'crash')
            place(x, at, thud(71 if heavy else 358, .23 if heavy else .088))
            place(x, at, ping(667 + 274*i, .167, .73), .36)
        if name in ('equip', 'harvest', 'reload'):
            place(x, .02, swish(.17, 1.12), .19)
        if name == 'mine':
            place(x, .308, ping(1345, .147), .61)
        if name == 'crash':
            for _ in range(22):
                place(x, rng.uniform(0,.38), ping(rng.uniform(1180,3690), .15), .29)
        emit(name, x, .12 if name in ('crash', 'build') else .064)

    for name, duration, loudness in [('explosion', 1.84, .17), ('thunder', 3.78, .119)]:
        t = clock(duration)
        x = noise(t, 31, 163) * gate(t, .023) * np.exp(-3.3*t/duration)
        place(x, .015, flash(1.1, 66), .97 if name == 'explosion' else .37)
        for _ in range(10):
            at = rng.uniform(.07, .87 * duration)
            place(x, at, thud(rng.uniform(41,108), .36), .68 * (1 - at/duration))
        emit(name, x, loudness)

    t = clock(1.4)
    x = .11 * noise(t, 85, 1100)
    for _ in range(49):
        place(x, rng.uniform(0, 1.38), thud(rng.uniform(110,708), .043), rng.uniform(.028, .37))
    emit('fire', x, .085)

    # Tuned feedback shares the descending fourth of the title's radio motif.
    for name, notes in {
        'ui': [79], 'confirm': [74, 81], 'cancel': [69, 62], 'start': [69, 74, 76, 81],
        'pickup': [86, 93], 'level': [62, 69, 74, 76, 81], 'skill': [50, 62, 65, 69],
        'wave': [50, 50, 57], 'alarm': [69, 70, 69, 70], 'revive': [57, 65, 69, 76, 81],
        'rescue': [57, 69, 74], 'clear': [50, 57, 65, 69, 76, 81], 'fail': [57, 53, 50, 49],
    }.items():
        short = name in ('ui', 'confirm', 'cancel', 'pickup')
        spacing = .054 if short else .23 if name in ('alarm', 'fail', 'clear') else .119
        length = .125 if short else .87
        x = np.zeros_like(clock(spacing * (len(notes)-1) + length))
        for i, note in enumerate(notes):
            place(x, spacing*i, ping(hz(note), length, .15), 1 / (1+i*.18))
        place(x, 0, thud(180, .059), .36)
        emit(name, x, .046 if short else .094)


def felt(note, length):
    """A felt electric piano with a struck tine and a gently detuned string."""
    f = hz(note)
    t = clock(length)
    wobble = .00019 * tone(t, 1.23) + .000085 * tone(t, 2.1)
    phase = TAU * f * (t + wobble)
    signal = np.sin(phase + .56 * np.sin(2.008 * phase) * np.exp(-t*6))
    signal += .37 * np.sin(phase * 1.0022) + .25 * np.sin(2.001 * phase)
    signal += .096 * np.sin(3.01 * phase) + .049 * np.sin(5.22 * phase) * np.exp(-t * 9)
    signal += .06 * noise(t, 370, 2100) * np.exp(-t * 30)
    return signal * gate(t, .009, .23) * np.exp(-t * (1.2 + f/990))


def strings(note, length):
    """Chorused, bow-like swells with asynchronous vibrato."""
    f = hz(note)
    t = clock(length)
    bowed = np.zeros_like(t)
    for detune in [.997, 1.001, 1.004]:
        vibrato = .00022 * tone(t, rng.uniform(.6, 1.96))
        phase = TAU * f * detune * (t + vibrato) + rng.uniform(0, TAU)
        bowed += np.sin(phase) + .31 * np.sin(phase*2) + .14 * np.sin(phase*3)
    bowed += .06 * noise(t, f, f*4)
    return bowed * np.sqrt(np.abs(np.sin(np.pi*t/t[-1]))) * gate(t, .39, .48)


def song():
    # "Antenna Snow", 16 bars in D minor. Each bar lasts four seconds.
    chords = [
        (38, 45, 53, 64), (34, 41, 53, 57), (41, 48, 55, 57), (36, 43, 52, 62),
        (38, 45, 48, 65), (34, 41, 50, 64), (31, 46, 53, 57), (33, 45, 52, 58),
        (38, 45, 53, 60), (41, 48, 52, 57), (34, 41, 50, 57), (36, 43, 52, 62),
        (31, 43, 50, 58), (34, 41, 53, 60), (33, 40, 50, 58), (33, 45, 49, 57),
    ]
    motif = [
        (0.15, 81), (.99, 76), (2.05, 74), (3.75, 77), (5.45, 76), (6.02, 72),
        (8.97, 69), (10.8, 72), (11.7, 67), (13.48, 64), (14.06, 62),
        (16.25, 81), (17, 76), (18.12, 74), (19.37, 77), (20.01, 81), (21.5, 84),
        (23, 81), (25.5, 77), (26.95, 74), (28.9, 76), (30, 70), (31.44, 69),
        (33, 65), (34.45, 69), (36.08, 72), (38.46, 76), (39.05, 77), (40.05, 76),
        (42.9, 74), (43.44, 69), (44.4, 67), (45.44, 72), (46.08, 74),
        (48, 81), (48.9, 76), (50.07, 74), (51.91, 77), (53.7, 76), (54.15, 72),
        (56.6, 70), (58.3, 69), (60.05, 64), (61, 61), (63, 64),
    ]
    track = np.zeros((RATE*64, 2))
    for i, chord in enumerate(chords):
        for voice, note in enumerate(chord):
            at = 4*i + voice*.041
            pan = (0, -.24, .49, -.56)[voice]
            level = (.23, .12, .078, .06)[voice]
            place(track, at-.88, strings(note, 5.6), level, pan)
            place(track, at, felt(note+12, 3), level*1.18, pan)
        if 4 <= i <= 12:
            for beat, part in [(1.5, 1), (2.5, 2), (3.1, 1)]:
                place(track, i*4 + beat, felt(chord[part]+12, 2), .091, -.31)
    for at, note in motif:
        velocity = rng.uniform(.37, .56)
        key = felt(note, 3.1)
        place(track, at, key, velocity, .21)
        place(track, at+.565, key, velocity*.19, -.51)
        place(track, at+1.122, key, velocity*.083, .56)
    reverb(track, .67, 4.48)
    return track


def tension():
    track = np.zeros((RATE*16, 2))
    for i in range(16):
        place(track, i, thud(57, .4), .66 if i%4 == 0 else .38)
        place(track, i+.245, thud(73, .19), .17)
        place(track, i+.49, swish(.095, 1.42), .13, -.46)
        place(track, i+.74, ping(330, .21), .072, .37)
        if i%2:
            place(track, i, thud(133, .28), .28, -.27)
        if i%4 == 3:
            place(track, i+.62, swish(.215, .47), .2, .75)
    for i in range(4):
        place(track, i*4, strings(26, 5.6), .071)
    reverb(track, .41, 1.25)
    return track


def atmosphere(emit):
    emit('music', song(), .13)
    emit('pulse', tension(), .114)
    for name, length in [('river', 11), ('harbor', 16), ('quarantine', 13),
                         ('rain', 8), ('wind', 7), ('night', 12), ('engine', 4)]:
        t = clock(length)
        track = np.zeros((len(t), 2))
        for side in range(2):
            drift = tone(t, (1+side)/length)
            air = noise(t, 73, 380)
            if name == 'river':
                x = air * (.68+.23*drift) + noise(t, 490, 2800) * (.19+.12*drift)
            elif name == 'harbor':
                x = air * .42 + noise(t, 47, 95) * (.36 + .24 * drift)
            elif name == 'quarantine':
                x = .42*air + tone(t, 120)*.31 + tone(t, 60) * (.26 + .12*drift)
                x += .07 * noise(t, 440, 1200)
            elif name == 'rain':
                x = air * .32 + noise(t, 770, 7650) * (.38 + .028*drift)
                x += noise(t, 370, 1810) * .37
            elif name == 'wind':
                x = air * (.84+.26*drift) + noise(t, 410, 560) * (.13 + .11 * drift)
            elif name == 'night':
                x = .23*air + .57 * noise(t, 45, 67)
                x += .14 * tone(t, 146.5 + .36 * drift)
            else:
                motor = 55 + 2.6*drift + .7*tone(t, 4)
                x = .28 * air + .13 * noise(t, 320, 1150)
                x += np.tanh((tone(t, motor) + .71*tone(t, 2*motor)) * 2.8)
            track[:, side] = x
        if name == 'rain':
            for i in range(320):
                at = rng.uniform(0, length)
                if i % 9:
                    tick = clock(rng.uniform(.015, .065))
                    drop = noise(tick, 510, 7710) * gate(tick, .001, .009) * np.exp(-tick*116)
                else:
                    drop = ping(rng.uniform(520, 2570), rng.uniform(.016, .041), .15) * .55
                place(track, at, drop, rng.uniform(.25, 1.34), rng.uniform(-.94, .94))
        elif name == 'river':
            for _ in range(56):
                place(track, rng.uniform(0,length), swish(.46, .73), .24, rng.uniform(-.84,.84))
        elif name == 'harbor':
            horn = clock(2.56)
            sound = (tone(horn, 88) + .71*tone(horn, 132.3)) * gate(horn, .39, 1.6)
            place(track, 4.2, sound, .62, -.36)
            for i in range(5):
                place(track, 12.75+.41*i, ping(485 + .65*i, .45), .56, .62)
        elif name == 'quarantine':
            alarm = clock(3.33)
            signal = tone(alarm, 408 + 55*tone(alarm, .29)) * gate(alarm, 1.17, 1.36)
            place(track, 3.7, signal, .16, -.4)
            for i in range(3):
                place(track, 9+i*.72, ping(1184, .42, 0), .16, .6)
        elif name == 'night':
            place(track, 1.63, vocal(1.6, [82, 121, 67], 'uohu', .77), .26, .8)
            place(track, 8.73, vocal(1.9, [199, 176, 125], 'uehh', .42), .19, -.65)
        if name in ('night', 'quarantine', 'harbor'):
            reverb(track, .57, 2.87)
        emit(name, track, .10 if name == 'engine' else .064)


def encode(builders, channels, directory):
    chunks = []
    atlas = {}
    cursor = 0

    def add(name, signal, level):
        nonlocal cursor
        if name in atlas:
            raise ValueError('Duplicate sound ' + name)
        x = finish(signal, level)
        if channels == 1:
            x *= gate(clock(len(x) / RATE), .001, .016)
            padding = np.zeros(round(.05*RATE))
            left = right = padding
        else:
            # Repeated margins let Vorbis and browser resampling run across the loop seam.
            padding = round(.05*RATE)
            left, right = x[-padding:], x[:padding]
        atlas[name] = [(cursor + len(left)) / RATE, len(x) / RATE]
        cursor += len(left) + len(x) + len(right)
        chunks.append(np.concatenate([left, x, right]).astype('<f4'))

    for builder in builders:
        builder(add)
    pcm = np.concatenate(chunks).tobytes()
    args = [
        'ffmpeg', '-hide_banner', '-loglevel', 'error',
        '-f', 'f32le', '-ar', str(RATE), '-ac', str(channels), '-i', 'pipe:0',
        '-fflags', '+bitexact', '-flags:a', '+bitexact'
    ]
    result = subprocess.run(args + ['-c:a', 'libvorbis', '-q:a', '4', '-f', 'ogg', 'pipe:1'],
                            input=pcm, stdout=subprocess.PIPE, check=True)
    # A seekable file lets the encoder store delay and end padding. Both banks
    # can use the same sample-accurate boundaries after browser decoding.
    with TemporaryDirectory(dir=directory) as scratch:
        mp3 = Path(scratch) / 'bank.mp3'
        subprocess.run(args + ['-c:a', 'libmp3lame', '-q:a', '4', '-write_xing', '1', str(mp3)],
                       input=pcm, check=True)
        return atlas, result.stdout, mp3.read_bytes()


def render():
    directory = Path(__file__).resolve().parents[2] / 'public' / 'audio'
    directory.mkdir(parents=True, exist_ok=True)
    index, clips, cues = encode([voices, effects], 1, directory)
    beds, music, loops = encode([atmosphere], 2, directory)
    files = {
        'clips.mp3': cues,
        'beds.mp3': loops,
        'clips.ogg': clips,
        'beds.ogg': music,
        'atlas.json': (json.dumps({'clips': index, 'beds': beds}, indent=2) + '\n').encode(),
    }
    if '--compat' in sys.argv:
        if json.loads((directory / 'atlas.json').read_text()) != {'clips': index, 'beds': beds}:
            raise ValueError('Audio boundaries changed, regenerate the full bank')
        files = {k: v for k, v in files.items() if k.endswith('.mp3')}
    for name, data in files.items():
        path = directory / name
        staging = path.with_suffix('.tmp')
        staging.write_bytes(data)
        staging.replace(path)
        print(f'{name}: {len(data):,} bytes')


if __name__ == '__main__':
    render()
